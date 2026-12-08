// Ad-hoc headless screenshot helper: node scripts/shot.mjs <path> <out.png> [actions-json]
import { chromium } from 'playwright';
const [, , path = '/', out = 'shot.png', actions = '[]'] = process.argv;
const browser = await chromium.launch();
const t0 = Date.now();
// default = the demo recorder's viewport (1536×864 @1.25 → 1080p); SHOT_VIEWPORT=1920x1080 to override
const [vw, vh] = (process.env.SHOT_VIEWPORT ?? '1536x864').split('x').map(Number);
const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: Number(process.env.SHOT_DPR ?? 1) });
if (process.env.SHOT_STUDY) await page.addInitScript((id) => localStorage.setItem('medvision.current', id), process.env.SHOT_STUDY);
const logs = [];
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(`http://127.0.0.1:4400${path}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
for (const a of JSON.parse(actions)) {
	if (a.click) await page.click(`[data-demo="${a.click}"]`);
	if (a.sel) await page.click(a.sel);
	if (a.fill) await page.fill(`[data-demo="${a.fill}"]`, a.value);
	if (a.press) await page.keyboard.press(a.press);
	if (a.wait) await page.waitForTimeout(a.wait);
	if (a.waitFor) await page.waitForSelector(`[data-demo="${a.waitFor}"]`, { timeout: a.timeout ?? 60000 });
	if (a.goto) await page.goto(`http://127.0.0.1:4400${a.goto}`, { waitUntil: 'networkidle' });
	if (a.drag) {
		const box = await page.locator(`[data-demo="${a.drag}"]`).boundingBox();
		const [x1, y1, x2, y2] = a.path;
		await page.mouse.move(box.x + box.width * x1, box.y + box.height * y1);
		await page.mouse.down({ button: a.button ?? 'left' });
		await page.mouse.move(box.x + box.width * x2, box.y + box.height * y2, { steps: 12 });
		await page.mouse.up({ button: a.button ?? 'left' });
	}
	if (a.waitSel) await page.waitForSelector(a.waitSel, { timeout: a.timeout ?? 60000 });
	if (a.hover) await page.hover(a.hover);
	if (a.eval) await page.evaluate(a.eval);
	if (a.upload) await page.setInputFiles(`[data-demo="${a.upload}"]`, a.files);
	if (a.shot) await page.screenshot({ path: a.shot });
	if (a.log) console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${a.log}`);
}
await page.screenshot({ path: out });
console.log(logs.join('\n') || 'no console errors');
await browser.close();
