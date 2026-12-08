// Regenerate README screenshots (docs/screenshots/*.png) with headless Playwright.
// Requires ./dev.sh running. Usage: node scripts/screenshots.mjs
// Resets the demo data first, then drives the real UI (real inference + real local LLM).
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const WEB = process.env.MEDVISION_WEB ?? 'http://127.0.0.1:4400';
const API = process.env.MEDVISION_API ?? 'http://127.0.0.1:4401';
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots');
const $ = (n) => `[data-demo="${n}"]`;

await mkdir(OUT, { recursive: true });
const reset = await fetch(`${API}/api/admin/reset`, { method: 'POST' });
if (!reset.ok) throw new Error('reset failed — is ./dev.sh running?');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const shot = async (name) => {
	await page.waitForTimeout(700);
	await page.screenshot({ path: path.join(OUT, name) });
	console.log('✓', name);
};
const open = async (sample) => {
	await page.click($(`sample-${sample}`));
	await page.waitForSelector(`${$('analysis-panel')}[data-sample="${sample}"][data-state="ready"]`);
	await page.click($('analyze'));
	await page.waitForSelector(`${$('analysis-panel')}[data-sample="${sample}"][data-state="done"]`, { timeout: 60_000 });
	await page.waitForTimeout(4200); // let toasts fade
};

await page.goto(WEB, { waitUntil: 'networkidle' });

// 02 — chest X-ray with Grad-CAM (radiological orientation markers)
await page.click($('filter-pneumonia'));
await open('pneumonia-03');
await shot('02-analysis-chest.png');

// 01 — brain MRI workstation
await page.click($('filter-brain'));
await open('brain-01');
await shot('01-workstation.png');

// 03 — embedding explorer
await page.click($('goto-explorer'));
await page.waitForSelector($('umap-current'), { timeout: 30_000 });
await page.waitForTimeout(1500);
await shot('03-explorer.png');

// 04 — Vision Agent (real local LLM call)
await page.click($('nav-agent'));
await page.click($('prompt-0'));
await page.waitForSelector(`${$('chat-log')}[data-state="done"]`, { timeout: 300_000 });
await page.locator($('tool-trace')).first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
await page.locator($('chat-log')).evaluate((el) => el.scrollBy(0, -70));
await shot('04-agent.png');
await page.locator($('report-card')).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
await shot('04b-agent-report.png');

// 05 — reports
await page.click($('nav-reports'));
await page.waitForSelector(`${$('report-editor')}[data-state="draft"]`, { timeout: 30_000 });
await shot('05-reports.png');

// 06 — model lab
await page.click($('nav-models'));
await page.waitForSelector($('training-curves'));
await shot('06-models.png');
await page.click($('model-blood'));
await shot('06b-models-blood.png');

// 07 — batch
await page.click($('nav-batch'));
await page.click($('select-hard'));
await page.click($('pick-blood-05'));
await page.click($('pick-derma-11'));
await page.click($('batch-start'));
await page.waitForSelector(`${$('batch-progress')}[data-state="done"]`, { timeout: 300_000 });
await page.waitForTimeout(4500);
await shot('07-batch.png');

await browser.close();
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors');
