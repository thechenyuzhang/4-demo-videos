#!/usr/bin/env python
"""Sanity-check generated tracks: format, loudness, silence/clipping, and "no vocals".

    tools/music/.venv/bin/python tools/music/verify.py            # all out/*.wav
    tools/music/.venv/bin/python tools/music/verify.py out/02-lumen-research.wav

Vocals check = three independent detectors:
  * Whisper large-v3-turbo (mlx-whisper): transcribes the track; on instrumental music it
    should produce nothing, or only short low-confidence hallucinations (high no_speech_prob).
  * AST AudioSet classifier (MIT/ast-finetuned-audioset-10-10-0.4593): per-10 s probability of
    Speech / Singing / Vocal-music labels.
  * HTDemucs vocal-stem separation (demucs, MIT): loudness of the isolated vocals stem relative
    to the mix, plus Whisper again on that stem alone.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

HERE = Path(__file__).resolve().parent
FFMPEG = HERE.parent / "demo-recorder/node_modules/ffmpeg-static/ffmpeg"  # system ffmpeg is broken
WHISPER_REPO = "mlx-community/whisper-large-v3-turbo"
AST_REPO = "MIT/ast-finetuned-audioset-10-10-0.4593"
VOICE_LABELS = ["Speech", "Singing", "Vocal music", "Choir", "Male singing", "Female singing",
                "Child singing", "Rapping", "Humming", "Chant", "Narration, monologue"]


def ebur128(path: Path) -> dict:
    out = subprocess.run([str(FFMPEG), "-hide_banner", "-nostats", "-i", str(path),
                          "-filter_complex", "ebur128=peak=true", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    summary = out[out.rfind("Summary:"):]
    grab = lambda pat: float(re.search(pat, summary).group(1))  # noqa: E731
    return {"integrated_lufs": grab(r"I:\s+(-?[\d.]+) LUFS"),
            "lra_lu": grab(r"LRA:\s+(-?[\d.]+) LU"),
            "true_peak_dbtp": grab(r"Peak:\s+(-?[\d.]+|-inf) dBFS")}


def level_stats(x: np.ndarray, sr: int) -> dict:
    mono = x.mean(axis=1)
    sec = len(mono) // sr
    rms_db = np.array([20 * np.log10(np.sqrt(np.mean(mono[i * sr:(i + 1) * sr] ** 2)) + 1e-12)
                       for i in range(sec)])
    quiet = rms_db < -45.0
    longest, run = 0, 0
    for q in quiet[3:-6]:  # ignore the intentional 2 s fade-in / 4 s fade-out
        run = run + 1 if q else 0
        longest = max(longest, run)
    peak = np.abs(x).max()
    return {"peak_dbfs": round(20 * np.log10(peak + 1e-12), 2),
            # flat-topped samples: the model clamps to +-1 before peak-normalising to -1 dBFS,
            # so clipping shows up as many samples sitting at the (normalised) peak value
            "samples_at_peak(clip_indicator)": int((np.abs(x) >= 0.999 * peak).sum()),
            "rms_db_p10_p50_p90": [round(float(v), 1) for v in np.percentile(rms_db, [10, 50, 90])],
            "longest_quiet_run_s(<-45dB)": int(longest),
            "min_1s_rms_db_body": round(float(rms_db[3:-6].min()), 1)}


def whisper_check(audio16k: np.ndarray) -> dict:
    import mlx_whisper
    res = mlx_whisper.transcribe(audio16k, path_or_hf_repo=WHISPER_REPO, condition_on_previous_text=False,
                                 temperature=0.0, verbose=None)
    segs = [{"t": f"{s['start']:.0f}-{s['end']:.0f}s", "text": s["text"].strip()[:80],
             "no_speech_prob": round(s["no_speech_prob"], 2), "avg_logprob": round(s["avg_logprob"], 2),
             "compression_ratio": round(s["compression_ratio"], 1)}
            for s in res["segments"] if s["text"].strip()]
    # "credible speech": confident, non-degenerate decode (repetition loops have compression ratio
    # > 2.4, Whisper's own hallucination threshold) of more than a couple of words
    credible = [s for s in segs if s["no_speech_prob"] < 0.5 and s["avg_logprob"] > -0.8
                and s["compression_ratio"] < 2.4 and len(s["text"]) >= 12]
    return {"language": res.get("language"), "n_segments": len(segs), "segments": segs[:12],
            "credible_speech_segments": credible}


_demucs = None


def vocal_stem_check(x: np.ndarray, sr: int) -> tuple[dict, np.ndarray]:
    """Separate a vocals stem with HTDemucs and measure how loud it is relative to the mix.

    Real sung/spoken vocals sit roughly 0..-12 dB under the mix; on instrumentals the stem only
    holds separation leakage (typically < -20 dB)."""
    global _demucs
    import torch
    from demucs.apply import apply_model
    from demucs.pretrained import get_model
    if _demucs is None:
        _demucs = get_model("htdemucs").eval()
    model = _demucs
    mix = torch.from_numpy(resample_poly(x, model.samplerate, sr, axis=0).T.copy()).float()
    with torch.no_grad():
        stems = apply_model(model, mix[None], device="cpu", split=True, overlap=0.25)[0]
    voc = stems[model.sources.index("vocals")].mean(0).numpy()
    m = mix.mean(0).numpy()
    n = model.samplerate
    rel = np.array([10 * np.log10((np.mean(voc[i:i + n] ** 2) + 1e-12) / (np.mean(m[i:i + n] ** 2) + 1e-12))
                    for i in range(3 * n, len(m) - 6 * n, n)])  # skip fade-in/out
    voc16k = resample_poly(voc, 16000, model.samplerate).astype(np.float32)
    return {"vocal_to_mix_db_median": round(float(np.median(rel)), 1),
            "vocal_to_mix_db_max_1s": round(float(rel.max()), 1),
            "seconds_vocal_above_-12dB": int((rel > -12).sum()),
            "seconds_vocal_above_-18dB": int((rel > -18).sum())}, voc16k


_ast = None


def ast_check(audio16k: np.ndarray) -> dict:
    global _ast
    import torch
    from transformers import ASTFeatureExtractor, ASTForAudioClassification
    if _ast is None:
        _ast = (ASTFeatureExtractor.from_pretrained(AST_REPO),
                ASTForAudioClassification.from_pretrained(AST_REPO).eval())
    fe, model = _ast
    ids = {lab: model.config.label2id[lab] for lab in VOICE_LABELS if lab in model.config.label2id}
    win = 16000 * 10
    probs = []
    for i in range(0, len(audio16k) - win + 1, win):
        feats = fe(audio16k[i:i + win], sampling_rate=16000, return_tensors="pt")
        with torch.no_grad():
            p = torch.sigmoid(model(**feats).logits)[0]
        probs.append({lab: float(p[j]) for lab, j in ids.items()} | {"_music": float(p[model.config.label2id["Music"]])})
    voice_max = {lab: round(max(w[lab] for w in probs), 3) for lab in ids}
    top = max(voice_max, key=voice_max.get)
    worst_win = int(np.argmax([w[top] for w in probs]))
    return {"windows": len(probs), "music_prob_mean": round(float(np.mean([w["_music"] for w in probs])), 3),
            "voice_label_max": voice_max, "top_voice_label": top,
            "top_voice_window_s": f"{worst_win * 10}-{worst_win * 10 + 10}"}


def main():
    paths = [Path(p) for p in sys.argv[1:]] or sorted((HERE / "out").glob("*.wav"))
    report = {}
    for path in paths:
        info = sf.info(path)
        x, sr = sf.read(path, dtype="float32", always_2d=True)
        mono16k = resample_poly(x.mean(axis=1), 16000, sr).astype(np.float32)
        r = {"duration_s": round(info.duration, 2), "sample_rate": info.samplerate, "channels": info.channels,
             "subtype": info.subtype}
        r |= ebur128(path)
        r |= level_stats(x, sr)
        r["whisper_mix"] = whisper_check(mono16k)
        r["ast"] = ast_check(mono16k)
        r["demucs_vocals"], voc16k = vocal_stem_check(x, sr)
        r["whisper_vocal_stem"] = whisper_check(voc16k)
        report[path.stem] = r
        print(json.dumps({path.stem: r}, indent=2, ensure_ascii=False, default=float), flush=True)
    if report:
        (paths[0].parent / "verify_report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False, default=float))


if __name__ == "__main__":
    os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
    main()
