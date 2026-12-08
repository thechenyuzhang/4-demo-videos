#!/usr/bin/env node
// Generates the food photography / shop banners ONCE via the local image
// sidecar (tools/imagegen, SDXL-Turbo on Apple mps — $0, nothing leaves the
// machine) and stores optimised WebP files in services/api/assets/images.
// Existing files are skipped, so seeding never regenerates them.
//
//   node scripts/gen-images.mjs            # generate missing images
//   node scripts/gen-images.mjs --force    # regenerate everything
//   node scripts/gen-images.mjs --check    # exit 1 if any image is missing (no sidecar call)
//   IMAGE_API_BASE_URL=http://localhost:4500/v1 node scripts/gen-images.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import http from 'node:http';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assets = join(root, 'services/api/assets/images');
const catalog = JSON.parse(readFileSync(join(root, 'services/api/internal/seed/catalog.json'), 'utf8'));
const base = (process.env.IMAGE_API_BASE_URL || 'http://localhost:4500/v1').replace(/\/$/, '');
const force = process.argv.includes('--force');
const MAX_BYTES = 80 * 1024;

const STYLE = ', professional food photography, appetizing, soft natural window light, shallow depth of field, 35mm lens, vibrant colors, high detail, clean background';
const NEGATIVE = 'text, letters, watermark, logo, people, hands, fingers, blurry, deformed, low quality, cartoon, illustration, oversaturated';

const jobs = [];
for (const m of catalog.merchants) {
  jobs.push({ file: `shops/${m.slug}.webp`, prompt: m.banner_prompt, size: '768x512' });
  for (const c of m.categories) for (const d of c.dishes) jobs.push({ file: `dishes/${d.slug}.webp`, prompt: d.prompt, size: '512x512' });
}
for (const b of catalog.home_banners) jobs.push({ file: `banners/${b.slug}.webp`, prompt: b.prompt, size: '768x512' });

if (process.argv.includes('--check')) {
  const missing = jobs.filter((j) => !existsSync(join(assets, j.file)));
  console.log(missing.length ? `${missing.length}/${jobs.length} images missing` : `all ${jobs.length} images present`);
  process.exit(missing.length ? 1 : 0);
}

// The sidecar serialises requests (and may be shared with other projects), so a
// request can wait in line for minutes: use node:http without a header timeout.
function postJSON(url, body, timeoutMs = 20 * 60 * 1000) {
  return new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify(body));
    const req = http.request(url, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': data.length } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}: ${text.slice(0, 200)}`));
        resolve(JSON.parse(text));
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end(data);
  });
}

function seedFor(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h % 1_000_000;
}

function toWebp(png, out) {
  for (const q of [78, 70, 62, 54, 46]) {
    try {
      execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', '-af', png, '-o', out]);
    } catch {
      execFileSync('magick', [png, '-quality', String(q), out]);
    }
    if (statSync(out).size <= MAX_BYTES) return q;
  }
  return -1;
}

const health = await fetch(base.replace(/\/v1$/, '') + '/health').then((r) => r.json()).catch(() => null);
if (!health?.ok) {
  console.error(`image sidecar not reachable at ${base} — start it with tools/imagegen/run.sh`);
  process.exit(1);
}
let made = 0;
for (const [i, job] of jobs.entries()) {
  const out = join(assets, job.file);
  if (!force && existsSync(out)) continue;
  mkdirSync(dirname(out), { recursive: true });
  const t0 = Date.now();
  let data;
  for (let attempt = 1; ; attempt++) {
    try {
      ({ data } = await postJSON(`${base}/images/generations`, {
        prompt: job.prompt + STYLE, negative_prompt: NEGATIVE, size: job.size, n: 1,
        steps: Number(process.env.IMAGE_STEPS || 4), seed: seedFor(job.file), response_format: 'b64_json',
      }));
      break;
    } catch (err) {
      if (attempt >= 3) throw err;
      console.warn(`${job.file}: ${err.message} — retrying (${attempt}/3)`);
    }
  }
  const png = join(tmpdir(), `campusbite-${process.pid}.png`);
  writeFileSync(png, Buffer.from(data[0].b64_json, 'base64'));
  const q = toWebp(png, out);
  rmSync(png, { force: true });
  made++;
  console.log(`[${i + 1}/${jobs.length}] ${job.file} ${(statSync(out).size / 1024).toFixed(0)} KB q=${q} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
console.log(`done: ${made} generated, ${jobs.length - made} already present`);
