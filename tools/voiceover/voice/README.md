# Teacher voice

`teacher_ref.wav` was generated once with `mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16`
(`generate_voice_design`, language `Chinese`) from the text in `teacher_ref.txt` and this voice description:

> 一位三十多岁的男性中文讲师，普通话标准，声音温暖、清晰、有磁性，语速适中，像一位耐心又有激情的技术老师在做产品路演讲解，语气自信、真诚、有感染力。

It is a synthetic voice (no real person was recorded or cloned). `tts.py` uses it as the reference clip for
`Qwen3-TTS-12Hz-1.7B-Base` voice cloning so every narration line has the same timbre.
