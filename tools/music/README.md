# Background music (local, ACE-Step 1.5)

Four original instrumental beds for the demo videos, generated **fully on-device** (M2 Max, MLX + PyTorch MPS). No paid APIs and no cloud; the only network use was the one-time download of open weights.

| file | for | length | loudness (I / LRA / true peak) |
|---|---|---|---|
| `out/01-vibe-social.wav` | 同频 Vibe | 290 s | -14.0 LUFS / 3.0 LU / -1.0 dBTP |
| `out/02-lumen-research.wav` | 求索 Lumen | 290 s | -16.0 LUFS / 10.6 LU / -1.0 dBTP |
| `out/03-campus-bite.wav` | 食刻 CampusBite | 290 s | -15.8 LUFS / 1.2 LU / -1.0 dBTP |
| `out/04-medvision.wav` | 智影 MedVision | 290 s | -16.2 LUFS / 4.5 LU / -0.9 dBTP |

All tracks are 48 kHz stereo 24-bit PCM, peak-normalised to -1 dBFS, with a 2 s fade-in and a 4 s fade-out baked in. Every run writes `out/<slug>.json` with the full parameters, LM metadata and timings. `out/verify_report.json` holds the QA results.

## Model and licence

- **ACE-Step 1.5**: `acestep-v15-turbo` (2B DiT, 8 steps, shift 3.0) plus the **`acestep-5Hz-lm-1.7B`** planner LM, with the bundled VAE and Qwen3-Embedding-0.6B text encoder.
  - Weights: HuggingFace [`ACE-Step/Ace-Step1.5`](https://huggingface.co/ACE-Step/Ace-Step1.5) @ `19671f406d603126926c1b7e2adc169acbcade22`
  - Code: [github.com/ACE-Step/ACE-Step-1.5](https://github.com/ACE-Step/ACE-Step-1.5) @ `ca1e85fe9430179831e6bc6be790c332190a3866`
- **Licence: MIT** for both code and weights. The model card says generated music may be used commercially. It describes the training data as licensed, royalty-free and synthetic. (We did not use MusicGen/AudioCraft, whose weights are CC-BY-NC.)
- Instrumental mode: `lyrics="[Instrumental]"` (the tag the model was trained on for instrument-only songs) plus `instrumental=True`, `vocal_language="unknown"`. The LM caption rewrite (`use_cot_caption`) and metadata CoT are off, so the captions, BPM, key and 4/4 time below are used verbatim.

## Exact prompts and seeds

Shared settings: `duration=290`, `timesignature="4"`, `inference_steps=8`, `shift=3.0`, `thinking=True`, `lm_temperature=0.85`, `lm_cfg_scale=2.0`, `lm_top_p=0.9`, `batch_size=1`.

| slug | seed | BPM | key | caption |
|---|---|---|---|---|
| `01-vibe-social` | 1101 | 104 | F Major | An entirely instrumental lo-fi chill pop background track. Warm analog synth pads, soft plucked synth chords, mellow electric piano, round warm bass, laid-back groove with soft kick, gentle rimshot and light shuffled hi-hats. Bright, playful, youthful, friendly and optimistic. Steady relaxed energy from start to end, simple repeating chord loop, no lead melody, smooth modern mix, background music for an app demo video. |
| `02-lumen-research` | 2202 | 84 | D Major | An entirely instrumental calm ambient piano piece for focused study. Soft felt piano playing gentle, sparse broken chords, warm sustained string pads, subtle cello, airy and intimate texture. Thoughtful, contemplative, quietly hopeful, academic mood. Even, steady dynamics with no dramatic builds or drops, minimal and unobtrusive, background music for a research and reading video. |
| `03-campus-bite` | 3303 | 110 | G Major | An entirely instrumental cheerful acoustic funk groove. Bright strummed acoustic guitar, plucky ukulele, playful marimba, clean funky electric guitar rhythm, bouncy bassline, light percussion with shaker, hand claps and tight drums. Warm, sunny, happy and friendly, upbeat but relaxed, steady groove throughout, no lead melody, background music for a campus food app commercial. |
| `04-medvision` | 4404 | 96 | A Minor | An entirely instrumental cinematic ambient electronic underscore. Pulsing soft synth bass, gentle repeating synth arpeggios, warm evolving pads, subtle electronic percussion, clean modern high-tech atmosphere. Serious, focused, calm, trustworthy and confident. Steady restrained energy, no big drops, no lead melody, background music for a medical imaging technology presentation. |

`generate.py` (`TRACKS`) is the source of truth for these values.

## Reproduce

```bash
cd tools/music
git clone https://github.com/ACE-Step/ACE-Step-1.5.git && git -C ACE-Step-1.5 checkout ca1e85fe9430179831e6bc6be790c332190a3866
# needs an arm64 Python 3.12 (`uv python install cpython-3.12-macos-aarch64-none` if uv defaults to x86_64)
(cd ACE-Step-1.5 && UV_PROJECT_ENVIRONMENT=$PWD/../.venv uv sync --frozen \
   --python cpython-3.12-macos-aarch64-none)
uv pip install --python .venv/bin/python mlx-whisper demucs      # only verify.py needs these

.venv/bin/python generate.py                          # all four (first run downloads ~10 GB of weights)
.venv/bin/python generate.py 03-campus-bite --seed 9  # regenerate one track with another seed
.venv/bin/python verify.py                            # QA -> out/verify_report.json
```

`generate.py` downloads weights into `tools/music/checkpoints/`. That folder, `.venv/` and the `ACE-Step-1.5/` checkout are all gitignored. The script puts `tools/demo-recorder/node_modules/ffmpeg-static` first on `PATH`, because the system ffmpeg is broken. For a given seed, output is deterministic on the same machine and package versions; MLX/MPS kernels can differ slightly across versions.

Timing on the M2 Max, while sharing the GPU with a TTS job: about 30 s to load the models, then 100–135 s per 290 s track (LM audio codes 30–50 s, DiT 8 steps about 20 s, VAE decode about 40 s). All four took 8.5 minutes.

## QA (`verify.py`)

- **Format and level:** duration and format come from soundfile. Integrated loudness, LRA and true peak come from ffmpeg `ebur128`.
- **Silence:** per-second RMS and the longest run under -45 dBFS, with the fades excluded. No track has any such run.
- **Clipping:** counts samples sitting at the peak value. The model clamps to ±1 before normalisation, so clipping would show up as many flat-topped samples. Each track has 1.
- **Vocals:** three independent checks.
  - Whisper large-v3-turbo (mlx-whisper) on the mix.
  - AST AudioSet classifier, Speech/Singing probabilities per 10 s window. Speech stays below 0.08, and every singing or vocal-music label stays below 0.01.
  - HTDemucs vocal stem. The median stem level is about -60 dB relative to the mix, and no second exceeds -12 dB. Whisper on the isolated stem returns only "Thank you." hallucinations.

  On music, Whisper always hallucinates a few words: "Thank you.", "Let's go.", "so", or repetition loops with compression ratio > 2.4. None of these line up with vocal-stem energy or AST speech/singing detections.
- **Energy shape:** 01 and 03 are flat (LRA 3.0 / 1.2 LU). 02 opens about 8 dB softer and settles by about 80 s. 04 has one mild dip, 4–7 dB, around 100–140 s. Two alternative seeds each for 02 and 04 were not steadier, so the originals were kept.
