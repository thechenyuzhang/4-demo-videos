# demo-recorder

Scripted product-demo videos: **Playwright + CDP screencast → 1920×1080 H.264 MP4**, with an animated fake cursor, click ripples, captions, chapter banners, highlight rings, and title/end cards (all drawn in-page, `pointer-events:none`). Also supports a **two-pane stage** (phone frame + browser window) for realtime multi-client demos.

```bash
cd tools/demo-recorder && npm install     # once (playwright + ffmpeg-static); npx playwright install chromium
node ../../01-vibe-social/demo/demo.mjs   # → videos/01-vibe-social.mp4 + videos/01-vibe-social.chapters.txt
DEMO_DRY=1 node …/demo.mjs                # run the script without capturing/encoding (fast check)
HEADED=1 node …/demo.mjs                  # watch it in a visible browser
```

## Writing a demo script (`<project>/demo/demo.mjs`)

```js
import { record } from '../../tools/demo-recorder/index.mjs';

await record({
  name: '01-vibe-social',                 // → videos/01-vibe-social.mp4 (use your folder name)
  url: 'http://localhost:4100/login',      // first page (loaded before capture starts)
  accent: '#FF3D7F', accent2: '#7C5CFF',   // brand colours for captions / cards / cursor ripple
  intro: { kicker: 'Project 01 · Demo', title: '同频 Vibe', subtitle: 'AI 原生兴趣社交平台',
           chips: ['Next.js 16', 'React 19', 'AI SDK', 'Ollama · Qwen3', 'SQLite + Drizzle'] },
  // optional: viewport (default 1536×864 @1.25 = 1080p), colorScheme: 'dark', captionPosition: 'top'
}, async (demo) => {
  await demo.chapter('兴趣冷启动', '选择兴趣 → AI 生成你的兴趣 DNA');
  await demo.click('[data-demo="interest-摄影"]');
  await demo.type('[data-demo="nickname"]', '小林');
  await demo.caption('AI 正在流式生成个人画像…', { sub: 'AI SDK streamObject · qwen3:4b-instruct-8k' });
  await demo.waitFor('[data-demo="persona-card"][data-state="done"]');   // waits up to 90 s
  await demo.highlight('[data-demo="persona-card"]');
  await demo.scroll(800);
  // …
  await demo.finish({ outro: { title: '同频 Vibe', subtitle: '谢谢观看', lines: ['github.com/…'] } });
});
```

`record()` always finalises the video; on error it saves `videos/<name>.error.png` and a `.partial.mp4`, then rethrows.

## API

| method | what it does |
|---|---|
| `demo.page` | the Playwright `Page` (escape hatch: `demo.page.evaluate`, `demo.page.request`, …) |
| `chapter(title, subtitle?, {kicker?, holdMs=1800})` | big chapter banner (bottom-left) + persistent tag (top-right); recorded into `<name>.chapters.txt` |
| `caption(text, {sub?, position?: 'bottom'|'top', holdMs?})` / `clearCaption()` | caption bar; stays until the next caption/chapter. Use `position:'top'` when the bottom of the screen matters (chat inputs) |
| `titleCard({kicker,title,subtitle,chips,lines}, ms=3800)` | full-screen card mid-video |
| `click(target, {offset?, after=650})` | smooth cursor move → ripple → real mouse click |
| `type(target, text, {delay=55, clear, enter, instant})` | clicks the field, types like a human (Chinese OK); `instant` uses `fill` |
| `press(key)` | e.g. `'Enter'`, `'Escape'` |
| `hover(target, {holdMs})`, `moveTo(target)` | move the cursor |
| `scroll(dy, {target?, ms=900})` | smooth wheel scroll over the element under the cursor (or `target`) |
| `drag(from, to, {ms})` | drag & drop with the visible cursor (kanban, sliders) |
| `highlight(target, ms=1600)` | glowing ring around an element |
| `waitFor(target, {timeout=90000, state})`, `waitForText(text, {scope, timeout})` | wait for app state (AI calls) |
| `wait(ms)` | pause so viewers can read |
| `goto(url)` | navigate (overlay is restored automatically) |
| `finish({outro?})` | end card (optional), stop capture, encode MP4 |

`target` = a selector string (top page), any Playwright `Locator`, or `{x, y}`. Targets are auto-scrolled into view smoothly and waited for until visible + stable. Prefer `[data-demo="…"]` selectors.

### Two-pane stage (realtime demos)

```js
await record({
  name: '03-campus-bite', accent: '#FF5A36', accent2: '#FFB020',
  stage: {
    title: '食刻 CampusBite', subtitle: '学生端下单 · 商家端实时接单',
    left:  { url: 'http://localhost:4300/', label: '学生端 · Expo App (iOS / Android / Web)' }, // 375×694 phone screen
    right: { url: 'http://localhost:4301/', label: '商家端 · 实时订单看板' },                   // ~1100×790 browser window
  },
}, async (demo) => {
  await demo.click(demo.left.locator('[data-demo="shop-1"]'));     // demo.left / demo.right are FrameLocators
  await demo.waitFor(demo.right.locator('[data-demo="order-card"]').first());
  await demo.frame('right').goto('http://localhost:4301/analytics'); // Frame for navigation/evaluate
});
```
The stage viewport is 1600×900 @1.2 (=1080p). Make the student app look right at 375 px wide and the console usable at ~1100 px.

## Tips for good videos
- Tell a story; one chapter per feature; captions explain *what* and *how* (mention the tech: "Spring AI @Tool 调用 arXiv").
- Pause (`wait(1200–2500)`) after something interesting appears so viewers can read it; keep total length ~3–5 min.
- Make AI waits deterministic: wait for a `data-state="done"` attribute rather than fixed sleeps.
- Reset app state at the start of the script (call your reset endpoint via `demo.page.request.post(...)` before the first chapter) so re-recording is reproducible.
