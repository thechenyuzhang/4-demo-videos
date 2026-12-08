// A tiny Web Audio "ding-dong" for new orders — no audio files needed.
// Browsers only allow audio after a user gesture, so the context is created
// (or resumed) from a click handler.

let ctx: AudioContext | null = null

export function unlockAudio() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    ctx = null
  }
}

export function chime() {
  if (!ctx || ctx.state !== 'running') return
  const now = ctx.currentTime
  const notes: [number, number][] = [
    [1318.5, 0],
    [1760, 0.16],
    [2093, 0.32],
  ]
  for (const [freq, at] of notes) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, now + at)
    gain.gain.exponentialRampToValueAtTime(0.18, now + at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.45)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now + at)
    osc.stop(now + at + 0.5)
  }
}
