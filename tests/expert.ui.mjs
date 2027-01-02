/* The Expert level in a real page, iPhone size in Safari's engine and laptop size in Chrome. Serves itself:
     node tests/expert.ui.mjs [shots folder]        (ONLY=phone or ONLY=laptop; ROOT=<folder> tests another copy)
   1. Settings: the choice fits, rules it can't play are off while it sits, it is off while they are on, never online
   2. a game: it runs in a worker only, is told only what the table shows, and the page stays awake meanwhile
   3. the same move in the page's worker as in node
   4. undo, leaving the tab, new game and reload while it thinks
   5. when it can't run the page says so, nobody plays for it, "Try again" and "Other level" work, and it costs no loss
   6. a whole game counts against "Expert"; the Daily game stays against Hard; it plays without internet
   7. the 2-player network's file: fetched by nobody who doesn't play the Expert, kept for offline once it was; missing or
      damaged, the page says so
   8. The River, 2 players: its own file, the same move as in node, a whole game without internet; never with 3-5 */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright'), require = createRequire(import.meta.url);
const ROOT = process.env.ROOT || join(dirname(fileURLToPath(import.meta.url)), '..'), shots = process.argv[2];
const E = require('../js/engine.js'), AI = require('../js/ai.js'), R = require('../js/expert-search.js'), X = require('../js/expert.js'), N = require('../js/expert-net.js'), BIN = await readFile(join(ROOT, 'js/expert-net.bin')), RBIN = await readFile(join(ROOT, 'js/expert-river.bin')), opened = (b, kind) => N.open(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), kind), net = opened(BIN, 'base'), rnet = opened(RBIN, 'river');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
let down = false, noWorker = false, badNet = '', netAsked = 0, riverAsked = 0;
const server = createServer(async (q, r) => {
  if (down) return q.socket.destroy();
  let p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/game/, ''); if (p.endsWith('/')) p += 'index.html';
  if (noWorker && p.includes('expert-worker')) { r.writeHead(500); return r.end(); }
  if (p.includes('expert-river.bin')) riverAsked++;
  if (p.includes('expert-net.bin')) { netAsked++; if (badNet === 'gone') { r.writeHead(404); return r.end(); } if (badNet === 'damaged') { r.writeHead(200); const d = Buffer.from(BIN); d[5000] ^= 1; return r.end(d); } }
  try { const d = await readFile(join(ROOT, p)); r.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(d); } catch (e) { r.writeHead(404); r.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL_ = `http://localhost:${server.address().port}/game/`;
let bad = 0;
const ok = (n, good, info) => { if (!good) bad++; console.log((good ? 'ok   ' : 'FAIL ') + n + (info === undefined ? '' : '  ' + JSON.stringify(info))); };
setTimeout(() => { console.log('FAIL out of time'); process.exit(3); }, 900000).unref();

// counts workers and keeps every question; __slow holds answers back so that a think lasts as long as a test needs
const spy = () => {
  const Real = window.Worker; window.__asked = []; window.__made = 0; window.__killed = 0; window.__slow = 0;
  window.Worker = class extends Real {
    constructor(...a) { super(...a); if (/expert/.test(a[0])) window.__made++; }
    terminate() { window.__killed++; this.dead = true; return super.terminate(); }
    postMessage(m) { window.__asked.push({ m: JSON.parse(JSON.stringify(m)), moves: window.CarcApp && CarcApp.state.game && CarcApp.state.game.st.moves }); return super.postMessage(m); }
    set onmessage(f) { super.onmessage = (e) => { const s = e.data && e.data.move ? window.__slow : 0; if (s) setTimeout(() => { if (!this.dead) f(e); }, s); else f(e); }; }
  };
};
for (const [name, engine, width, height] of [['phone', 'webkit', 393, 659], ['laptop', 'chromium', 1280, 800]]) {
  if (process.env.ONLY && process.env.ONLY !== name) continue;
  down = noWorker = false; badNet = ''; netAsked = 0;
  const b = await pw[engine].launch(), errs = []; let c, p;
  const open = async () => {   // a new visitor
    c = await b.newContext({ viewport: { width, height }, hasTouch: name === 'phone' }); p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(30000);
    await c.addInitScript(spy); await c.addInitScript(() => { try { localStorage.setItem('coach-offer:carc-first', '1'); } catch (e) { /* blocked */ } });
    await p.goto(URL_); await until(() => window.CarcApp && CarcApp.state.game); await p.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await shut();
  };
  const t = (s) => `${name}: ${s}`, shot = async (n) => { if (shots) await p.screenshot({ path: join(shots, `expert-${n}-${name}.png`) }); };
  const st = () => p.evaluate(() => { const g = CarcApp.state.game; return { moves: g.st.moves, turn: g.st.turn, seats: g.seats, over: g.st.over, status: document.getElementById('status').textContent, asked: window.__asked.filter((q) => !q.m.load).length, made: window.__made, killed: window.__killed }; });
  const until = (f, a) => p.waitForFunction(f, a, { timeout: 60000, polling: 50 });
  const tab = (x) => p.click(`nav [data-tab="${x}"], [data-tab="${x}"]`);
  const mine = () => p.evaluate(() => { const s = CarcApp.state.game.st, a = CarcAI.choose(s, 'medium'); CarcApp.submit(a); });   // my move, made for me
  const myTurn = () => until(() => CarcApp.isHumanTurn() || CarcApp.state.game.st.over);
  const seen = (q) => p.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'start' }), q);
  const shut = () => p.evaluate(() => { if (window.COACH && COACH.closeOffer) COACH.closeOffer(); });
  const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#settings .seg, #settings .seat, #settings .set-row')].filter((x) => x.offsetParent).every((x) => { const r = x.getBoundingClientRect(), q = x.closest('.card').getBoundingClientRect(); return r.right <= q.right && r.left >= q.left; }) && [...document.querySelectorAll('#settings .seg button')].every((x) => x.scrollWidth <= x.clientWidth + 1 && x.getBoundingClientRect().height < 48));
  await open();
  ok(t('no Expert worker before it is needed'), (await st()).made === 0);

  // 1. Settings
  await tab('settings'); await p.click('[data-seg="seat1"] [data-v="expert"]');
  const view = () => p.evaluate(() => ({ seat: CarcApp.state.set.seats[1], off: [...document.querySelectorAll('#settings .card:nth-of-type(3) button[data-sw], #settings .card:nth-of-type(3) .seg button')].filter((x) => x.disabled).length, all: [...document.querySelectorAll('#settings .card:nth-of-type(3) button[data-sw], #settings .card:nth-of-type(3) .seg button')].length, ex: document.querySelector('[data-seg="seat1"] [data-v="expert"]').disabled, notes: (document.getElementById('settings').textContent.match(/Expert plays the base rules, with 2 players also the River\./g) || []).length, room: document.getElementById('net-create').disabled, says: /Expert doesn't play online/.test(document.getElementById('settings').textContent) }));
  const on = await view(); ok(t('Expert seated: every rule but the River is off, with one line why; no online room'), on.seat === 'expert' && on.all >= 10 && on.off === on.all - 1 && !(await p.evaluate(() => document.querySelector('[data-sw="river"]').disabled)) && !on.ex && on.notes === 1 && on.room && on.says, on);
  ok(t('the seat row fits'), await fits()); await seen('#settings .set-sec'); await shot('settings'); await seen('#settings .card:nth-of-type(3)'); await shot('rules'); await seen('#settings .set-sec');
  if (name === 'phone') { await p.setViewportSize({ width: 320, height: 568 }); await p.waitForTimeout(200); ok('320 wide: the seat row fits', await fits()); await shot('settings-320'); await p.setViewportSize({ width, height }); await p.waitForTimeout(200); }
  await p.click('[data-sw="river"]');
  const both = await p.evaluate(() => ({ river: CarcApp.state.set.river, seat: CarcApp.state.set.seats[1], more: [3, 4, 5].map((n) => document.querySelector(`[data-seg="nseats"] [data-v="${n}"]`).disabled), sw: document.querySelector('[data-sw="river"]').disabled }));
  ok(t('Expert with the River: 3, 4 and 5 players are off, the River can be switched off again'), both.river && both.seat === 'expert' && both.more.every(Boolean) && !both.sw, both); await shot('river-on');
  await p.click('[data-sw="river"]'); await p.click('[data-seg="nseats"] [data-v="3"]'); ok(t('3 players with the Expert: the River is off'), await p.evaluate(() => document.querySelector('[data-sw="river"]').disabled)); await p.click('[data-seg="nseats"] [data-v="2"]');
  await p.click('[data-seg="seat1"] [data-v="hard"]'); await p.click('[data-sw="ic"]');
  const riv = await view(); ok(t('Inns & Cathedrals on: Expert can\'t be chosen, with one line why; the rules are free'), riv.ex && riv.notes === 1 && riv.off === 0 && !riv.room, riv); await seen('#settings .set-sec'); await shot('inns');
  await p.click('[data-sw="ic"]'); await p.click('[data-seg="seat1"] [data-v="expert"]');

  // 2. a game
  await p.click('#btn-new'); if (!(await p.evaluate(() => CarcApp.state.game.seats.includes('expert')))) await p.click('#btn-new').catch(() => {});
  await until(() => CarcApp.state.game.seats[1] === 'expert' && CarcApp.state.tab === 'play');
  await p.evaluate(() => { let last = performance.now(); window.__gap = 0; setInterval(() => { const n = performance.now(); window.__gap = Math.max(window.__gap, n - last); last = n; }, 10); });
  let thinking = false;
  for (let i = 0; i < 4; i++) { await myTurn(); await mine(); if (!thinking) { const s = await st(); thinking = s.status === 'Expert is placing…'; await p.waitForTimeout(250); await shot('thinking'); } }
  await myTurn(); await p.waitForTimeout(900); await shot('game');
  const g = await st(), asked = await p.evaluate(() => window.__asked.filter((q) => !q.m.load).map((q) => ({ keys: Object.keys(q.m).sort().join(), table: Object.keys(q.m.table).sort().join(), moves: q.moves, tiles: q.m.table.tiles.length, cur: q.m.table.cur })));
  ok(t('Expert answers every turn, one question a move, and the page says it is placing'), g.asked >= 4 && asked.every((q) => q.tiles === q.moves + 1) && new Set(asked.map((q) => q.moves)).size === asked.length && thinking, { asked: g.asked, made: g.made });
  ok(t('told only the table: counts of tiles, no order'), asked.every((q) => q.keys === 'id,ms,seed,sent,table' && q.table === 'cur,left,meeples,n,river,scores,tiles,turn'));
  ok(t('its thinking code is not in the page at all'), await p.evaluate(() => typeof window.CarcExpertSearch === 'undefined') && g.made === 1);
  console.log('     longest pause of the page while it played', Math.round(await p.evaluate(() => window.__gap)), 'ms');

  // 3. page = node
  const rows = []; for (let i = 0; i < 18; i++) { const river = i > 11, n = river ? 2 : 2 + (i % X.SIZES.length), q = E.newGame({ players: n, seed: 9300 + i, river }), r = E.rng(i); for (let k = 0; k < (river ? 4 + 15 * (i - 12) : 6 + 5 * i); k++) E.applyMut(q, AI.choose(q, 'hard', r)); const tb = X.table(q); rows.push({ tb, seed: 50 + i, want: n === 2 ? N.think(river ? rnet : net, tb, 0) : R.think(tb, 50 + i, 0) }); }
  const diff = await p.evaluate(async (rows) => { const w = new Worker('js/expert-worker.js?v=4'); let n = 0; for (const kind of ['net', 'river']) { const file = await (await fetch(`js/expert-${kind}.bin`)).arrayBuffer(); await new Promise((f, bad) => { w.onmessage = (e) => (e.data.error ? bad(new Error(e.data.error)) : f()); w.postMessage({ id: -1, load: true, net: file, table: rows.find((q) => q.tb.n === 2 && !!q.tb.river === (kind === 'river')).tb }); }); } for (let i = 0; i < rows.length; i++) { const a = await new Promise((f) => { w.onmessage = (e) => f(e.data); w.postMessage({ id: i, table: rows[i].tb, seed: rows[i].seed, ms: 0 }); }); if (JSON.stringify(a.move) !== JSON.stringify(rows[i].want)) n++; } w.terminate(); return n; }, rows);
  ok(t(`same move as node on ${rows.length} positions, 2-5 players and the River`), diff === 0, { diff });

  // in another app for longer than an answer may take (the page's own idea of "hidden")
  const away = await p.evaluate(async () => {
    let hid = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => hid });
    const wait = (ms) => new Promise((f) => setTimeout(f, ms)), x = CarcExpert.create(() => ({ terminate() {}, postMessage() {} }), 200); let out = '';
    x.choose(CarcApp.state.game.st).catch((e) => { out = e.message; }); await wait(1500); const then = out; hid = false; await wait(3000); delete document.hidden; return { then, now: out };
  });
  ok(t('out of sight, the time for an answer stands still; back in sight it runs'), away.then === '' && /no answer/.test(away.now), away);

  // 4. changes while it thinks (answers held back 2.5 s)
  const hold = async () => { await myTurn(); await p.evaluate(() => { window.__slow = 2500; }); await mine(); await p.waitForTimeout(400); return st(); };
  let a = await hold(); await p.click('#btn-undo'); await p.waitForTimeout(3200); let z = await st();
  ok(t('undo while it thinks: back to my turn, the thought is dropped, no late move'), a.status === 'Expert is placing…' && z.moves === a.moves - 1 && z.turn === 0 && z.killed > a.killed && await p.evaluate(() => CarcApp.isHumanTurn()), { a: a.moves, z: z.moves });
  a = await hold(); await tab('settings'); await until((m) => CarcApp.state.game.st.moves > m, a.moves); const there = await p.evaluate(() => CarcApp.state.tab); await tab('play'); z = await st(); ok(t('another tab while it thinks: its move is there on the way back'), there === 'settings' && z.moves === a.moves + 1, { a: a.moves, z: z.moves });
  a = await hold(); await p.evaluate(() => CarcApp.newGame()); const fresh = await p.evaluate(() => CarcApp.state.game.gid); await p.waitForTimeout(600); const q0 = await p.evaluate(() => CarcApp.state.game.st.moves); await p.waitForTimeout(3200); z = await st();
  ok(t('new game while it thinks: the old thought never lands in it'), await p.evaluate((f) => CarcApp.state.game.gid === f, fresh) && q0 === 0 && z.moves <= 1 && z.killed > a.killed, { q0, z: z.moves });
  await p.evaluate(() => { window.__slow = 0; }); a = await hold(); await p.reload(); await until(() => window.CarcApp && CarcApp.state.game); await shut(); await until((m) => CarcApp.state.game.st.moves > m, a.moves); ok(t('reload while it thinks: it thinks again and plays'), true);

  // 5. it can't run (the kept offline copy is taken away too)
  const forget = () => p.evaluate(async () => { for (const k of await caches.keys()) { const x = await caches.open(k); for (const r of await x.keys()) if (/expert-worker|expert-net.bin/.test(r.url)) await x.delete(r); } });
  const breakIt = async () => { await p.waitForTimeout(600); noWorker = true; await forget(); await p.reload(); await until(() => window.CarcApp && CarcApp.state.game); await shut(); await p.waitForTimeout(600); await forget(); };
  await myTurn(); await breakIt(); await myTurn(); await mine(); await p.waitForSelector('#ex-again'); a = await st(); await p.waitForTimeout(1500); z = await st(); await shot('failed');
  ok(t('it can\'t run: the page says so and nobody plays for it'), z.status === 'Expert could not load' && z.moves === a.moves && z.turn === 1, z);
  noWorker = false; await p.click('#ex-again'); await until((m) => CarcApp.state.game.st.moves > m, z.moves); ok(t('"Try again" goes on with the same game'), true);
  for (const how of ['gone', 'damaged']) {
    await myTurn(); badNet = how; await p.reload(); await until(() => window.CarcApp && CarcApp.state.game); await shut(); await forget(); await myTurn(); await mine(); await p.waitForSelector('#ex-again'); a = await st(); await p.waitForTimeout(1500); z = await st();
    ok(t(`the network's file is ${how}: the page says so, nobody plays, and it is never asked for a move`), z.status === 'Expert could not load' && z.moves === a.moves && z.turn === 1 && z.asked === 0, z);
    badNet = ''; await p.click('#ex-again'); await until((m) => CarcApp.state.game.st.moves > m, z.moves);
  }
  await p.evaluate(() => { Profile.setChallenge(true); CarcApp.newGame(); }); await myTurn(); await mine(); await myTurn();
  const before = await p.evaluate(() => ({ chal: Profile.isChallenge('g'), losses: Profile.stats().losses }));
  await breakIt(); await myTurn(); await mine(); await p.waitForSelector('#ex-other'); await p.click('#ex-other');
  const atSet = await p.evaluate(() => CarcApp.state.tab); await p.click('[data-seg="seat1"] [data-v="hard"]'); await p.click('#btn-new'); if (await p.evaluate(() => CarcApp.state.game.seats[1] === 'expert')) await p.click('#btn-new'); await p.waitForTimeout(500);
  const after = await p.evaluate(() => ({ seat: CarcApp.state.game.seats[1], losses: Profile.stats().losses, dlg: !!document.querySelector('.pf-dlg') }));
  ok(t('"Other level" goes to Settings, and a challenge game it broke is no loss'), before.chal && atSet === 'settings' && after.seat === 'hard' && !after.dlg && after.losses === before.losses, { before, after });
  noWorker = false; await p.evaluate(() => Profile.setChallenge(false));

  // 6. the Daily, a whole game, no internet
  await p.evaluate(() => CarcApp.newGame('daily')); ok(t('the Daily game is against Hard'), (await st()).seats.join() === 'you,hard');
  await p.evaluate(() => { CarcApp.state.set.seats = ['you', 'expert', 'expert']; CarcApp.newGame(); }); await myTurn(); await p.waitForTimeout(700); await shot('three'); ok(t('two Experts at the table have different names'), new Set(await p.$$eval('#players .pchip', (x) => x.map((q) => q.textContent.replace(/\d+/g, '')))).size >= 2);
  // new visitors: one who has never met the Expert, then no internet; one who met it once
  const back = async () => { await p.reload(); await until(() => window.CarcApp && CarcApp.state.game); await shut(); }, seat = (s) => p.evaluate((s) => { CarcApp.state.set.seats = s; CarcApp.newGame(); }, s);
  await c.close(); netAsked = 0; await open(); await p.waitForTimeout(2500); ok(t('the network\'s file is not fetched for somebody who never plays the Expert'), netAsked === 0, { netAsked });
  down = true; await back(); await seat(['you', 'expert', 'expert']); await myTurn(); await mine(); await until(() => CarcApp.state.game.st.moves >= 3); ok(t('no internet, never met: with 3 players it plays'), true);
  await seat(['you', 'expert']); await p.waitForTimeout(300); if (await p.evaluate(() => CarcApp.isHumanTurn())) await mine(); await p.waitForSelector('#ex-again'); ok(t('no internet, never met: with 2 players the page says it could not load'), (await st()).status === 'Expert could not load');
  down = false; await c.close(); await open(); await seat(['you', 'expert']); await myTurn(); await mine(); await myTurn(); await p.waitForTimeout(1500); const once = netAsked; down = true; await back(); await seat(['you', 'expert']);
  console.log('     network file asked for', once, 'times');
  for (let i = 0; i < 90; i++) { await myTurn(); if ((await st()).over) break; await mine(); }
  z = await st(); ok(t('a whole game without internet'), z.over && z.moves >= 69 && z.made <= 2, { moves: z.moves, asked: z.asked });
  await p.waitForSelector('#sheet:visible'); await p.waitForTimeout(1200); await shot('result');
  const rec = await p.evaluate(() => { const g = CarcApp.state.game, top = Math.max(...g.st.scores), l = Profile.log().find((x) => x.sc === g.st.scores[0] && x.os && x.os[0] === g.st.scores[1]) || {}; return { rec: g.recorded, level: l.l, r: l.r, me: g.st.scores[0], it: g.st.scores[1], top }; });
  ok(t('it is kept as a game against Expert'), rec.rec && rec.level === 'expert' && rec.r === (rec.me > rec.it ? 'w' : rec.me < rec.it ? 'l' : 'd'), rec);
  // 8. The River
  down = false; await c.close(); riverAsked = 0; await open(); await seat(['you', 'expert']); await myTurn(); await mine(); await myTurn(); ok(t('the River\'s file is not fetched for a game without the River'), riverAsked === 0, { riverAsked });
  await p.evaluate(() => { CarcApp.state.set.river = true; CarcApp.newGame(); }); await myTurn(); await mine(); await myTurn(); await p.waitForTimeout(1500); const r1 = riverAsked; down = true; await back(); await p.evaluate(() => CarcApp.newGame());
  for (let i = 0; i < 90; i++) { await myTurn(); if ((await st()).over) break; if (i === 4) { await p.waitForTimeout(900); await shot('river-game'); } await mine(); }
  z = await st(); const ro = await p.evaluate(() => ({ river: CarcApp.state.game.st.opts.river, told: window.__asked.filter((q) => !q.m.load).every((q) => Array.isArray(q.m.table.river)) })); ok(t('a whole game with the River without internet'), z.over && z.moves >= 80 && ro.river && ro.told && r1 >= 1, { moves: z.moves, asked: z.asked, fetched: r1, ...ro });
  down = false; ok(t('no page errors'), !errs.length, errs);
  await b.close();
}
server.closeAllConnections(); server.close();
console.log(bad ? `FAILED ${bad}` : 'PASS'); process.exitCode = bad ? 1 : 0;
