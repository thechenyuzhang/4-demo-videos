# voiceover

Adds a teacher-style Chinese voiceover and background music to the silent demo recordings — **100 % local, $0**:

| step | tool | model / licence |
|---|---|---|
| caption timeline | `timeline.py` — OCR (macOS Vision) of the caption bar + chapter banners, matched to the `caption()`/`chapter()` strings in `demo.mjs` | — |
| script | `<project>/demo/voiceover.json` — beats anchored to times in the silent master | hand-written |
| voice | `tts.py` — Qwen3-TTS on MLX; the teacher voice was designed once with *VoiceDesign* (`voice/`), every line is cloned from it with the *Base* model so the timbre never drifts | `Qwen3-TTS-12Hz-1.7B-{VoiceDesign,Base}` · Apache-2.0 |
| QA | `check.py` — Whisper round-trip: transcript vs. script, flags mispronounced / skipped / runaway clips | `whisper-large-v3-turbo` · MIT |
| music | `../music/` — one instrumental bed per project | see `../music/README.md` |
| render | `render.py` — freeze-frame / speed-up edit, narration placement, music ducking (sidechain), loudness −16 LUFS, re-timed chapters | ffmpeg |

## Edit model

Each beat's line starts 0.25 s after its anchor `at`. If the line doesn't fit before the next anchor, the picture
**freezes** at the beat's `hold` point (default: just before the next anchor) for exactly the missing time, so voice and
picture never drift apart. `speed` ranges play dead waits (AI / image generation) faster.

```json
{ "video": "02-lumen-research",
  "beats": [ {"at": 0.0, "hold": 2.5, "say": "大家好，今天带大家看第 2 个项目 ……"},
             {"at": 6.3, "say": "……", "seed": 8} ],
  "speed": [ {"from": 100, "to": 110, "speed": 2} ] }
```

## Run

```bash
cd tools/voiceover
uv venv --python 3.12 .venv            # arm64 Python
uv pip install --python .venv/bin/python "mlx-audio[tts]==0.6.10" mlx-whisper pyobjc-framework-Vision soundfile numpy
# silent masters = the recordings before narration (commit a1915ce)
mkdir -p work/src && for n in 01-vibe-social 02-lumen-research 03-campus-bite 04-medvision; do
  git show a1915ce:videos/$n.mp4 > work/src/$n.mp4; git show a1915ce:videos/$n.chapters.txt > work/src/$n.chapters.txt; done

.venv/bin/python render.py ../../02-lumen-research/demo/voiceover.json --plan   # fit check, no audio
.venv/bin/python render.py ../../02-lumen-research/demo/voiceover.json          # → videos/02-lumen-research.mp4
.venv/bin/python check.py  ../../*/demo/voiceover.json                          # ASR round-trip QA
```

`render.py` needs `ffmpeg` only through `tools/demo-recorder/node_modules/ffmpeg-static`; Whisper shells out to
`ffmpeg`, so put that binary on `PATH` if your system one is missing.
