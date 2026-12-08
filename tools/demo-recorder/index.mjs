// Demo recorder: Playwright + CDP screencast → 1080p H.264 MP4.
// Adds an animated fake cursor, click ripples, captions, chapter banners, title/end cards and highlight rings.
// See README.md for the API.
import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const OVERLAY = fsSync.readFileSync(path.join(HERE, 'overlay.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const DRY = !!process.env.DEMO_DRY;

/** Convenience wrapper: creates a demo, runs `fn(demo)`, always finalises the video. */
export async function record(opts, fn) {
  const demo = await createDemo(opts);
  try {
    await fn(demo);
    return await demo.finish();
  } catch (err) {
    console.error(`[demo:${demo.name}] failed:`, err);
    const shot = path.join(demo.opts.outDir, `${demo.name}.error.png`);
    await demo.page.screenshot({ path: shot }).catch(() => {});
    console.error(`[demo:${demo.name}] screenshot → ${shot}`);
    await demo.finish({ partial: true }).catch((e) => console.error(e));
    process.exitCode = 1;
    throw err;
  }
}

export async function createDemo(opts) {
  const demo = new Demo(opts);
  await demo._init();
  return demo;
}

class Demo {
  constructor(opts) {
    if (!opts?.name) throw new Error('createDemo: `name` is required (used for videos/<name>.mp4)');
    this.opts = {
      viewport: { width: 1536, height: 864 },
      scale: 1.25,
      accent: '#6366f1',
      accent2: null,
      colorScheme: 'light',
      locale: 'zh-CN',
      captionPosition: 'bottom',
      outDir: path.join(REPO, 'videos'),
      introMs: 4200,
      headless: !process.env.HEADED,
      ...opts,
    };
    if (opts.stage && !opts.viewport) this.opts.viewport = { width: 1600, height: 900 };
    if (opts.stage && !opts.scale) this.opts.scale = 1.2;
    this.name = opts.name;
    const { width, height } = this.opts.viewport;
    this.cursorPos = { x: width * 0.55, y: height * 0.6 };
    this.chapterNo = 0;
    this.chapters = [];
    this.frames = [];
    this.pendingWrites = [];
  }

  // ───────────────────────────── lifecycle ─────────────────────────────
  async _init() {
    const o = this.opts;
    await fs.mkdir(o.outDir, { recursive: true });
    this.browser = await chromium.launch({
      headless: o.headless,
      args: ['--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none', '--autoplay-policy=no-user-gesture-required', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessRespectPreflightResults'],
    });
    this.context = await this.browser.newContext({
      viewport: o.viewport,
      deviceScaleFactor: o.scale,
      colorScheme: o.colorScheme,
      locale: o.locale,
      timezoneId: o.timezoneId,
      permissions: o.permissions,
      ...(o.contextOptions || {}),
    });
    await this.context.addInitScript(OVERLAY);
    this.page = await this.context.newPage();
    this.page.setDefaultTimeout(o.defaultTimeout ?? 30_000);
    this.page.on('load', () => this._restoreOverlay().catch(() => {}));

    if (o.stage) await this._setupStage();
    else if (o.url) await this.page.goto(o.url, { waitUntil: 'load' });
    await this.page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
    await this._restoreOverlay();

    if (o.intro) await this._overlay((c) => window.__demo.card(c), o.intro);
    await this._startCapture();
    if (o.intro) {
      this._mark('Intro');
      await sleep(o.introMs);
      await this._overlay(() => window.__demo.card(null));
      await sleep(700);
    }
  }

  async _restoreOverlay() {
    const { accent, accent2 } = this.opts;
    await this._overlay(([a, b, x, y]) => { window.__demo.setTheme(a, b); window.__demo.cursor(x, y, 0); }, [accent, accent2, this.cursorPos.x, this.cursorPos.y]);
    if (this._tag) await this._overlay((t) => window.__demo.tag(t), this._tag);
  }

  async _overlay(fn, arg) {
    try {
      await this.page.waitForFunction(() => !!window.__demo, null, { timeout: 5_000 });
      return await this.page.evaluate(fn, arg);
    } catch {
      return undefined; // page navigating — overlay is re-applied on load
    }
  }

  async _startCapture() {
    if (DRY) { this.t0 = Date.now(); return; }
    const { width, height } = this.opts.viewport;
    this.outW = Math.round(width * this.opts.scale);
    this.outH = Math.round(height * this.opts.scale);
    this.framesDir = path.join(HERE, '.frames', this.name);
    await fs.rm(this.framesDir, { recursive: true, force: true });
    await fs.mkdir(this.framesDir, { recursive: true });
    this.cdp = await this.context.newCDPSession(this.page);
    this.cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const file = path.join(this.framesDir, `${String(this.frames.length).padStart(6, '0')}.jpg`);
      this.frames.push({ file, ts: metadata.timestamp });
      this.pendingWrites.push(fs.writeFile(file, Buffer.from(data, 'base64')));
      this.cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: this.outW, maxHeight: this.outH, everyNthFrame: 1 });
    this.t0 = Date.now();
    // nudge a repaint so the first frame arrives immediately
    await this._overlay(([x, y]) => window.__demo.cursor(x, y + 0.01, 0), [this.cursorPos.x, this.cursorPos.y]);
  }

  /** Stop recording and encode videos/<name>.mp4 (+ <name>.chapters.txt). Optional `outro` end card. */
  async finish({ outro, partial = false } = {}) {
    if (this._finished) return this._out;
    this._finished = true;
    if (outro) await this.endCard(outro);
    await sleep(500);
    if (DRY) { await this.browser.close(); console.log(`[demo:${this.name}] dry run OK (${this._elapsed()})`); return null; }
    const tEnd = Date.now() / 1000;
    this._endAt = Date.now();
    await this.cdp.send('Page.stopScreencast').catch(() => {});
    await Promise.all(this.pendingWrites);
    await this.browser.close();
    if (this.frames.length === 0) throw new Error('no frames captured');

    const lines = [];
    for (let i = 0; i < this.frames.length; i++) {
      const cur = this.frames[i];
      const next = this.frames[i + 1];
      const dur = Math.max(0.001, (next ? next.ts : tEnd) - cur.ts);
      lines.push(`file '${cur.file}'`, `duration ${dur.toFixed(4)}`);
    }
    lines.push(`file '${this.frames.at(-1).file}'`);
    const listFile = path.join(this.framesDir, 'list.txt');
    await fs.writeFile(listFile, lines.join('\n'));
    const out = path.join(this.opts.outDir, `${this.name}${partial ? '.partial' : ''}.mp4`);
    const W = 1920, H = 1080;
    await run(ffmpegPath, [
      '-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile,
      '-vf', `fps=30,scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`,
      '-c:v', 'libx264', '-preset', 'slow', '-crf', String(this.opts.crf ?? 21), '-movflags', '+faststart', out,
    ]);
    const chaptersTxt = this.chapters.map((c) => `${fmt(c.t)} ${c.title}`).join('\n');
    await fs.writeFile(path.join(this.opts.outDir, `${this.name}${partial ? '.partial' : ''}.chapters.txt`), chaptersTxt + '\n');
    await fs.rm(this.framesDir, { recursive: true, force: true });
    const { size } = await fs.stat(out);
    console.log(`[demo:${this.name}] ✓ ${out} — ${this._elapsed()} · ${(size / 1e6).toFixed(1)} MB · ${this.frames.length} frames`);
    this._out = out;
    return out;
  }

  _elapsed() { return fmt(((this._endAt ?? Date.now()) - this.t0) / 1000); }
  _mark(title) { this.chapters.push({ t: (Date.now() - (this.t0 ?? Date.now())) / 1000, title }); }

  // ───────────────────────────── stage (two panes) ─────────────────────────────
  async _setupStage() {
    const s = this.opts.stage;
    const { width: VW, height: VH } = this.opts.viewport;
    const phoneW = s.left.width ?? 375, phoneH = s.left.height ?? Math.min(760, VH - 150);
    const html = stageHtml({ ...s, phoneW, phoneH, VW, VH, accent: this.opts.accent, accent2: this.opts.accent2 || this.opts.accent });
    await this.context.route('http://127.0.0.1:47999/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    await this.page.goto('http://127.0.0.1:47999/stage', { waitUntil: 'load' });
    /** FrameLocators for the two panes: demo.left.locator('[data-demo=x]') */
    this.left = this.page.frameLocator('iframe#left');
    this.right = this.page.frameLocator('iframe#right');
  }

  /** Playwright Frame of a stage pane ('left' | 'right') — for goto/evaluate inside the pane. */
  frame(name) { return this.page.frames().find((f) => f.name() === name); }

  // ───────────────────────────── cards & captions ─────────────────────────────
  /** Full-screen title card. opts: { kicker, title, subtitle, chips: [], lines: [] } */
  async titleCard(opts, ms = 3800) {
    this._mark(opts.title);
    await this._overlay((c) => window.__demo.card(c), opts);
    await sleep(ms);
    await this._overlay(() => window.__demo.card(null));
    await sleep(700);
  }

  /** End card (stays until finish). */
  async endCard(opts, ms = 4500) {
    this._mark('Outro');
    await this._caption(null);
    await this._overlay((c) => window.__demo.card(c), opts);
    await sleep(ms);
  }

  /** Chapter banner + persistent top-right tag. */
  async chapter(title, subtitle = '', { kicker, holdMs = 1800, bannerMs = 2800 } = {}) {
    this.chapterNo += 1;
    const no = String(this.chapterNo).padStart(2, '0');
    this._mark(`${no} ${title}`);
    this._tag = `${no} · ${title}`;
    await this._caption(null);
    await this._overlay(([k, t, s, ms, tag]) => { window.__demo.chapter(k, t, s, ms); window.__demo.tag(tag); },
      [kicker ?? `Feature ${no}`, title, subtitle, bannerMs, this._tag]);
    await sleep(holdMs);
  }

  /** Caption bar. `sub` = optional smaller second line. position: 'bottom' | 'top' (default from opts.captionPosition). */
  async caption(text, { sub, position, holdMs = 0 } = {}) {
    await this._caption(text, sub, position ?? this.opts.captionPosition);
    if (holdMs) await sleep(holdMs);
  }
  async clearCaption() { await this._caption(null); }
  async _caption(text, sub, position = this.opts.captionPosition) {
    await this._overlay(([t, s, p]) => {
      const el = document.getElementById('__demo_caption');
      if (el) { el.style.bottom = p === 'top' ? 'auto' : '34px'; el.style.top = p === 'top' ? '64px' : 'auto'; }
      window.__demo.caption(t, s);
    }, [text, sub, position]);
  }

  /** Glowing ring around an element for `ms`. */
  async highlight(target, ms = 1600, { wait = true } = {}) {
    const box = await this._box(target);
    await this._overlay(([b, m]) => window.__demo.ring(b, m), [box, ms]);
    if (wait) await sleep(Math.min(ms, 1200));
  }

  // ───────────────────────────── interaction ─────────────────────────────
  /** Resolve a target to a Locator. Strings are CSS/Playwright selectors on the top page (use demo.left/right for stage panes). */
  loc(target) {
    if (typeof target === 'string') return this.page.locator(target).first();
    return target;
  }

  async _box(target, { scroll = true, timeout = 30_000 } = {}) {
    if (target && typeof target.x === 'number' && typeof target.y === 'number' && !target.locator) {
      return { x: target.x, y: target.y, width: target.width ?? 0, height: target.height ?? 0 };
    }
    const loc = this.loc(target);
    await loc.waitFor({ state: 'visible', timeout });
    if (scroll) {
      const inView = await loc.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.top >= 60 && r.bottom <= window.innerHeight - 60;
      }).catch(() => true);
      if (!inView) {
        await loc.evaluate((el) => el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })).catch(() => {});
        await sleep(750);
      }
    }
    // wait until the box is stable (animations settled)
    let prev = await loc.boundingBox();
    for (let i = 0; i < 10; i++) {
      await sleep(60);
      const cur = await loc.boundingBox();
      if (prev && cur && Math.abs(prev.x - cur.x) < 1 && Math.abs(prev.y - cur.y) < 1) { prev = cur; break; }
      prev = cur;
    }
    if (!prev) throw new Error(`target has no bounding box: ${target}`);
    return prev;
  }

  /** Smoothly move the visible cursor (and the real mouse) to a target's centre (or {x,y}). */
  async moveTo(target, { ms, offset } = {}) {
    const box = await this._box(target);
    const x = box.x + (offset?.x ?? box.width / 2);
    const y = box.y + (offset?.y ?? box.height / 2);
    const dist = Math.hypot(x - this.cursorPos.x, y - this.cursorPos.y);
    const dur = ms ?? Math.round(Math.min(1100, Math.max(380, 260 + dist * 0.55)));
    const t = Date.now();
    await this._overlay(([px, py, d]) => window.__demo.cursor(px, py, d), [x, y, dur]);
    await this.page.mouse.move(x, y, { steps: Math.max(2, Math.round(dur / 24)) });
    await sleep(dur - (Date.now() - t));
    this.cursorPos = { x, y };
    return { x, y, box };
  }

  async hover(target, { holdMs = 700 } = {}) { await this.moveTo(target); await sleep(holdMs); }

  /** Move to the target and click it with a ripple. */
  async click(target, { before = 140, after = 650, offset, button = 'left' } = {}) {
    const { x, y } = await this.moveTo(target, { offset });
    await sleep(before);
    await this._overlay(([px, py]) => window.__demo.down(px, py), [x, y]);
    await this.page.mouse.down({ button });
    await sleep(80);
    await this.page.mouse.up({ button });
    await this._overlay(() => window.__demo.up());
    await sleep(after);
  }

  /** Click a field and type like a human. opts: { delay, clear, enter, instant } */
  async type(target, text, { delay = 55, clear = false, enter = false, instant = false, after = 400 } = {}) {
    await this.click(target, { after: 160 });
    if (clear) {
      await this.page.keyboard.press('ControlOrMeta+A');
      await this.page.keyboard.press('Backspace');
    }
    if (instant) await this.loc(target).fill(text);
    else await this.page.keyboard.type(text, { delay });
    if (enter) { await sleep(250); await this.page.keyboard.press('Enter'); }
    await sleep(after);
  }

  async press(key, { after = 400 } = {}) { await this.page.keyboard.press(key); await sleep(after); }

  /** Smooth wheel scroll by `dy` px over whatever is under the cursor (optionally move to `target` first). */
  async scroll(dy, { target, ms = 900 } = {}) {
    if (target) await this.moveTo(target);
    const steps = Math.max(1, Math.round(ms / 16));
    for (let i = 0; i < steps; i++) {
      const t = Date.now();
      await this.page.mouse.wheel(0, dy / steps);
      await sleep(16 - (Date.now() - t));
    }
    await sleep(350);
  }

  /** Drag from one target to another (e.g. kanban cards, sliders). */
  async drag(from, to, { ms = 900 } = {}) {
    const a = await this.moveTo(from);
    await this._overlay(([px, py]) => window.__demo.down(px, py), [a.x, a.y]);
    await this.page.mouse.down();
    const b = await this._box(to, { scroll: false });
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await this._overlay(([px, py, d]) => window.__demo.cursor(px, py, d), [x, y, ms]);
    await this.page.mouse.move(x, y, { steps: Math.round(ms / 20) });
    this.cursorPos = { x, y };
    await sleep(150);
    await this.page.mouse.up();
    await this._overlay(() => window.__demo.up());
    await sleep(500);
  }

  async wait(ms) { await sleep(ms); }

  /** Wait until a target is visible (default 90 s — AI calls can be slow). */
  async waitFor(target, { timeout = 90_000, state = 'visible' } = {}) {
    await this.loc(target).waitFor({ state, timeout });
  }

  /** Wait until `text` is visible somewhere in `scope` (page, FrameLocator or Locator). */
  async waitForText(text, { scope, timeout = 90_000 } = {}) {
    await (scope ?? this.page).getByText(text, { exact: false }).first().waitFor({ state: 'visible', timeout });
  }

  async goto(url, { waitUntil = 'load' } = {}) {
    await this.page.goto(url, { waitUntil });
    await this.page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
    await this._restoreOverlay();
  }
}

function fmt(s) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'] });
    p.on('error', reject);
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(cmd)} exited ${code}`))));
  });
}

function stageHtml({ left, right, title, subtitle, phoneW, phoneH, VW, VH, accent, accent2 }) {
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const gap = 32, header = 56, bezel = 12, statusH = 34, homeH = 22;
  const phoneOuterW = phoneW + bezel * 2;
  const rightW = VW - phoneOuterW - gap * 3;
  const rightH = VH - header - gap - 34;
  const host = (u) => { try { const x = new URL(u); return x.host + x.pathname; } catch { return u; } };
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title || 'Demo')}</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${VW}px;height:${VH}px;overflow:hidden;font-family:"PingFang SC",-apple-system,BlinkMacSystemFont,sans-serif;color:#fff;
 background:radial-gradient(900px 600px at 10% 0%, ${accent}55, transparent 60%),radial-gradient(900px 700px at 100% 100%, ${accent2}44, transparent 60%),#0b0c10}
header{height:${header}px;display:flex;align-items:center;gap:14px;padding:0 ${gap}px}
header b{font-size:20px;letter-spacing:.5px} header span{opacity:.6;font-size:15px}
.wrap{display:flex;gap:${gap}px;padding:0 ${gap}px;align-items:flex-start}
.label{font-size:13px;letter-spacing:1.5px;text-transform:uppercase;opacity:.75;margin:0 0 10px 4px;display:flex;align-items:center;gap:8px;font-weight:600}
.label i{width:8px;height:8px;border-radius:50%;background:${accent};box-shadow:0 0 10px ${accent}}
.phone{width:${phoneOuterW}px;padding:${bezel}px;border-radius:52px;background:#0a0a0a;box-shadow:0 0 0 2px #2a2a2e,0 30px 80px rgba(0,0,0,.55),inset 0 0 0 1px #3a3a3e}
.screen{border-radius:40px;overflow:hidden;background:#fff;position:relative}
.status{height:${statusH}px;display:flex;align-items:center;justify-content:space-between;padding:0 26px 0 30px;color:#111;font-weight:600;font-size:15px;background:var(--sb,#fff)}
.island{position:absolute;left:50%;top:8px;transform:translateX(-50%);width:110px;height:28px;border-radius:20px;background:#000}
.home{height:${homeH}px;display:flex;align-items:center;justify-content:center;background:var(--sb,#fff)}
.home i{width:130px;height:5px;border-radius:4px;background:#111;opacity:.85}
iframe{border:0;display:block;background:#fff}
.browser{width:${rightW}px;border-radius:14px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.5),0 0 0 1px rgba(255,255,255,.08);background:#1c1d22}
.bar{height:34px;display:flex;align-items:center;gap:8px;padding:0 14px;background:#1c1d22}
.dot{width:11px;height:11px;border-radius:50%}
.url{margin-left:14px;flex:1;height:22px;border-radius:7px;background:#2a2b31;color:#aab;font-size:12px;display:flex;align-items:center;padding:0 10px}
</style></head><body>
<header><b>${esc(title || '')}</b><span>${esc(subtitle || '')}</span></header>
<div class="wrap">
  <div><div class="label"><i></i>${esc(left.label || 'Mobile')}</div>
    <div class="phone"><div class="screen" style="--sb:${left.statusBg || '#fff'}">
      <div class="status"><span>9:41</span><span style="display:flex;gap:6px;align-items:center"><svg width="18" height="11" viewBox="0 0 18 11"><rect x="0" y="7" width="3" height="4" rx="1" fill="#111"/><rect x="5" y="5" width="3" height="6" rx="1" fill="#111"/><rect x="10" y="2.5" width="3" height="8.5" rx="1" fill="#111"/><rect x="15" y="0" width="3" height="11" rx="1" fill="#111"/></svg><svg width="26" height="12" viewBox="0 0 26 12"><rect x="0.5" y="0.5" width="22" height="11" rx="3" fill="none" stroke="#111" opacity=".5"/><rect x="2" y="2" width="19" height="8" rx="2" fill="#111"/><rect x="23.5" y="4" width="2" height="4" rx="1" fill="#111" opacity=".5"/></svg></span></div><div class="island"></div>
      <iframe id="left" name="left" src="${esc(left.url)}" style="width:${phoneW}px;height:${phoneH - statusH - homeH}px"></iframe>
      <div class="home"><i></i></div></div></div></div>
  <div><div class="label"><i></i>${esc(right.label || 'Web')}</div>
    <div class="browser"><div class="bar"><span class="dot" style="background:#ff5f57"></span><span class="dot" style="background:#febc2e"></span><span class="dot" style="background:#28c840"></span><span class="url">${esc(host(right.url))}</span></div>
      <iframe id="right" name="right" src="${esc(right.url)}" style="width:${rightW}px;height:${rightH - 34}px"></iframe></div></div>
</div></body></html>`;
}
