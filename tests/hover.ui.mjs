// Every button stays readable while it is pointed at or just tapped (a phone keeps :hover on the last button tapped).
// Usage: node tests/hover.ui.mjs [--shots <dir>]     SITE_ROOT=<other checkout> tests that one
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enter } from './enter.mjs';

const ROOT = resolve(process.env.SITE_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..'));
const pw = createRequire(import.meta.url)(join(homedir(), '.claude/tools/node_modules/playwright'));
const shots = process.argv.includes('--shots') ? resolve(process.argv[process.argv.indexOf('--shots') + 1]) : null;
if (shots) mkdirSync(shots, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html');
  try { const b = await readFile(join(ROOT, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL = `http://127.0.0.1:${server.address().port}/`;
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (c) pass++; else fail++; };

// text on fill, WCAG contrast; a see-through fill is laid over the dark page
const contrast = (el) => {
  const rgba = (s) => { const n = s.match(/[\d.]+/g).map(Number); return n.length > 3 ? n : [...n, 1]; };
  const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const cs = getComputedStyle(el), bg = rgba(cs.backgroundColor), page = [15, 17, 23];
  const fill = bg.slice(0, 3).map((v, i) => v * bg[3] + page[i] * (1 - bg[3])), a = lum(fill), b = lum(rgba(cs.color));
  return Math.round((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) * 10) / 10;
};

async function open(engine, opt) {
  const b = await pw[engine].launch(), ctx = await b.newContext({ ...opt, serviceWorkers: 'block' });
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('coach-offer:carc-first', 'true'); } catch {} });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.goto(URL); await enter(page); await page.waitForTimeout(600);
  return { b, page };
}
async function firstMove(page) {
  await page.waitForFunction(() => CarcApp.isHumanTurn(), null, { timeout: 20000 });
  await page.evaluate(() => { const L = CarcEngine.legalPlacements(CarcApp.state.game.st)[0]; CarcApp.pickCell(L.x, L.y); });
  await page.waitForTimeout(400);
}

{ // phone: the way it was reported
  const { b, page } = await open('webkit', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } });
  await firstMove(page);
  await page.tap('#btn-place'); await page.waitForTimeout(500);
  await page.tap('#tabs [data-tab="settings"]'); await page.waitForTimeout(400);
  await page.tap('#btn-new'); await page.waitForTimeout(400);
  const t = await page.textContent('#btn-new'), c = await page.$eval('#btn-new', contrast);
  ok(/Start over/.test(t) && c >= 4.5, `393: "${t}" after the tap is readable (contrast ${c})`);
  if (shots) await page.screenshot({ path: join(shots, '393-start-over.png') });
  await b.close();
}
{ // laptop: point at every kind of button, on the table and in Settings
  const { b, page } = await open('chromium', { viewport: { width: 1440, height: 900 } });
  await firstMove(page);
  const real = async (sel) => { await page.hover(sel); await page.waitForTimeout(250); const c = await page.$eval(sel, contrast); ok(c >= 4.5, `1440: ${sel} pointed at (contrast ${c})`); };
  await real('#btn-place');
  if (shots) await page.screenshot({ path: join(shots, '1440-place.png') });
  await real('#btn-hint');
  await page.click('#tabs [data-tab="settings"]'); await page.waitForTimeout(300);
  await real('#btn-new');
  if (shots) await page.screenshot({ path: join(shots, '1440-new-game.png') });
  for (const view of ['view-play', 'view-settings']) for (const cls of ['', 'primary', 'warm', 'ghost', 'primary small', 'warm small']) {
    await page.evaluate(([v, k]) => { document.getElementById('t-b')?.remove(); document.getElementById('t-w')?.remove();
      const w = document.createElement('div'); w.id = 't-w'; w.innerHTML = `<button class="btn ${k}" id="t-b">Start over?</button>`;
      const host = document.getElementById(v), box = host.cloneNode(false); box.hidden = false; box.style.cssText = 'position:fixed;left:20px;top:20px;width:200px;height:60px;z-index:99999;display:block;color:' + getComputedStyle(host).color; w.style.cssText = 'padding:4px';
      box.appendChild(w); box.id = v; document.body.prepend(box); }, [view, cls]);
    await page.hover('#t-b', { force: true }); await page.waitForTimeout(220);
    const c = await page.$eval('#t-b', contrast), on = await page.$eval('#t-b', (e) => e.matches(':hover'));
    ok(on && c >= 4.5, `1440: .btn ${cls || '(plain)'} in #${view} pointed at (contrast ${c})`);
    await page.evaluate(() => document.getElementById('t-w').parentNode.remove());
  }
  await b.close();
}
server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
