// Undo and the end-of-game replay rebuild the game from its move list. node tests/undo.ui.mjs <url> [old-app.js]
import { createRequire } from 'node:module'; import { homedir } from 'node:os'; import { join } from 'node:path'; import { readFileSync } from 'node:fs';
const pw = createRequire(join(homedir(), '.claude/tools/') + 'x.js')('playwright');
setTimeout(() => process.exit(3), 80000).unref();
const b = await pw.webkit.launch(), c = await b.newContext({ viewport: { width: 393, height: 659 }, serviceWorkers: 'block' }), p = await c.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
if (process.argv[3]) await c.route(/js\/app\.js/, (r) => r.fulfill({ body: readFileSync(process.argv[3], 'utf8'), contentType: 'text/javascript' }));
await p.goto(process.argv[2]); await p.waitForTimeout(1200);
await p.evaluate(() => window.COACH && COACH.closeOffer && COACH.closeOffer());
await p.getByRole('button', { name: /^(Start|New game)/ }).first().click().catch(() => {});
await p.waitForTimeout(800);
const left = () => p.evaluate(() => { const v = Object.values(localStorage).map((x) => { try { return JSON.parse(x); } catch (e) { return null; } }).find((x) => x && x.game); return v ? v.game.st.moves : -1; });
for (let i = 0; i < 2; i++) { await p.waitForSelector('#btn-hint:not([disabled])', { timeout: 15000 }); await p.click('#btn-hint'); await p.waitForTimeout(900); await p.click('#btn-place'); await p.waitForTimeout(400); }
await p.waitForSelector('#btn-undo:not([disabled])', { timeout: 15000 }); await p.waitForTimeout(1500);
const a = await left(); await p.click('#btn-undo'); await p.waitForTimeout(700); const z = await left();
console.log('moves before Undo', a, 'after', z, 'errors', errs);
console.log(z < a && !errs.length ? 'PASS' : 'FAIL');
await b.close(); process.exit(z < a && !errs.length ? 0 : 1);
