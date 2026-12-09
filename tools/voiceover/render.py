"""Turn a silent demo recording into a narrated video with background music.

Input  : <project>/demo/voiceover.json  (beats anchored to times in the silent master)
         work/src/<name>.mp4             (silent master = videos/<name>.mp4 at commit a1915ce)
         ../music/out/<name>.wav         (background track, see tools/music)
Output : ../../videos/<name>.mp4 (+ .chapters.txt with re-timed chapters)

Edit model: each beat's narration starts LEAD s after its anchor `at`. If the narration
(plus a short breath) does not fit before the next anchor, the picture is frozen at the
beat's `hold` point (default: just before the next anchor) for exactly the missing time.
Optional `speed` ranges play dead waits faster. Music is ducked under the voice.

usage: render.py <voiceover.json> [--plan] [--out path]
"""
import json, math, pathlib, re, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parent.parent
FFMPEG = str(HERE.parent / "demo-recorder/node_modules/ffmpeg-static/ffmpeg")
LEAD, GAP = 0.25, 0.55          # silence before / after each narration line
CHARS_PER_SEC = 4.6             # estimate used by --plan before audio exists
TARGET_LUFS = -16.0             # final programme loudness (web / YouTube)
MUSIC_LUFS = -28.0              # music bed before ducking (voice sits around -17)

# Spoken-form substitutions (only what the TTS gets; captions are untouched).
PRONOUNCE = {
    "arXiv": "archive",
    "Grad-CAM": "Grad CAM",
    "UMAP": "U MAP",
    "SvelteKit": "Svelte Kit",
    "pgx": "P G X",
    "README": "read me",
    "useObject": "use Object",
    "useCompletion": "use Completion",
}


def spoken(text: str) -> str:
    for k, v in PRONOUNCE.items():
        text = text.replace(k, v)
    return text


def est_seconds(text: str) -> float:
    zh = len(re.findall(r"[一-鿿]", text))
    en = len(re.findall(r"[A-Za-z0-9.+#-]+", text))
    punct = len(re.findall(r"[，。；：！？、,.;:!?]", text))
    return zh / CHARS_PER_SEC + en * 0.38 + punct * 0.12


def loudness(path) -> float:
    """Integrated loudness (LUFS) via ffmpeg ebur128."""
    out = subprocess.run([FFMPEG, "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", out)[-1])


def probe_duration(path) -> float:
    out = subprocess.run([FFMPEG, "-i", str(path)], capture_output=True, text=True).stderr
    h, m, s = re.search(r"Duration: (\d+):(\d+):([\d.]+)", out).groups()
    return int(h) * 3600 + int(m) * 60 + float(s)


class Timeline:
    """Pieces of the source: (src_a, src_b, speed, freeze_after)."""

    def __init__(self, src_len, speedups):
        self.src_len = src_len
        cuts = sorted({0.0, src_len, *[x for s in speedups for x in (s["from"], s["to"])]})
        self.pieces = []
        for a, b in zip(cuts, cuts[1:]):
            sp = next((s["speed"] for s in speedups if s["from"] <= a and b <= s["to"]), 1.0)
            self.pieces.append([a, b, sp, 0.0])

    def split_at(self, t):
        for i, (a, b, sp, fr) in enumerate(self.pieces):
            if a < t < b:
                self.pieces[i:i + 1] = [[a, t, sp, 0.0], [t, b, sp, fr]]
                return i
            if t == b:
                return i
        return len(self.pieces) - 1

    def freeze(self, t, secs):
        i = self.split_at(t)
        self.pieces[i][3] += secs

    def out_time(self, t, after_freeze=False):
        """Map a source time to output time (freeze at exactly t counts if after_freeze)."""
        o = 0.0
        for a, b, sp, fr in self.pieces:
            if t < b or (t == b and not after_freeze):
                return o + (max(t, a) - a) / sp
            o += (b - a) / sp + fr
        return o

    def out_len(self):
        return sum((b - a) / sp + fr for a, b, sp, fr in self.pieces)


def build(spec_path, plan=False, out=None):
    spec_path = pathlib.Path(spec_path)
    spec = json.loads(spec_path.read_text())
    name = spec["video"]
    src = HERE / "work" / "src" / f"{name}.mp4"
    src_len = probe_duration(src)
    beats = sorted(spec["beats"], key=lambda b: b["at"])
    tl = Timeline(src_len, spec.get("speed", []))

    if not plan:
        sys.path.insert(0, str(HERE))
        import tts
    clips = []
    rows = []
    for i, b in enumerate(beats):
        nxt = beats[i + 1]["at"] if i + 1 < len(beats) else src_len
        text = spoken(b["say"])
        if plan:
            dur, wav = est_seconds(text), None
        else:
            wav = tts.synth(text, seed=b.get("seed", tts.SEED))
            dur = tts.duration(wav)
        need = LEAD + dur + GAP
        # available output time between this anchor and the next (speed-ups included)
        avail = tl.out_time(nxt) - tl.out_time(b["at"], after_freeze=True)
        deficit = max(0.0, need - avail)
        hold = b.get("hold", max(b["at"], nxt - 0.5))
        if deficit > 0:
            tl.freeze(min(hold, src_len - 0.04), deficit)
        clips.append((b["at"], wav, dur))
        rows.append((b["at"], avail, dur, deficit, b["say"]))

    print(f"\n{name}: {len(beats)} beats")
    for at, avail, dur, deficit, say in rows:
        flag = f"+{deficit:4.1f}s freeze" if deficit > 0 else ""
        print(f"  {at:6.1f}  room {avail:5.1f}s  voice {dur:5.1f}s  {flag:14s} {say[:46]}")
    total_freeze = sum(r[3] for r in rows)
    voice_total = sum(r[2] for r in rows)
    print(f"  source {src_len:.1f}s → output {tl.out_len():.1f}s  (freezes {total_freeze:.1f}s, voice {voice_total:.1f}s)")
    if plan:
        return

    out = pathlib.Path(out) if out else REPO / "videos" / f"{name}.mp4"
    mcfg = spec.get("music", {})
    music = HERE.parent / "music" / "out" / f"{mcfg.get('track', name)}.wav"
    total = tl.out_len()

    # ── pass 1: audio mix (voice + ducked music bed) → wav ──
    inputs, fc, alabels = [], [], []
    for j, (at, wav, dur) in enumerate(clips):
        inputs += ["-i", str(wav)]
        ms = int(round((tl.out_time(at, after_freeze=True) + LEAD) * 1000))
        fc.append(f"[{j}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[n{j}]")
        alabels.append(f"[n{j}]")
    fc.append("".join(alabels) + f"amix=inputs={len(alabels)}:normalize=0:dropout_transition=0,apad,atrim=0:{total:.3f},asplit=2[voice][key]")
    if music.exists():
        # bed level relative to the track's own loudness; ducked ~10 dB under speech
        gain = mcfg.get("lufs", MUSIC_LUFS) - loudness(music)
        inputs += ["-stream_loop", "-1", "-i", str(music)]
        fc.append(f"[{len(clips)}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{total:.3f},"
                  f"volume={gain:.2f}dB,afade=t=in:d=2,afade=t=out:st={max(0, total - 4):.3f}:d=4[bed]")
        fc.append("[bed][key]sidechaincompress=threshold=0.02:ratio=6:attack=40:release=700:makeup=1[ducked]")
        fc.append("[voice][ducked]amix=inputs=2:normalize=0[mix]")
    else:
        print(f"  (no music at {music} — voice only)")
        fc.append("[key]anullsink")
        fc.append("[voice]anull[mix]")
    graph = HERE / "work" / f"{name}.audio.txt"
    graph.write_text(";\n".join(fc))
    mix = HERE / "work" / f"{name}.mix.wav"
    subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", *inputs, "-filter_complex_script", str(graph),
                    "-map", "[mix]", "-c:a", "pcm_f32le", "-ar", "48000", str(mix)], check=True)
    norm_gain = TARGET_LUFS - loudness(mix)

    # ── pass 2: video edit (trim / speed / freeze) + normalised audio → mp4 ──
    fc = []
    for k, (a, b, sp, fr) in enumerate(tl.pieces):
        f = f"[0:v]trim=start={a:.4f}:end={b:.4f},setpts=(PTS-STARTPTS)/{sp}"
        if fr > 0:
            f += f",tpad=stop_mode=clone:stop_duration={fr:.4f}"
        fc.append(f + f"[v{k}]")
    fc.append("".join(f"[v{k}]" for k in range(len(tl.pieces))) + f"concat=n={len(tl.pieces)}:v=1:a=0,fps=30,format=yuv420p[vout]")
    fc.append(f"[1:a]volume={norm_gain:.2f}dB,alimiter=limit=0.84:level=false[aout]")
    graph = HERE / "work" / f"{name}.video.txt"
    graph.write_text(";\n".join(fc))
    tmp = out.with_suffix(".tmp.mp4")
    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(src), "-i", str(mix), "-filter_complex_script", str(graph),
           "-map", "[vout]", "-map", "[aout]", "-c:v", "libx264", "-preset", "slow", "-crf", "21",
           "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", "-t", f"{total:.3f}", str(tmp)]
    subprocess.run(cmd, check=True)
    tmp.replace(out)

    # ── chapters, re-timed ──
    ch_src = HERE / "work" / "src" / f"{name}.chapters.txt"
    if not ch_src.exists():
        ch_src.write_text((REPO / "videos" / f"{name}.chapters.txt").read_text())
    lines = []
    for line in ch_src.read_text().splitlines():
        m = re.match(r"(\d+):(\d\d)\s+(.*)", line.strip())
        if not m:
            continue
        t = int(m.group(1)) * 60 + int(m.group(2))
        o = 0 if t == 0 else tl.out_time(t + 0.3)
        lines.append(f"{int(o // 60)}:{int(o % 60):02d} {m.group(3)}")
    (out.parent / f"{name}.chapters.txt").write_text("\n".join(lines) + "\n")
    print(f"  ✓ {out} ({probe_duration(out):.1f}s, {out.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    outp = sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else None
    if outp in args:
        args.remove(outp)
    build(args[0], plan="--plan" in sys.argv, out=outp)
