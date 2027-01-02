/* Breaks the Expert's files in one place at a time and checks that tests/expert.test.js notices each one.
   Run: node tools/expert-faults.js      (broken copies go to a temp folder; nothing in the repo is changed) */
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const js = path.join(__dirname, '../js'), test = path.join(__dirname, '../tests/expert.test.js');
const S = 'expert-search.js', P = 'expert.js', N = 'expert-net.js', K = 'expert-worker.js', ENV = { [S]: 'SEARCH', [P]: 'PAGE', [N]: 'NET', [K]: 'WORKER' };
const FAULTS = [
  [S, 'a finished city pays 1 a tile', '2 * (G[q + 5] + G[q + 3]) : G[q + 5]); this.home(q);', '(G[q + 5] + G[q + 3]) : G[q + 5]); this.home(q);'],
  [S, 'meeples don\'t come home from a monastery', 'this.award(q, 9); this.home(q);', 'this.award(q, 9);'],
  [S, 'a farm pays 4 a city', '3 * this.farmCities(q, 1)', '4 * this.farmCities(q, 1)'],
  [S, 'a tile counts twice in a joined feature', 'G[A + 5] = n; return a;', 'G[A + 5] += G[B + 5]; return a;'],
  [S, 'open edges are not closed', 'G[g * Q + 2] -= 2;', 'G[g * Q + 2] -= 1;'],
  [S, 'the chance to finish a road is the city\'s', '(type === CITY ? POW_C : POW_R)', 'POW_C'],
  [S, 'the rival\'s points don\'t count', ': -k * ev / (n - 1);', ': 0;'],
  [S, 'finished features are not marked when the table is read', 'if (S.G[q + 1] <= ROAD && !S.G[q + 2]) S.G[q + 4] = 1;', ''],
  [S, 'it picks the worst move', 'L.sort((a, b) => b.s - a.s);', 'L.sort((a, b) => a.s - b.s);'],
  [S, 'it plays for somebody else', 'me = S.turn;', 'me = (S.turn + 1) % S.n;'],
  [S, 'the clock is not looked at', 'if (ms && played >= one && now() - t0 > ms)', 'if (false)'],
  [S, 'the clock is looked at only between rounds of games', 'played >= one && now() - t0 > ms', 'played >= one && !got.length && now() - t0 > ms'],
  [S, 'the seed is ignored', 'rand = rng(seed),', 'rand = Math.random,'],
  [S, 'half the thinking', 'GAMES = 6;', 'GAMES = 3;'],
  [P, 'the next tile is told', 'n: st.n, turn: st.turn,', 'n: st.n, next: st.bag[st.bag.length - 1], turn: st.turn,'],
  [P, 'the bag goes in as it lies', 'scores: st.scores.slice(), meeples: st.meeples.slice(), left,', 'scores: st.scores.slice(), meeples: st.meeples.slice(), left: st.bag.slice(),'],
  [P, 'a tile of the bag is not counted', 'for (const t of st.bag) left[t]++;', 'for (const t of st.bag.slice(1)) left[t]++;'],
  [P, 'an illegal tile spot is let through', '!E.canPlace(st, m.x, m.y, st.cur, m.r) || ', ''],
  [P, 'an illegal meeple is let through', '(m.fi !== -1 && !E.meepleSpots(st, m.x, m.y, m.r).includes(m.fi))', 'false'],
  [P, 'it says yes to a hand of tiles', ' && !(+o.hand > 1)', ''],
  [P, 'it says yes to farmers off', 'o.farmers !== false && ', ''],
  [P, 'after a failure it never tries again', 'w = null; loading = {}; ready = false; waiting.clear();', 'w = null; ready = false; waiting.clear();'],
  [P, 'a silent worker is waited for', 'end(new Error(\'expert: no answer\'))', 'undefined'],
  [P, 'time in another app counts', '!hidden() && ', ''],
  [P, 'the page is never asked if it is hidden', 'hidden = hidden || outOfSight;', 'hidden = () => false;'],
  [P, 'no second try', 'throw e; return once(st, seed);', 'throw e; throw e;'],
  [P, 'a stopped move is tried again', 'if (/stopped/.test(e.message)) throw e; ', ''],
  [N, 'the network picks the rival\'s best', 'if (many && sum / many < lo)', 'if (many && -sum / many < lo)'],
  [N, 'the network judges from the wrong side', 'net.value(C, B.turn)', 'net.value(C, 1 - B.turn)'],
  [N, 'every tile counts the same', 'sum += k * hi; many += k;', 'sum += hi; many++;'],
  [N, 'fewer answers of the rival', 'ANSWERS = 16;', 'ANSWERS = 4;'],
  [N, 'fewer moves looked at', 'TRY = 12,', 'TRY = 8,'],
  [N, 'the tiles that fit are remembered from before', 'this.memo.clear(); fits.fill(-1); }', 'this.memo.clear(); }'],
  [N, 'meeples in hand are not seen', 'x[5 + cap(g[3], 7)] = 1; ', ''],
  [N, 'the network\'s clock is not looked at', 'if (ms && now() - t0 > ms) break look;', ''],
  [N, 'an unfinished look counts', 'if (ms && now() - t0 > ms) break look;', 'if (ms && now() - t0 > ms) { if (many && sum / many < lo) pick = m; break look; }'],
  [N, 'a damaged file is used', ' || fingerprint(new Uint8Array(buffer)) !== CHECK[kind]', ''],
  [N, 'the end is not counted out', 'if (S.leftN === 0 && S.cur < 0) {', 'if (false) {'],
  [K, 'the look-ahead steps in when the network is missing', 'move: two ? ', 'move: two && nets[kind] ? '],
  [K, 'the network plays with more players', 'const two = q.table.n === 2,', 'const two = q.table.n <= 5,'],
  [S, 'the river may turn back on itself', '(b && b === this.rt) || ', ''],
  [S, 'land is expected while there is river', 'next(t) { return this.rv === 0 ?', 'next(t) { return true ?'],
  [S, 'the river\'s open end is forgotten', 'if (tb.river && tb.river.length) {', 'if (false) {'],
  [S, 'the river scores like a farm', 'if (G[q + 1] === RIVER) continue;\n      if (G[q + 1] === CITY)', 'if (G[q + 1] === CITY)'],
  [N, 'river tiles left are not seen', 'if (g[7]) {', 'if (false) {'],
  [K, 'one network for both games', "q.table.river ? 'river' : 'base'", "'base'"],
  [P, 'the base game\'s network for The River', "'look' : river ? 'river' : 'base';", "'look' : 'base';"],
  [P, 'Expert with The River and 3 players', ' && (!o.river || +players === 2)', ''],
  [K, 'lateness is not taken off', 'q.ms && q.ms - wait', 'q.ms'],
  [P, 'the network is fetched for everybody', 'const two = players === 2,', 'const two = players > 1,'],
  [P, 'the network is fetched after every Undo', 'file[kind] ? first(file[kind]) : bytes()', 'bytes()'],
  [P, 'a damaged file is kept', 'first(f).then(() => { file[kind] = f; })', '(file[kind] = f, first(f))'],
  [P, 'stop does nothing', 'if (waiting.size) end(', 'if (false) end('],
];
const only = process.argv[2], tmp = fs.mkdtempSync(path.join(js, '../tests/.faults-'));
let missed = 0;
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
for (const [file, what, from, to] of FAULTS) {
  if (only && !what.includes(only)) continue;
  const src = fs.readFileSync(path.join(js, file), 'utf8'); if (src.split(from).length !== 2) { console.log('FAIL not found exactly once: ' + what); missed++; continue; }
  const f = path.join(tmp, 'broken.js'); fs.writeFileSync(f, src.replace(from, () => to).replace(/require\('\.\//g, "require('../../js/"));
  const r = cp.spawnSync(process.execPath, [test], { env: { ...process.env, [ENV[file]]: f }, encoding: 'utf8', timeout: 90000 });
  const seen = r.status !== 0; if (!seen) missed++; console.log((seen ? 'ok   noticed: ' : 'FAIL missed: ') + what);
}
console.log(missed ? `FAILED ${missed}` : `PASS: ${FAULTS.length} faults, all noticed`); process.exitCode = missed ? 1 : 0;
