/* How long the Expert takes in Safari's engine and in Chrome, asked as the page asks it, clock included.
     node tests/expert-time.mjs [chromium|webkit]
   Chrome's own slow-down does not reach workers, so GitHub runs this twice: as it is, and with the whole browser held to
   a quarter of one processor (expert-check.yml). "loop" is a fixed piece of work in a worker: it shows how slow it was. */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright'), require = createRequire(import.meta.url), ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
// The real worker with a stopwatch around it: how long it thought, and the longest time between two looks at its clock.
const TIMED = `importScripts('expert-worker.js?timed');
const real = performance.now.bind(performance); let last = 0, gap = 0, gapAt = 0, t0 = 0;
performance.now = () => { const t = real(); if (last && t - last > gap) { gap = t - last; gapAt = last - t0; } last = t; return t; };
for (const E of [CarcExpertSearch, CarcExpertNet]) { const think = E.think; E.think = (...a) => { const began = Date.now(); t0 = real(); last = gap = gapAt = 0; const m = think(...a); m.clock = { began, ended: Date.now(), took: real() - t0, gap, gapAt }; return m; }; }`;
const server = createServer(async (q, r) => { let p = q.url.split('?')[0]; if (p === '/js/timed-worker.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(TIMED); return; } if (p === '/') p = '/index.html'; try { const d = await readFile(join(ROOT, p)); r.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(d); } catch (e) { r.writeHead(404); r.end(); } });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
// every second move of two games with 2 players (the second with The River) and one each with 3 and 5
const rows = []; for (const [n, seed, river] of [[2, 1], [2, 2, 1], [3, 3], [5, 4]]) { const st = E.newGame({ players: n, seed, river: !!river }), rand = E.rng(seed); while (!st.over) { if (st.moves % 2 === 0) rows.push(E.view(st)); E.applyMut(st, AI.choose(st, 'hard', rand)); } }
for (const engine of process.argv[2] ? [process.argv[2]] : ['webkit', 'chromium']) {
  const b = await pw[engine].launch({ timeout: 120000 }), c = await b.newContext({ viewport: { width: 393, height: 659 }, serviceWorkers: 'block' }), p = await c.newPage();
  p.setDefaultTimeout(600000); await p.goto(`http://localhost:${server.address().port}/`, { timeout: 120000 }); await p.waitForFunction(() => window.CarcExpert && window.CarcApp); await p.waitForTimeout(3000);
  const t = await p.evaluate(async (rows) => {
    const loop = await new Promise((ok) => { const w = new Worker(URL.createObjectURL(new Blob(['const t=performance.now();let x=1;for(let i=0;i<3e8;i++)x=(Math.imul(x,31)+i)|0;postMessage([performance.now()-t,x])']))); w.onmessage = (e) => ok(Math.round(e.data[0])); });
    const games = [], clocks = [], x = CarcExpert.create(() => { const w = new Worker('js/timed-worker.js'), box = { terminate: () => w.terminate(), postMessage: (m) => w.postMessage(m), set onmessage(f) { w.onmessage = (e) => { if (e.data.move) { games.push(e.data.move.played); clocks.push(e.data.move.clock); } f(e); }; }, set onerror(f) { w.onerror = f; } }; return box; });
    const t0 = performance.now(); await x.load(2); await x.load(2, true); const load = Math.round(performance.now() - t0), ms = [], sent = [];
    for (const st of rows) { const t = performance.now(); sent.push(Date.now()); await x.choose(st, 7); ms.push(performance.now() - t); }
    const s = ms.slice().sort((a, b) => a - b), two = games.filter((g, i) => rows[i].n === 2), more = games.filter((g, i) => rows[i].n !== 2), avg = (a) => Math.round(10 * a.reduce((x, y) => x + y, 0) / a.length) / 10;
    const R = Math.round, slow = ms.map((t, i) => [t, i]).sort((a, b) => b[0] - a[0]).slice(0, 5).map(([t, i]) => { const c = clocks[i]; return `${R(t)} ms: question ${i}, ${rows[i].n} players, move ${rows[i].moves}, ${games[i]} ${rows[i].n === 2 ? 'moves looked at' : 'games'}; ${c.began - sent[i]} until it began, thought ${R(c.took)}, longest without a look at the clock ${R(c.gap)} (from ${R(c.gapAt)})`; });
    const over = Math.round(Math.max(...ms.map((t, i) => t - clocks[i].took))), gap = Math.round(Math.max(...clocks.map((c) => c.gap)));
    return { slow, gap, outside: over, loop, load, moves: ms.length, first: Math.round(ms[0]), middle: Math.round(s[s.length >> 1]), worst: Math.round(s[s.length - 1]), two: avg(two) + ' of 12 moves looked at (fewest ' + Math.min(...two) + ')', more: avg(more) + ' games a move (fewest ' + Math.min(...more) + ')', fullThinks: two.filter((g) => g === 12).length + more.filter((g) => g >= 336).length };
  }, rows);
  const good = t.worst < 2000; console.log((good ? 'ok   ' : 'FAIL ') + engine + ': ms, longest move under 2 s  ' + JSON.stringify({ ...t, slow: undefined }) + '\n       ' + t.slow.join('\n       ')); if (!good) process.exitCode = 1;
  await b.close();
}
server.closeAllConnections(); server.close();
