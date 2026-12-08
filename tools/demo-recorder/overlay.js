// Injected into the top-level document of every recorded page (via addInitScript).
// Draws: animated fake cursor + click ripples, captions, chapter banners, title/end cards, highlight rings.
// Everything is pointer-events:none so it never interferes with the app under test.
(() => {
  if (window.top !== window) return;
  if (window.__demo) return;

  const FONT = `"PingFang SC","Hiragino Sans GB",-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif`;
  const css = `
  #__demo_root{position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:${FONT};-webkit-font-smoothing:antialiased}
  #__demo_root *{box-sizing:border-box;text-transform:none;text-shadow:none;font-family:inherit;letter-spacing:normal}
  #__demo_card,#__demo_card *,#__demo_caption,#__demo_caption *,#__demo_chapter,#__demo_chapter *,#__demo_tag,#__demo_tag *{color:#fff}
  #__demo_cursor{position:fixed;left:0;top:0;width:28px;height:28px;transform:translate(-100px,-100px);will-change:transform;filter:drop-shadow(0 2px 4px rgba(0,0,0,.35))}
  #__demo_cursor svg{width:28px;height:28px;display:block}
  #__demo_cursor.__d_down svg{transform:scale(.86);transform-origin:4px 4px;transition:transform .08s}
  .__demo_ripple{position:fixed;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:3px solid var(--demo-accent,#6366f1);opacity:.9;animation:__demo_ripple .6s ease-out forwards}
  @keyframes __demo_ripple{to{transform:scale(4.2);opacity:0}}
  #__demo_caption{position:fixed;left:50%;bottom:34px;transform:translate(-50%,20px);max-width:72%;padding:14px 26px 14px 22px;border-radius:16px;
    background:rgba(12,14,20,.82);backdrop-filter:blur(14px) saturate(1.4);-webkit-backdrop-filter:blur(14px) saturate(1.4);color:#fff;font-size:22px;line-height:1.45;font-weight:500;letter-spacing:.2px;
    box-shadow:0 12px 40px rgba(0,0,0,.28), inset 0 0 0 1px rgba(255,255,255,.08);opacity:0;transition:opacity .35s ease, transform .35s cubic-bezier(.2,.8,.2,1);display:flex;gap:14px;align-items:center}
  #__demo_caption.__d_show{opacity:1;transform:translate(-50%,0)}
  #__demo_caption .__d_bar{width:4px;align-self:stretch;border-radius:4px;background:var(--demo-accent,#6366f1);flex:none}
  #__demo_caption .__d_sub{display:block;font-size:15px;opacity:.7;font-weight:400;margin-top:2px}
  #__demo_chapter{position:fixed;left:40px;bottom:120px;padding:22px 30px 22px 26px;border-radius:20px;min-width:360px;max-width:640px;
    background:linear-gradient(135deg,rgba(12,14,20,.9),rgba(12,14,20,.78));backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);color:#fff;
    box-shadow:0 24px 60px rgba(0,0,0,.35), inset 0 0 0 1px rgba(255,255,255,.08);opacity:0;transform:translateX(-30px);transition:opacity .45s ease, transform .55s cubic-bezier(.2,.8,.2,1)}
  #__demo_chapter.__d_show{opacity:1;transform:none}
  #__demo_chapter .__d_k{font-size:13px;letter-spacing:3px;text-transform:uppercase;color:var(--demo-accent,#6366f1);font-weight:700;filter:brightness(1.35)}
  #__demo_chapter .__d_t{font-size:34px;font-weight:700;margin-top:6px;letter-spacing:.5px}
  #__demo_chapter .__d_s{font-size:17px;opacity:.75;margin-top:6px;line-height:1.5}
  #__demo_tag{position:fixed;right:18px;top:14px;padding:7px 14px;border-radius:999px;background:rgba(12,14,20,.72);color:#fff;font-size:13px;font-weight:600;letter-spacing:.3px;
    backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);opacity:0;transition:opacity .4s;display:flex;align-items:center;gap:8px}
  #__demo_tag.__d_show{opacity:.92}
  #__demo_tag i{width:8px;height:8px;border-radius:50%;background:var(--demo-accent,#6366f1);box-shadow:0 0 10px var(--demo-accent,#6366f1)}
  #__demo_card{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#fff;opacity:0;transition:opacity .6s ease;
    background:radial-gradient(1200px 700px at 20% 10%, var(--demo-accent2,#8b5cf6) 0%, transparent 60%), radial-gradient(900px 600px at 85% 90%, var(--demo-accent,#6366f1) 0%, transparent 55%), #07080d;}
  #__demo_card.__d_show{opacity:1}
  #__demo_card .__d_grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:56px 56px;mask-image:radial-gradient(ellipse at center,#000 30%,transparent 75%)}
  #__demo_card .__d_inner{position:relative;transform:translateY(16px);transition:transform 1s cubic-bezier(.2,.8,.2,1)}
  #__demo_card.__d_show .__d_inner{transform:none}
  #__demo_card .__d_kicker{font-size:18px;letter-spacing:6px;text-transform:uppercase;opacity:.75;font-weight:600}
  #__demo_card .__d_title{font-size:96px;font-weight:800;letter-spacing:2px;margin-top:18px;line-height:1.05;text-shadow:0 10px 50px rgba(0,0,0,.35)}
  #__demo_card .__d_subtitle{font-size:32px;margin-top:22px;opacity:.9;font-weight:500}
  #__demo_card .__d_chips{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:44px;max-width:1100px}
  #__demo_card .__d_chip{padding:10px 18px;border-radius:999px;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);font-size:18px;font-weight:500;backdrop-filter:blur(8px)}
  #__demo_card .__d_lines{margin-top:36px;font-size:22px;line-height:1.9;opacity:.85}
  .__demo_ring{position:fixed;border-radius:14px;box-shadow:0 0 0 3px var(--demo-accent,#6366f1), 0 0 0 9999px rgba(0,0,0,.0), 0 0 28px 6px var(--demo-accent,#6366f1);animation:__demo_ring 1.2s ease-in-out infinite;transition:opacity .3s}
  @keyframes __demo_ring{50%{box-shadow:0 0 0 5px var(--demo-accent,#6366f1), 0 0 0 9999px rgba(0,0,0,0), 0 0 40px 10px var(--demo-accent,#6366f1)}}
  `;

  const cursorSvg = `<svg viewBox="0 0 28 28"><path d="M4 2.5 L4 22 L9.2 17.4 L12.6 25 L16.2 23.4 L12.9 16 L20 16 Z" fill="#111" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>`;

  function mount() {
    if (document.getElementById('__demo_root')) return;
    const style = document.createElement('style');
    style.textContent = css;
    const root = document.createElement('div');
    root.id = '__demo_root';
    root.innerHTML = `<div id="__demo_card"><div class="__d_grid"></div><div class="__d_inner"></div></div>
      <div id="__demo_tag"><i></i><span></span></div>
      <div id="__demo_chapter"><div class="__d_k"></div><div class="__d_t"></div><div class="__d_s"></div></div>
      <div id="__demo_caption"><span class="__d_bar"></span><span class="__d_txt"></span></div>
      <div id="__demo_cursor">${cursorSvg}</div>`;
    (document.head || document.documentElement).appendChild(style);
    (document.body || document.documentElement).appendChild(root);
    const s = window.__demoState;
    if (s) {
      api.setTheme(s.accent, s.accent2);
      api.cursor(s.x, s.y, 0);
      if (s.tag) api.tag(s.tag);
    }
  }

  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let chapterTimer;

  const api = {
    mount,
    setTheme(accent, accent2) {
      window.__demoState = { ...(window.__demoState || {}), accent, accent2 };
      document.documentElement.style.setProperty('--demo-accent', accent);
      document.documentElement.style.setProperty('--demo-accent2', accent2 || accent);
    },
    cursor(x, y, ms = 0, ease = 'cubic-bezier(.22,.8,.26,1)') {
      mount();
      window.__demoState = { ...(window.__demoState || {}), x, y };
      const c = $('__demo_cursor');
      c.style.transition = ms ? `transform ${ms}ms ${ease}` : 'none';
      c.style.transform = `translate(${x - 4}px, ${y - 3}px)`;
    },
    down(x, y) {
      mount();
      $('__demo_cursor').classList.add('__d_down');
      const r = document.createElement('div');
      r.className = '__demo_ripple';
      r.style.left = x + 'px';
      r.style.top = y + 'px';
      $('__demo_root').appendChild(r);
      setTimeout(() => r.remove(), 700);
    },
    up() { mount(); $('__demo_cursor').classList.remove('__d_down'); },
    caption(text, sub) {
      mount();
      const el = $('__demo_caption');
      if (!text) { el.classList.remove('__d_show'); return; }
      el.querySelector('.__d_txt').innerHTML = esc(text) + (sub ? `<span class="__d_sub">${esc(sub)}</span>` : '');
      el.classList.add('__d_show');
    },
    chapter(kicker, title, sub, ms) {
      mount();
      const el = $('__demo_chapter');
      el.querySelector('.__d_k').textContent = kicker || '';
      el.querySelector('.__d_t').textContent = title || '';
      el.querySelector('.__d_s').textContent = sub || '';
      el.classList.add('__d_show');
      clearTimeout(chapterTimer);
      chapterTimer = setTimeout(() => el.classList.remove('__d_show'), ms || 2600);
    },
    tag(text) {
      mount();
      window.__demoState = { ...(window.__demoState || {}), tag: text };
      const el = $('__demo_tag');
      if (!text) { el.classList.remove('__d_show'); return; }
      el.querySelector('span').textContent = text;
      el.classList.add('__d_show');
    },
    card(opts) {
      mount();
      const el = $('__demo_card');
      const cur = $('__demo_cursor');
      if (!opts) { el.classList.remove('__d_show'); cur.style.opacity = '1'; return; }
      cur.style.opacity = '0';
      const chips = (opts.chips || []).map((c) => `<span class="__d_chip">${esc(c)}</span>`).join('');
      const lines = (opts.lines || []).map((l) => `<div>${esc(l)}</div>`).join('');
      el.querySelector('.__d_inner').innerHTML = `${opts.kicker ? `<div class="__d_kicker">${esc(opts.kicker)}</div>` : ''}
        <div class="__d_title">${esc(opts.title)}</div>${opts.subtitle ? `<div class="__d_subtitle">${esc(opts.subtitle)}</div>` : ''}
        ${chips ? `<div class="__d_chips">${chips}</div>` : ''}${lines ? `<div class="__d_lines">${lines}</div>` : ''}`;
      requestAnimationFrame(() => el.classList.add('__d_show'));
    },
    ring(box, ms) {
      mount();
      const r = document.createElement('div');
      r.className = '__demo_ring';
      const pad = 6;
      Object.assign(r.style, { left: box.x - pad + 'px', top: box.y - pad + 'px', width: box.width + pad * 2 + 'px', height: box.height + pad * 2 + 'px' });
      $('__demo_root').appendChild(r);
      setTimeout(() => { r.style.opacity = '0'; setTimeout(() => r.remove(), 350); }, ms || 1500);
    },
  };
  window.__demo = api;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  // keep the overlay alive if an app wipes <body> (e.g. full re-render)
  new MutationObserver(() => { if (!document.getElementById('__demo_root') && document.body) mount(); })
    .observe(document.documentElement, { childList: true, subtree: false });
  document.addEventListener('DOMContentLoaded', () => {
    new MutationObserver(() => { if (!document.getElementById('__demo_root')) mount(); }).observe(document.body, { childList: true });
  });
})();
