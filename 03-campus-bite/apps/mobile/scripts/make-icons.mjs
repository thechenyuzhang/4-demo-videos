// Renders the app icon / adaptive icon / splash / favicon PNGs from HTML with headless Chromium.
// Usage: node scripts/make-icons.mjs   (needs Playwright; e.g. from tools/demo-recorder)
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '..', 'assets', 'images');
const require = createRequire(process.env.PLAYWRIGHT_FROM || path.join(here, '..', '..', '..', '..', 'tools', 'demo-recorder', 'package.json'));
const { chromium } = require('playwright');

const glyph = (size, color, extra = '') =>
  `<div style="font:600 ${size}px 'PingFang SC','Hiragino Sans GB',sans-serif;color:${color};line-height:1;${extra}">食</div>`;
const grad = 'linear-gradient(135deg,#FF5A36 0%,#FF7A3D 60%,#FFB020 130%)';
const dot = (s, top, right) => `<div style="position:absolute;width:${s}px;height:${s}px;border-radius:50%;background:#FFB020;top:${top}px;right:${right}px;box-shadow:0 0 0 ${s / 4}px rgba(255,255,255,.25)"></div>`;

const jobs = [
  { file: 'icon.png', w: 1024, h: 1024, html: `<div style="width:1024px;height:1024px;background:${grad};display:flex;align-items:center;justify-content:center;position:relative">${dot(120, 170, 170)}${glyph(600, '#fff', 'margin-top:40px;text-shadow:0 24px 60px rgba(150,40,10,.35)')}</div>` },
  { file: 'android-icon-background.png', w: 512, h: 512, html: `<div style="width:512px;height:512px;background:${grad}"></div>` },
  { file: 'android-icon-foreground.png', w: 512, h: 512, transparent: true, html: `<div style="width:512px;height:512px;display:flex;align-items:center;justify-content:center;position:relative">${dot(44, 140, 140)}${glyph(220, '#fff', 'margin-top:14px')}</div>` },
  { file: 'android-icon-monochrome.png', w: 432, h: 432, transparent: true, html: `<div style="width:432px;height:432px;display:flex;align-items:center;justify-content:center">${glyph(190, '#000')}</div>` },
  { file: 'splash-icon.png', w: 512, h: 512, transparent: true, html: `<div style="width:512px;height:512px;display:flex;align-items:center;justify-content:center"><div style="width:400px;height:400px;border-radius:120px;background:#fff;display:flex;align-items:center;justify-content:center;position:relative">${dot(48, 52, 52)}${glyph(260, '#FF5A36', 'margin-top:12px')}</div></div>` },
  { file: 'favicon.png', w: 48, h: 48, transparent: true, html: `<div style="width:48px;height:48px;border-radius:14px;background:${grad};display:flex;align-items:center;justify-content:center">${glyph(30, '#fff')}</div>` },
];

const browser = await chromium.launch();
for (const j of jobs) {
  const page = await browser.newPage({ viewport: { width: j.w, height: j.h } });
  await page.setContent(`<html><body style="margin:0;background:transparent">${j.html}</body></html>`);
  await page.screenshot({ path: path.join(out, j.file), omitBackground: !!j.transparent });
  await page.close();
  console.log('wrote', j.file);
}
await browser.close();
