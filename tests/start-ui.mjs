// The first screen (a picture card per expansion, one Continue bar), headless iPhone WebKit + laptop Chrome.
//   node tests/start-ui.mjs [shotDir]     SITE_ROOT=<other checkout> tests that one; ONLY=phone|laptop runs one of them
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(process.env.SITE_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..')), SHOTS = process.argv[2];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright');
// card -> the setup's switches [River, Inns & Cathedrals, Traders & Builders]
const CARDS = { base: [false, false, false], river: [true, false, false], ic: [false, true, false], tb: [false, false, true] };
// js/net.js without the network: sessionStorage.room = 'lobby' | 'playing' brings a room back on resume(), 'gone' doesn't
const NET = `const L = {}; let snap = null; const emit = () => (L.change || (() => {}))(snap);
self.CarcNet = { createOnline: () => ({ on: (k, f) => { L[k] = f; }, act: async () => ({ ok: true }), start: async () => ({ ok: true }), createRoom: async () => ({ ok: true }), joinRoom: async () => ({ ok: false, message: 'no' }),
  leave: async () => { localStorage.removeItem('online.carcassonne'); snap = { status: 'left', seats: [] }; emit(); },
  resume: async () => { const r = sessionStorage.room; if (r === 'gone') { localStorage.removeItem('online.carcassonne'); return false; }
    const st = CarcEngine.newGame({ players: 2, seed: 5 }); st.names = ['Ann', 'Bo'];
    snap = { status: r, code: '42', isHost: true, mySeat: 0, myTurn: true, options: { levels: [] }, pub: r === 'playing' ? CarcEngine.view(st) : null, seats: [{ kind: 'human', name: 'Ann', online: true }, r === 'playing' ? { kind: 'human', name: 'Bo', online: true } : { kind: 'empty' }] };
    emit(); return true; } }) };
window.dispatchEvent(new Event('carcnet'));`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

for (const [name, engine, viewport] of [['phone', 'webkit', { width: 393, height: 659 }], ['laptop', 'chromium', { width: 1280, height: 800 }]]) {
  if (process.env.ONLY && process.env.ONLY !== name) continue;
  test(name, { timeout: 240000 }, async (t) => {
    const srv = http.createServer(async (q, r) => {
      const p = decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html');
      if (p === '/js/net.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(NET); return; }
      try { const b = await readFile(join(ROOT, p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); }
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    t.after(() => { srv.closeAllConnections(); srv.close(); });
    const browser = await pw[engine].launch(); t.after(() => browser.close());
    const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: 'reduce', ...(name === 'phone' ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    const p = await ctx.newPage(), errs = [], URL0 = `http://127.0.0.1:${srv.address().port}/`;
    p.setDefaultTimeout(6000); p.on('pageerror', (e) => errs.push(e.message));
    const wait = (ms) => p.waitForTimeout(ms);
    const shot = async (n) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, `${n}-${name}.png`) }); };
    const calm = async () => { const no = p.getByText('No thanks', { exact: true }); if (await no.isVisible().catch(() => false)) { await no.click(); await wait(200); } };
    const open = async (h = '') => { await p.goto('about:blank'); await p.goto(URL0 + h); await p.waitForFunction(() => window.CarcApp); await wait(500); await calm(); };
    const cards = () => p.locator('[data-st-card]:visible').count();
    const saved = () => p.evaluate(() => { const g = JSON.parse(localStorage['carcassonne:v1']).game; return g ? { gid: g.gid, o: [!!g.st.opts.river, !!g.st.opts.ic, !!g.st.opts.tb], n: g.st.moves } : null; });
    const games = () => p.evaluate(() => Profile.stats().games);
    const inGame = () => p.locator('#board').isVisible();
    const picked = () => p.evaluate(() => ['river', 'ic', 'tb'].map((k) => document.querySelector(`#view-new [data-sw="${k}"]`).getAttribute('aria-checked') === 'true'));
    const tap = (k) => p.click(`#view-new [data-sw="${k}"]`);
    const back = async () => { await p.goBack({ waitUntil: 'commit' }).catch(() => {}); await wait(400); };
    const tab = (k) => p.click(`#tabs [data-tab=${k}]`);
    const yes = '.pf-ask [data-a="1"]', no = '.pf-ask [data-a="0"]', asks = () => p.locator('.pf-ask').count();
    const mine = async () => { await p.waitForFunction(() => CarcApp.isHumanTurn(), null, { timeout: 15000 }); };
    const move = () => p.evaluate(() => CarcApp.submit(CarcAI.choose(CarcApp.state.game.st, 'easy')));

    await t.test('opening the site for the first time shows the four cards on one screen, no game dealt', async () => {
      await open(); assert.equal(await cards(), 4); assert.equal(await saved(), null);
      const s = await p.evaluate(() => { const e = document.querySelector('#start'), nav = document.querySelector('#tabs').getBoundingClientRect(), foot = document.querySelector('.st-foot').getBoundingClientRect().bottom; return { scroll: e.scrollHeight - e.clientHeight, page: document.documentElement.scrollWidth - innerWidth, foot, bar: nav.top > 100 ? nav.top : innerHeight, low: Math.min(...[...document.querySelectorAll('.st-card')].map((c) => c.offsetHeight)) }; });
      assert.ok(s.scroll <= 0 && s.page <= 0 && s.foot <= s.bar && s.low >= (name === 'phone' ? 180 : 280), JSON.stringify(s));
      assert.equal(await p.locator('[data-st-go]').count(), 0, 'nothing to continue yet');
      assert.equal(await p.locator('a[href="../"]:visible').count(), 1, 'the Hub icon');
    });
    for (const id of Object.keys(CARDS)) await t.test(`${id}: its card opens the setup with that expansion; back leads to the cards`, async () => {
      await p.click(`[data-st-card="${id}"]`); await p.waitForSelector('#btn-new-go'); assert.deepEqual(await picked(), CARDS[id]); assert.equal(await cards(), 0);
      assert.ok(await p.evaluate(() => { const r = document.querySelector('#view-new [data-sw=tb]').getBoundingClientRect(), b = document.querySelector('.new-bar').getBoundingClientRect(); return r.bottom < b.top && document.documentElement.scrollWidth <= innerWidth; }), 'the switches are on screen');
      if (id === 'ic') { assert.equal(await p.locator('#view-new [data-seg=nseats] [data-v="6"]').count(), 1, '6 players'); await p.reload(); await p.waitForSelector('#btn-new-go'); assert.deepEqual(await picked(), CARDS[id], 'reloaded in the setup'); await shot('setup'); await back(); }
      else { await p.click('.st-back:visible'); await wait(200); }
      assert.equal(await cards(), 4);
    });
    await t.test('a card changes only the expansions; every mix can still be made in the setup', async () => {
      const set = () => p.evaluate(() => { const s = { ...CarcApp.state.set }; for (const k of ['river', 'ic', 'tb']) delete s[k]; return JSON.stringify(s); });
      await p.evaluate(() => { const s = CarcApp.state.set; s.hand = 2; s.farm = '1st'; s.farmers = false; s.smallCity = 2; }); const was = await set();
      await p.click('[data-st-card="ic"]'); await tap('tb'); assert.deepEqual(await picked(), [false, true, true]); await back();
      await p.click('[data-st-card="tb"]'); await back(); await p.click('[data-st-card="base"]'); await back(); assert.equal(await set(), was);
      await p.click('[data-st-card="river"]'); await tap('ic'); await tap('tb'); assert.deepEqual(await picked(), [true, true, true], 'all three');
      assert.equal(await p.evaluate(() => CarcApp.state.set.hand), 1, 'the River has no hands of tiles, as with its switch');
      await p.evaluate(() => Object.assign(CarcApp.state.set, { farm: '3rd', farmers: true, smallCity: 4 })); await back(); assert.equal(await cards(), 4);
    });
    await t.test('"?" shows the rules and doesn’t choose that card', async () => {
      await p.click('[data-st-rules="base"]'); await p.waitForSelector('.coach-rules'); await wait(300); await back(); assert.equal(await p.locator('.coach-rules').count(), 0); assert.equal(await cards(), 4);
      for (const [id, w] of [['river', /River expansion/], ['ic', /Inns & Cathedrals/], ['tb', /Traders & Builders/]]) {
        await p.click(`[data-st-rules="${id}"]`); assert.match(await p.locator('#pop').innerText(), w); if (id === 'ic') await shot('help');
        const r = await p.evaluate(() => { const b = document.querySelector('#pop').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight; }); assert.ok(r, 'the bubble is on screen');
        await back(); assert.equal(await p.locator('#pop').isVisible(), false); assert.equal(await cards(), 4);
      }
      await p.click('[data-st-rules="tb"]'); await p.click('[data-st-card="river"]'); await wait(400); assert.deepEqual(await picked(), CARDS.river, 'a card tapped with the bubble open'); await back(); assert.equal(await cards(), 4);
    });
    let g = null;
    await t.test('a game started from a card survives a reload in the middle', async () => {
      await p.click('[data-st-card="river"]'); await tap('ic'); await p.click('#btn-new-go'); await wait(400); assert.ok(await inGame());
      await mine(); await move(); await wait(200); await mine(); await wait(200); g = await saved(); assert.deepEqual(g.o, [true, true, false]);
      await p.reload(); await p.waitForFunction(() => window.CarcApp); await wait(400);
      assert.ok(await inGame(), 'straight back in the game'); assert.equal(await cards(), 0); assert.deepEqual(await saved(), g);
    });
    await t.test('Back shows the cards; opened in the middle of a computer’s turn, the computer waits for Continue', async () => {
      await back(); assert.equal(await cards(), 4); await shot('continue');
      assert.match(await p.locator('[data-st-go]').innerText(), /Continue\s+River, Inns · 2 players · Your turn/);
      assert.deepEqual(await p.locator('.st-on-now').count(), 2, 'both expansions are marked');
      await p.click('[data-st-go]'); await wait(300); assert.ok(await inGame()); assert.deepEqual(await saved(), g);
      await move(); await tab('play'); await wait(100); assert.equal(await cards(), 4, 'Play tapped in the game: the cards');
      const s = await saved(); assert.equal(s.n, g.n + 1); await wait(2000); assert.deepEqual(await saved(), s, 'the computer waits');
      await tab('settings'); await wait(1200); await back(); assert.equal(await cards(), 4); assert.deepEqual(await saved(), s, 'also from Settings');
      await p.click('[data-st-go]'); await mine(); assert.equal((await saved()).n, s.n + 1, 'one answer after Continue'); await wait(1200); g = await saved(); assert.equal(g.n, s.n + 1, 'and only one');
    });
    await t.test('opening the site again shows the cards with Continue', async () => {
      await open(); assert.equal(await cards(), 4); await p.click('[data-st-go]'); await wait(300); assert.ok(await inGame()); assert.deepEqual(await saved(), g);
      await tab('tiles'); await tab('play'); await wait(300); assert.ok(await inGame(), 'from another section: the game');
      await tab('play'); await wait(300); assert.equal(await cards(), 4);
    });
    await t.test('a card with a game saved keeps it; New game asks first; no keeps it, yes counts the loss once', async () => {
      const n = await games();
      await p.click('[data-st-card="tb"]'); await back(); assert.equal(await cards(), 4); assert.deepEqual(await saved(), g);
      await p.click('[data-st-link="daily"]'); await p.waitForSelector(yes); assert.match(await p.locator('.pf-ask').innerText(), /counts as a loss/); await shot('asks'); await p.click(no); await wait(400); assert.equal(await cards(), 4, 'Daily: no stays on the cards'); assert.deepEqual(await saved(), g);
      await p.click('[data-st-card="tb"]'); await p.click('#btn-new-go'); await p.waitForSelector(yes); await wait(300); await back(); assert.equal(await asks(), 0); assert.ok(await inGame(), 'the phone’s Back = Keep playing'); assert.deepEqual(await saved(), g);
      await tab('play'); await wait(200); await p.click('[data-st-card="tb"]'); await p.click('#btn-new-go'); await p.waitForSelector(yes); assert.match(await p.locator('.pf-ask').innerText(), /counts as a loss/); await p.click(no); await wait(400); assert.ok(await inGame(), 'Keep playing'); assert.deepEqual(await saved(), g); assert.equal(await games(), n);
      await tab('play'); await wait(200); await p.click('[data-st-card="tb"]'); await p.click('#btn-new-go'); await p.click(yes); await wait(500);
      assert.ok(await inGame()); const s = await saved(); assert.deepEqual(s.o, CARDS.tb); assert.notEqual(s.gid, g.gid); assert.equal(await games(), n + 1);
      await back(); assert.equal(await cards(), 4); assert.match(await p.locator('[data-st-go]').innerText(), /Traders & Builders/); g = s;
    });
    await t.test('Play online, Daily and My stats from the cards', async () => {
      await p.click('[data-st-link="stats"]'); await p.waitForSelector('.pf-panel'); await wait(300); await back(); assert.equal(await p.locator('.pf-panel').count(), 0); assert.equal(await cards(), 4);
      await p.click('[data-st-link="online"]'); await wait(300); assert.ok(await p.evaluate(() => { const b = document.querySelector('#net-join').getBoundingClientRect(), d = document.querySelector('.new-bar').getBoundingClientRect(); return b.top > 0 && b.bottom <= d.top; }), 'the room code box is on screen'); await shot('online'); await back(); assert.equal(await cards(), 4);
      await p.click('[data-st-link="daily"]'); await wait(300); if (await asks()) await p.click(yes); await wait(500); assert.ok(await inGame()); await mine(); await move(); await back(); assert.match(await p.locator('[data-st-go]').innerText(), /Daily game/); g = await saved();
      await p.click('[data-st-link="daily"]'); await wait(300); assert.equal(await asks(), 0); assert.ok(await inGame(), 'today’s Daily goes on'); assert.equal((await saved()).gid, g.gid);
    });
    await t.test('straight in: #play, a section, an online game; a room still waiting opens the setup; a room that is gone the cards', async () => {
      const room = (r) => p.evaluate((r) => { sessionStorage.room = r; localStorage['online.carcassonne'] = '{"code":"42"}'; }, r);
      await open('#play'); assert.ok(await inGame()); assert.equal(await cards(), 0); await open('#tiles'); assert.ok(await p.locator('#tgrid').isVisible()); await open('#play');
      await room('playing'); await open(); assert.equal(await cards(), 0); assert.ok(await inGame()); assert.match(await p.locator('#left').innerText(), /Room 42/);
      await tab('play'); await wait(200); assert.equal(await cards(), 0, 'Play tapped in an online game');
      await room('lobby'); await open(); assert.equal(await cards(), 0); assert.equal(await p.locator('#view-new .net-code').innerText(), '42');
      await p.click('#net-leave'); await wait(300); assert.equal((await saved()).gid, g.gid); await p.click('.st-back:visible'); await wait(200); assert.equal(await cards(), 4);
      await room('gone'); await open(); assert.equal(await cards(), 4); await p.click('[data-st-card="base"]'); await p.waitForSelector('#btn-new-go'); assert.deepEqual(await picked(), CARDS.base); assert.equal((await saved()).gid, g.gid);
    });
    await t.test('no page errors', () => assert.deepEqual(errs, []));
  });
}
