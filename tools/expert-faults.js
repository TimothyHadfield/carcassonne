/* Breaks the Expert's files in one place at a time and checks that tests/expert.test.js notices each one.
   Run: node tools/expert-faults.js      (broken copies go to a temp folder; nothing in the repo is changed) */
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const js = path.join(__dirname, '../js'), test = path.join(__dirname, '../tests/expert.test.js');
const S = 'expert-search.js', P = 'expert.js';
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
  [P, 'it says yes to the River', '&& !o.river', ''],
  [P, 'it says yes to a hand of tiles', ' && !(+o.hand > 1)', ''],
  [P, 'it says yes to farmers off', 'o.farmers !== false && ', ''],
  [P, 'after a failure it never tries again', 'w = null; loading = null; ready = false; waiting.clear();', 'w = null; ready = false; waiting.clear();'],
  [P, 'a silent worker is waited for', 'end(new Error(\'expert: no answer\'))', 'undefined'],
  [P, 'time in another app counts', '!hidden() && ', ''],
  [P, 'the page is never asked if it is hidden', 'hidden = hidden || outOfSight;', 'hidden = () => false;'],
  [P, 'no second try', 'throw e; return once(st, seed);', 'throw e; throw e;'],
  [P, 'a stopped move is tried again', 'if (/stopped/.test(e.message)) throw e; ', ''],
  [P, 'stop does nothing', 'if (waiting.size) end(', 'if (false) end('],
];
const only = process.argv[2], tmp = fs.mkdtempSync(path.join(js, '../tests/.faults-'));
let missed = 0;
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
for (const [file, what, from, to] of FAULTS) {
  if (only && !what.includes(only)) continue;
  const src = fs.readFileSync(path.join(js, file), 'utf8'); if (src.split(from).length !== 2) { console.log('FAIL not found exactly once: ' + what); missed++; continue; }
  const f = path.join(tmp, 'broken.js'); fs.writeFileSync(f, src.replace(from, () => to).replace(/require\('\.\//g, "require('../../js/"));
  const r = cp.spawnSync(process.execPath, [test], { env: { ...process.env, [file === S ? 'SEARCH' : 'PAGE']: f }, encoding: 'utf8', timeout: 90000 });
  const seen = r.status !== 0; if (!seen) missed++; console.log((seen ? 'ok   noticed: ' : 'FAIL missed: ') + what);
}
console.log(missed ? `FAILED ${missed}` : `PASS: ${FAULTS.length} faults, all noticed`); process.exitCode = missed ? 1 : 0;
