// What each GitHub step runs, with all sizes and seeds in one place (docs/trained-computer-plan.md).
//   node tools/net/job.js plan            prints the jobs of the step in .github/net-run.json (for the workflow)
//   node tools/net/job.js run <part>      runs one job: 4 processes, results in out/
//   node tools/net/job.js merge <dir>     joins the results of all jobs and prints the table
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const cfg = () => JSON.parse(fs.readFileSync(process.env.RUN_FILE || path.join(__dirname, '../../.github/net-run.json'), 'utf8'));
if (/^river/.test(cfg().step)) process.env.RULES = 'river';   // before the rules are loaded; the processes started from here get it too
const X = require('./fast.js'), S = require('./search.js'), A = require('./arena.js'), N = require('./net.js');
const PROCS = +process.env.PROCS || 4;

// Each match: [name, player, opponent, number of seeds (two games each), late bag?].
const STEPS = {
  // plain look-ahead against Hard (read 2027-01-02, run 53280777761)
  screen: { parts: 3, seed: 100000, minutes: 52, matches: () => [['look2-12', S.look2(12), X.hard, 500], ['look2-40', S.look2(40), X.hard, 500], ['roll-8x16', S.roll(8, 16), X.hard, 400], ['roll-8x48', S.roll(8, 48), X.hard, 200]] },
  // (read 2027-01-02, run 53282308268) is the big one real, does it hold against another opponent, and how far does more or smarter search go
  screentwo: { parts: 3, seed: 200000, minutes: 40, matches: () => [
    ['roll-8x48 vs Hard, no bag order', S.roll(8, 48), X.hard, 100, true], ['roll-8x48 vs look2-12', S.roll(8, 48), S.look2(12), 150, true],
    ['halving-16x6 vs roll-8x48', S.halving(16, 6), S.roll(8, 48), 200, true], ['roll-8x192 vs roll-8x48', S.roll(8, 192), S.roll(8, 48), 100, true]] },
  // the rehearsal showed that stopping the look-ahead after a few moves helps even with a net that knows next to nothing:
  // how good is that with NO net? (read 2027-01-02, run 53288799326: as good as halving-16x6, so the final plays both)
  screenthree: { parts: 2, seed: 250000, minutes: 14, matches: () => [['cutH-16x28x8 vs halving-16x6', N.cut(new N.HardJudge(), 16, 28, 8), S.halving(16, 6), 120, true], ['cutH-16x72x2 vs halving-16x6', N.cut(new N.HardJudge(), 16, 72, 2), S.halving(16, 6), 120, true]] },
  // the pilot: {"step": "dev", "trainRun": "<run id>"} picks one of NETS (not counted); {"step": "final", "trainRun": "<id>", "player": "<name>"} counts
  dev: { parts: 6, seed: 400000, minutes: 60, matches: () => Object.keys(NETS).map((k) => [k + ' vs ' + CHAMP[0], NETS[k](theNet()), CHAMP[1], 150, true]) },
  final: { parts: 6, seed: 500000, minutes: 60, matches: () => { const f = form(); return [['COUNTED: ' + cfg().player + ' vs ' + CHAMP[0], f(theNet()), CHAMP[1], 300, true], [cfg().player + ' vs the same without training (for information)', f(theNet()), N.cut(new N.HardJudge(), 16, 28, 8), 100, true], [cfg().player + ' vs Hard (for information)', f(theNet()), X.hard, 100, true]]; } },
  // not counted: (1) the final's 200 games against Hard once more (same seeds, same moves) for the average points, (2) is the
  // net of 2-player games any good with 3-5 players? One net1 (the only form that takes more players) among Hards, and among
  // look-aheads as they play on the site
  probe: { parts: 2, seed: 500000, minutes: 25, matches: () => [['points: net2-12x16 vs Hard, the final again', N.net2(theNet(), 12, 16), X.hard, 100, true],
    ...[3, 4, 5].flatMap((n) => [[`${n} players: net1 among Hards`, N.net1(theNet()), X.hard, 150, true, n], [`${n} players: net1 among halving-16x6`, N.net1(theNet()), CHAMP[1], 60, true, n]])] },
  // The River: {"step": "river", "trainRun": "<run of net-river>"}; bars in docs/river-plan.md
  river: { parts: 6, seed: 520000, minutes: 70, last: 6, matches: () => [['COUNTED: net2-12x16 (River) vs ' + CHAMP[0], N.net2(theNet(6), 12, 16), CHAMP[1], 300, true], ['COUNTED: net2-12x16 (River) vs Hard', N.net2(theNet(6), 12, 16), X.hard, 100, true], ['COUNTED: net2-12x16 (River) vs the base game\'s net', N.net2(theNet(6), 12, 16), N.net2(N.load(path.join(__dirname, 'base-net.json')), 12, 16), 150, true]] },
  // is it still growing? round 10 against round 3, both in the chosen form
  growth: { parts: 6, seed: 600000, minutes: 60, matches: () => [[cfg().player + ': round 10 vs round 3', form()(theNet()), form()(theNet(3)), 150, true]] },
};
const theNet = (round) => N.load(`in/net-${round || 10}/net.json`);   // always the last round's net; 3 only for `growth`
const form = () => { const k = cfg().player; if (!NETS[k]) throw new Error('unknown player ' + k); return NETS[k]; };
// the computer to beat: the best plain look-ahead
const CHAMP = ['halving-16x6', S.halving(16, 6)];
const NETS = { net1: (n) => N.net1(n), 'net2-12x16': (n) => N.net2(n, 12, 16), 'cut-8x40x2': (n) => N.cut(n, 8, 40, 2), 'cut-8x28x8': (n) => N.cut(n, 8, 28, 8) };

// one process: its share of the seeds; stops at the time limit, whatever the scores are
function child(step, slot, slots) {
  const o = STEPS[step], M = o.matches().map((m) => (cfg().small ? [...m.slice(0, 3), Math.min(m[3], slots), ...m.slice(4)] : m)), rows = {}, time = {}, other = {}, t0 = Date.now(), most = Math.max(...M.map((m) => m[3]));
  for (const [k] of M) { rows[k] = []; time[k] = { ms: 0, n: 0, max: 0 }; other[k] = { ms: 0, n: 0, max: 0 }; }
  for (let i = slot; i < most; i += slots) for (const [k, a, b, n, late, seats] of M) {
    if (i >= n || Date.now() - t0 > o.minutes * 60000) continue;
    const seed = (cfg().small ? 50000000 : 0) + o.seed + i; rows[k].push([i, ...(seats ? A.crowd(a, b, seats, seed, time[k], late, other[k]) : A.pair(a, b, seed, time[k], late, other[k]))]);
  }
  fs.mkdirSync('out', { recursive: true }); fs.writeFileSync(`out/${step}-${slot}.json`, JSON.stringify({ step, rows, time, other, wanted: M.map((m) => [m[0], m[3]]), minutes: (Date.now() - t0) / 60000 }));
}
function merge(dir) {
  const rows = {}, time = {}, other = {}; let want = {}, hours = 0;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const f = path.join(d, e.name); if (e.isDirectory()) return walk(f); if (!/^[a-z]+-\d+\.json$/.test(e.name)) return;
    const j = JSON.parse(fs.readFileSync(f, 'utf8')); want = Object.fromEntries(j.wanted); hours += j.minutes / 60;
    for (const k in j.rows) { (rows[k] = rows[k] || []).push(...j.rows[k]); for (const [all, one] of [[time, j.time[k]], [other, (j.other || {})[k]]]) { const t = all[k] = all[k] || { ms: 0, n: 0, max: 0 }; if (one) { t.ms += one.ms; t.n += one.n; t.max = Math.max(t.max, one.max); } } }
  });
  walk(dir); console.log('| match | games (wanted) | wins % | 95% | margin | ms a move (slowest) | the other\'s ms | average points |\n|---|---|---|---|---|---|---|---|');
  for (const k in rows) { const s = A.summary(rows[k].map((r) => r.slice(1))), av = (q) => (rows[k].reduce((a, r) => a + r[q], 0) / rows[k].length).toFixed(1); console.log(`| ${k} | ${s.games} (${2 * want[k]}) | ${s.winPct} | ${s.lo} to ${s.hi} | ${s.margin} ± ${s.marginCi} | ${(time[k].ms / time[k].n).toFixed(1)} (${time[k].max.toFixed(0)}) | ${(other[k].ms / Math.max(1, other[k].n)).toFixed(1)} | ${av(3)} – ${av(4)} |`); }
  console.log(`\nprocess-hours used: ${hours.toFixed(2)}`);
}
if (require.main === module) {
  const [, , what, a, b, c] = process.argv;
  if (what === 'plan') { const s = cfg().step; if (!STEPS[s]) throw new Error('unknown step ' + s); console.log('parts=' + JSON.stringify(Array.from({ length: STEPS[s].parts }, (_, i) => i))); console.log('step=' + s); console.log('from=' + (cfg().trainRun || '')); console.log('nets=' + (STEPS[s].last || '3 10')); }
  else if (what === 'run') {
    const s = cfg().step, n = STEPS[s].parts * PROCS;
    for (let j = 0; j < PROCS; j++) fork(__filename, ['child', s, +a * PROCS + j, n]).on('exit', (x) => { if (x) { process.exitCode = 1; console.log('a process failed'); } });
  } else if (what === 'child') child(a, +b, +c); else if (what === 'merge') merge(a);
}
module.exports = { STEPS, merge };
