#!/usr/bin/env python
"""Generate the four demo-video background-music tracks locally with ACE-Step 1.5.

Runs fully offline after the first model download (Apple Silicon: MLX DiT + MLX 5Hz LM,
PyTorch MPS for the rest). No paid APIs, no cloud.

    tools/music/.venv/bin/python tools/music/generate.py              # all four tracks
    tools/music/.venv/bin/python tools/music/generate.py 02-lumen-research --seed 777

Outputs: tools/music/out/<slug>.wav (48 kHz, stereo, 24-bit PCM) plus
tools/music/out/<slug>.json (exact params, LM metadata, timing). See README.md.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ACE_DIR = HERE / "ACE-Step-1.5"          # git clone of github.com/ACE-Step/ACE-Step-1.5 (pinned in README)
CKPT_DIR = HERE / "checkpoints"           # HF weights (ACE-Step/Ace-Step1.5), gitignored
OUT_DIR = HERE / "out"
REPO_ROOT = HERE.parent.parent
FFMPEG_DIR = REPO_ROOT / "tools/demo-recorder/node_modules/ffmpeg-static"  # system ffmpeg is broken

os.environ.setdefault("ACESTEP_CHECKPOINTS_DIR", str(CKPT_DIR))
os.environ.setdefault("ACESTEP_LM_BACKEND", "mlx")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")
if (FFMPEG_DIR / "ffmpeg").exists():
    os.environ["PATH"] = f"{FFMPEG_DIR}{os.pathsep}{os.environ.get('PATH', '')}"
sys.path.insert(0, str(ACE_DIR))

DIT_MODEL = "acestep-v15-turbo"     # 2B DiT, 8-step turbo
LM_MODEL = "acestep-5Hz-lm-1.7B"    # 5Hz planner LM (writes the audio-code "blueprint")
DURATION_S = 290                     # >= 240 s requested; ACE-Step 1.5 supports up to 600 s

# Captions describe an *instrumental* bed for narration: steady energy, no lead melody.
# lyrics="[Instrumental]" is the token the model was trained on for instrument-only songs.
TRACKS: list[dict] = [
    {
        "slug": "01-vibe-social",
        "seed": 1101,
        "bpm": 104,
        "keyscale": "F Major",
        "caption": (
            "An entirely instrumental lo-fi chill pop background track. Warm analog synth pads, "
            "soft plucked synth chords, mellow electric piano, round warm bass, laid-back groove "
            "with soft kick, gentle rimshot and light shuffled hi-hats. Bright, playful, youthful, "
            "friendly and optimistic. Steady relaxed energy from start to end, simple repeating "
            "chord loop, no lead melody, smooth modern mix, background music for an app demo video."
        ),
    },
    {
        "slug": "02-lumen-research",
        "seed": 2202,
        "bpm": 84,
        "keyscale": "D Major",
        "caption": (
            "An entirely instrumental calm ambient piano piece for focused study. Soft felt piano "
            "playing gentle, sparse broken chords, warm sustained string pads, subtle cello, airy "
            "and intimate texture. Thoughtful, contemplative, quietly hopeful, academic mood. Even, "
            "steady dynamics with no dramatic builds or drops, minimal and unobtrusive, background "
            "music for a research and reading video."
        ),
    },
    {
        "slug": "03-campus-bite",
        "seed": 3303,
        "bpm": 110,
        "keyscale": "G Major",
        "caption": (
            "An entirely instrumental cheerful acoustic funk groove. Bright strummed acoustic guitar, "
            "plucky ukulele, playful marimba, clean funky electric guitar rhythm, bouncy bassline, "
            "light percussion with shaker, hand claps and tight drums. Warm, sunny, happy and "
            "friendly, upbeat but relaxed, steady groove throughout, no lead melody, background "
            "music for a campus food app commercial."
        ),
    },
    {
        "slug": "04-medvision",
        "seed": 4404,
        "bpm": 96,
        "keyscale": "A Minor",
        "caption": (
            "An entirely instrumental cinematic ambient electronic underscore. Pulsing soft synth "
            "bass, gentle repeating synth arpeggios, warm evolving pads, subtle electronic "
            "percussion, clean modern high-tech atmosphere. Serious, focused, calm, trustworthy "
            "and confident. Steady restrained energy, no big drops, no lead melody, background "
            "music for a medical imaging technology presentation."
        ),
    },
]


def init_handlers():
    if not (ACE_DIR / "acestep").is_dir():
        raise SystemExit(f"missing {ACE_DIR}: clone ACE-Step-1.5 first (see README.md)")
    from acestep.handler import AceStepHandler
    from acestep.llm_inference import LLMHandler
    from acestep.model_downloader import ensure_lm_model, ensure_main_model

    CKPT_DIR.mkdir(parents=True, exist_ok=True)
    ok, msg = ensure_main_model(checkpoints_dir=CKPT_DIR)  # downloads ACE-Step/Ace-Step1.5 if missing
    if not ok:
        raise SystemExit(f"model download failed: {msg}")
    ok, msg = ensure_lm_model(LM_MODEL, checkpoints_dir=CKPT_DIR)
    if not ok:
        raise SystemExit(f"LM download failed: {msg}")

    dit = AceStepHandler()
    status, ok = dit.initialize_service(project_root=str(HERE), config_path=DIT_MODEL, device="auto")
    print(status, flush=True)
    if not ok:
        raise SystemExit("DiT init failed")
    llm = LLMHandler()
    status, ok = llm.initialize(checkpoint_dir=str(CKPT_DIR), lm_model_path=LM_MODEL,
                                backend=os.environ["ACESTEP_LM_BACKEND"], device="auto")
    print(status, flush=True)
    if not ok:
        raise SystemExit("LM init failed")
    return dit, llm


def generate_track(dit, llm, track: dict, seed: int, duration: float) -> Path:
    import numpy as np
    import soundfile as sf
    from acestep.inference import GenerationConfig, GenerationParams, generate_music

    params = GenerationParams(
        task_type="text2music",
        caption=track["caption"],
        lyrics="[Instrumental]",
        instrumental=True,
        vocal_language="unknown",
        bpm=track["bpm"],
        keyscale=track["keyscale"],
        timesignature="4",
        duration=duration,
        seed=seed,
        inference_steps=8,
        shift=3.0,
        thinking=True,            # LM plans the 5 Hz audio codes for the whole piece
        use_cot_metas=False,      # we pin bpm/key/time-sig/duration ourselves
        use_cot_caption=False,    # keep our caption verbatim (no LM rewrite)
        use_cot_language=False,
        lm_temperature=0.85,
        lm_cfg_scale=2.0,
        lm_top_p=0.9,
        enable_normalization=True,
        normalization_db=-1.0,    # peak-normalise to -1 dBFS
        fade_in_duration=2.0,
        fade_out_duration=4.0,
    )
    config = GenerationConfig(batch_size=1, use_random_seed=False, seeds=[seed], audio_format="wav")

    t0 = time.time()
    result = generate_music(dit, llm, params, config, save_dir=None)
    elapsed = time.time() - t0
    if not result.success or not result.audios:
        raise RuntimeError(f"{track['slug']}: generation failed: {result.error} / {result.status_message}")

    audio = result.audios[0]
    wav = audio["tensor"].float().cpu().numpy().T  # [samples, channels]
    sr = int(audio["sample_rate"])
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"{track['slug']}.wav"
    sf.write(out_path, np.clip(wav, -1.0, 1.0), sr, subtype="PCM_24")

    meta = {
        "slug": track["slug"],
        "model": {"dit": DIT_MODEL, "lm": LM_MODEL, "hf_repo": "ACE-Step/Ace-Step1.5", "license": "MIT"},
        "seed": seed,
        "duration_requested_s": duration,
        "duration_s": round(wav.shape[0] / sr, 2),
        "sample_rate": sr,
        "channels": wav.shape[1],
        "generation_time_s": round(elapsed, 1),
        "params": {k: v for k, v in params.to_dict().items()
                   if k in ("caption", "lyrics", "bpm", "keyscale", "timesignature", "duration", "seed",
                            "inference_steps", "shift", "thinking", "lm_temperature", "lm_cfg_scale",
                            "lm_top_p", "use_cot_caption", "use_cot_metas", "fade_in_duration",
                            "fade_out_duration", "normalization_db")},
        "lm_metadata": (result.extra_outputs or {}).get("lm_metadata"),
        "time_costs": (result.extra_outputs or {}).get("time_costs"),
    }
    (OUT_DIR / f"{track['slug']}.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False, default=str))
    print(f"[done] {out_path}  {meta['duration_s']} s  {sr} Hz x{wav.shape[1]}  in {elapsed:.0f} s", flush=True)
    return out_path


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("slugs", nargs="*", help="track slugs to (re)generate; default: all")
    ap.add_argument("--seed", type=int, help="override the track's seed (single slug only)")
    ap.add_argument("--duration", type=float, default=DURATION_S)
    args = ap.parse_args()

    by_slug = {t["slug"]: t for t in TRACKS}
    slugs = args.slugs or list(by_slug)
    unknown = [s for s in slugs if s not in by_slug]
    if unknown:
        ap.error(f"unknown slug(s): {unknown}; choose from {list(by_slug)}")
    if args.seed is not None and len(slugs) != 1:
        ap.error("--seed needs exactly one slug")

    t0 = time.time()
    dit, llm = init_handlers()
    print(f"[init] models ready in {time.time() - t0:.0f} s", flush=True)
    for slug in slugs:
        track = by_slug[slug]
        generate_track(dit, llm, track, args.seed if args.seed is not None else track["seed"], args.duration)
    print(f"[all done] {len(slugs)} track(s) in {time.time() - t0:.0f} s", flush=True)


if __name__ == "__main__":
    main()
