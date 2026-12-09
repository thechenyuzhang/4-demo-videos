"""ASR round-trip check of every narration clip: Whisper transcript vs. the script.

Flags clips whose transcript diverges from the text (mispronunciation, skipped or
repeated words, runaway generation). Re-generate a flagged beat by giving it a
different "seed" in voiceover.json.

usage: check.py <voiceover.json> [<voiceover.json> ...]
"""
import difflib, json, pathlib, re, sys

import mlx_whisper

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import tts  # noqa: E402
from render import spoken, est_seconds  # noqa: E402

ASR = "mlx-community/whisper-large-v3-turbo"


def norm(s):
    return re.sub(r"[\W_]+", "", s.lower())


def main(paths):
    bad = 0
    for path in paths:
        spec = json.loads(pathlib.Path(path).read_text())
        print(f"\n{spec['video']}")
        for i, b in enumerate(spec["beats"]):
            text = spoken(b["say"])
            wav = tts.CACHE / f"{tts.key(text, b.get('seed', tts.SEED))}.wav"
            if not wav.exists():
                print(f"  [{i:2d}] MISSING {wav.name}"); bad += 1; continue
            hyp = mlx_whisper.transcribe(str(wav), path_or_hf_repo=ASR, language="zh",
                                         initial_prompt="以下是普通话的技术讲解。")["text"]
            sim = difflib.SequenceMatcher(None, norm(text), norm(hyp), autojunk=False).ratio()
            dur, est = tts.duration(wav), est_seconds(text)
            flag = sim < 0.8 or dur > est * 1.8 + 1.5 or dur < est * 0.45
            bad += flag
            mark = "✗" if flag else "✓"
            print(f"  [{i:2d}] {mark} sim={sim:.2f} {dur:5.1f}s/est {est:4.1f}s  {hyp if flag else hyp[:50]}")
    print(f"\n{bad} flagged")


if __name__ == "__main__":
    main(sys.argv[1:])
