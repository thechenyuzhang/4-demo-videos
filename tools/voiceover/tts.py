"""Synthesise narration lines with Qwen3-TTS (MLX, runs locally on Apple Silicon).

The teacher voice was created once with the VoiceDesign model (see voice/README.md) and
is cloned with the Base model for every line, so the timbre stays identical across clips.
Clips are cached by hash of (text, voice settings) in work/tts/.

usage: tts.py <narration.json> [--force]
"""
import hashlib, json, pathlib, sys, time

import numpy as np
import soundfile as sf

HERE = pathlib.Path(__file__).resolve().parent
VOICE = HERE / "voice"
CACHE = HERE / "work" / "tts"
BASE_MODEL = "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16"
REF_WAV = VOICE / "teacher_ref.wav"
REF_TXT = (VOICE / "teacher_ref.txt").read_text().strip() if (VOICE / "teacher_ref.txt").exists() else ""
SEED = 7

_model = None


def model():
    global _model
    if _model is None:
        from mlx_audio.tts.utils import load_model
        t = time.time()
        _model = load_model(BASE_MODEL)
        print(f"[tts] loaded {BASE_MODEL} in {time.time() - t:.0f}s", flush=True)
    return _model


def key(text: str, seed: int = SEED) -> str:
    return hashlib.sha1(f"{BASE_MODEL}|{REF_TXT}|{seed}|{text}".encode()).hexdigest()[:16]


def trim(a: np.ndarray, sr: int, thr=0.01, pad=0.06) -> np.ndarray:
    idx = np.where(np.abs(a) > thr)[0]
    if len(idx) == 0:
        return a
    s, e = max(0, idx[0] - int(pad * sr)), min(len(a), idx[-1] + int(pad * 2 * sr))
    return a[s:e]


def synth(text: str, force=False, seed: int = SEED) -> pathlib.Path:
    CACHE.mkdir(parents=True, exist_ok=True)
    out = CACHE / f"{key(text, seed)}.wav"
    if out.exists() and not force:
        return out
    import mlx.core as mx
    mx.random.seed(seed)
    m = model()
    t = time.time()
    rs = list(m.generate(text=text, ref_audio=str(REF_WAV), ref_text=REF_TXT, lang_code="chinese"))
    a = np.concatenate([np.array(r.audio, dtype=np.float32) for r in rs])
    a = trim(a, m.sample_rate)
    sf.write(out, a, m.sample_rate)
    print(f"[tts] {len(a) / m.sample_rate:5.1f}s in {time.time() - t:4.1f}s  {text[:40]}", flush=True)
    return out


def duration(p: pathlib.Path) -> float:
    i = sf.info(str(p))
    return i.frames / i.samplerate


if __name__ == "__main__":
    spec = json.loads(pathlib.Path(sys.argv[1]).read_text())
    force = "--force" in sys.argv
    from render import spoken
    for b in spec["beats"]:
        synth(spoken(b["say"]), force, b.get("seed", SEED))
