"""Recover when each caption / chapter banner is on screen in a recorded demo video.

The recorder draws captions in-page, so the silent MP4 is the only record of timing.
We OCR two bands of the frame (top captions, bottom captions + chapter banners) at
FPS frames/s with the macOS Vision framework and fuzzy-match the text against the
caption()/chapter() strings in the project's demo/demo.mjs.

usage: timeline.py <video.mp4> <demo.mjs> <out.json>
"""
import json, os, re, subprocess, sys, tempfile, difflib, pathlib

import objc
import Vision
from Foundation import NSURL

FPS = 4
HERE = pathlib.Path(__file__).resolve().parent
FFMPEG = str(HERE.parent / "demo-recorder/node_modules/ffmpeg-static/ffmpeg")


def norm(s: str) -> str:
    return re.sub(r"[\s\W_]+", "", s.lower())


def script_strings(demo_js: str):
    """[(kind, text, sub)] in call order for caption()/chapter()."""
    src = pathlib.Path(demo_js).read_text()
    out = []
    pat = re.compile(r"\.(caption|chapter)\(\s*(['\"`])((?:\\.|(?!\2).)*?)\2(?:\s*,\s*(['\"`])((?:\\.|(?!\4).)*?)\4)?", re.S)
    for m in pat.finditer(src):
        kind, text, sub = m.group(1), m.group(3), m.group(5) or ""
        if kind == "caption":
            sm = re.search(r"sub:\s*(['\"`])((?:\\.|(?!\1).)*?)\1", src[m.end(): m.end() + 400].split(")", 1)[0])
            sub = sm.group(2) if sm else ""
        out.append((kind, text, sub))
    return out


def ocr(path: str) -> str:
    with objc.autorelease_pool():
        req = Vision.VNRecognizeTextRequest.alloc().init()
        req.setRecognitionLevel_(Vision.VNRequestTextRecognitionLevelAccurate)
        req.setRecognitionLanguages_(["zh-Hans", "en-US"])
        req.setUsesLanguageCorrection_(False)
        h = Vision.VNImageRequestHandler.alloc().initWithURL_options_(NSURL.fileURLWithPath_(path), None)
        h.performRequests_error_([req], None)
        return "\n".join(o.topCandidates_(1)[0].string() for o in (req.results() or []))


def coverage(needle: str, hay: str) -> float:
    if not needle:
        return 0.0
    sm = difflib.SequenceMatcher(None, needle, hay, autojunk=False)
    return sum(b.size for b in sm.get_matching_blocks() if b.size >= 2) / len(needle)


def main(video, demo_js, out_json):
    items = script_strings(demo_js)
    with tempfile.TemporaryDirectory() as td:
        # bottom band (captions + chapter banner) stacked on top band (top captions)
        vf = f"fps={FPS},split[a][b];[a]crop=1920:400:0:680[a1];[b]crop=1920:230:0:40[b1];[a1][b1]vstack"
        subprocess.run([FFMPEG, "-loglevel", "error", "-i", video, "-vf", vf, "-q:v", "3", f"{td}/%06d.jpg"], check=True)
        frames = sorted(os.listdir(td))
        texts = [norm(ocr(f"{td}/{f}")) for f in frames]
    keys = [norm(t) for _, t, _ in items]
    hits = []  # per frame: set of item indices visible
    for s in texts:
        hits.append({i for i, k in enumerate(keys) if len(k) >= 3 and coverage(k, s) >= (0.72 if len(k) > 8 else 0.9)})
    # contiguous runs per item (allow 1 s gaps)
    runs = []
    for i, (kind, text, sub) in enumerate(items):
        ts = [n / FPS for n, h in enumerate(hits) if i in h]
        if not ts:
            runs.append(dict(idx=i, kind=kind, text=text, sub=sub, start=None, end=None))
            continue
        segs, a, b = [], ts[0], ts[0]
        for t in ts[1:]:
            if t - b > 1.0:
                segs.append((a, b)); a = t
            b = t
        segs.append((a, b))
        runs.append(dict(idx=i, kind=kind, text=text, sub=sub, start=segs[0][0], end=segs[0][1] + 1 / FPS,
                         extra=[[round(x, 2), round(y + 1 / FPS, 2)] for x, y in segs[1:]]))
    dur = len(texts) / FPS
    json.dump(dict(video=video, duration=dur, fps=FPS, items=runs), open(out_json, "w"), ensure_ascii=False, indent=1)
    for r in runs:
        st = "  --  " if r["start"] is None else f"{r['start']:6.2f}-{r['end']:6.2f}"
        print(f"{st}  {r['kind'][:2]}  {r['text'][:70]}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
