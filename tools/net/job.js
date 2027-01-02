// What each GitHub step runs, with all sizes and seeds in one place (docs/trained-computer-plan.md).
//   node tools/net/job.js plan            prints the jobs of the step in .github/net-run.json (for the workflow)
//   node tools/net/job.js run <part>      runs one job: 4 processes, results in out/
//   node tools/net/job.js merge <dir>     joins the results of all jobs and prints the table
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const X = require('./fast.js'), S = require('./search.js'), A = require('./arena.js');
const PROCS = +process.env.PROCS || 4;

// Each match: [name, player, opponent, number of seeds (two games each), late bag?].
const STEPS = {
  // plain look-ahead against Hard (read 2027-01-02, run 53280777761)
  screen: { parts: 3, seed: 100000, minutes: 52, matches: () => [['look2-12', S.look2(12), X.hard, 500], ['look2-40', S.look2(40), X.hard, 500], ['roll-8x16', S.roll(8, 16), X.hard, 400], ['roll-8x48', S.roll(8, 48), X.hard, 200]] },
  // is the big one real, does it hold against another opponent, and how far does more or smarter search go
  screentwo: { parts: 3, seed: 200000, minutes: 40, matches: () => [
    ['roll-8x48 vs Hard, no bag order', S.roll(8, 48), X.hard, 100, true], ['roll-8x48 vs look2-12', S.roll(8, 48), S.look2(12), 150, true],
    ['halving-16x6 vs roll-8x48', S.halving(16, 6), S.roll(8, 48), 200, true], ['roll-8x192 vs roll-8x48', S.roll(8, 192), S.roll(8, 48), 100, true]] },
};
const cfg = () => JSON.parse(fs.readFileSync(process.env.RUN_FILE || path.join(__dirname, '../../.github/net-run.json'), 'utf8'));

// one process: its share of the seeds; stops at the time limit, whatever the scores are
function child(step, slot, slots) {
  const o = STEPS[step], M = o.matches(), rows = {}, time = {}, t0 = Date.now(), most = Math.max(...M.map((m) => m[3]));
  for (const [k] of M) { rows[k] = []; time[k] = { ms: 0, n: 0, max: 0 }; }
  for (let i = slot; i < most; i += slots) for (const [k, a, b, n, late] of M) {
    if (i >= n || Date.now() - t0 > o.minutes * 60000) continue;
    rows[k].push([i, ...A.pair(a, b, o.seed + i, time[k], late)]);
  }
  fs.mkdirSync('out', { recursive: true }); fs.writeFileSync(`out/${step}-${slot}.json`, JSON.stringify({ step, rows, time, wanted: M.map((m) => [m[0], m[3]]), minutes: (Date.now() - t0) / 60000 }));
}
function merge(dir) {
  const rows = {}, time = {}; let want = {}, hours = 0;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const f = path.join(d, e.name); if (e.isDirectory()) return walk(f); if (!/^[a-z]+-\d+\.json$/.test(e.name)) return;
    const j = JSON.parse(fs.readFileSync(f, 'utf8')); want = Object.fromEntries(j.wanted); hours += j.minutes / 60;
    for (const k in j.rows) { (rows[k] = rows[k] || []).push(...j.rows[k]); const t = time[k] = time[k] || { ms: 0, n: 0, max: 0 }; t.ms += j.time[k].ms; t.n += j.time[k].n; t.max = Math.max(t.max, j.time[k].max); }
  });
  walk(dir); console.log('| match | games (wanted) | wins % | 95% | margin | ms a move (max) |\n|---|---|---|---|---|---|');
  for (const k in rows) { const s = A.summary(rows[k].map((r) => r.slice(1))); console.log(`| ${k} | ${s.games} (${2 * want[k]}) | ${s.winPct} | ${s.lo} to ${s.hi} | ${s.margin} ± ${s.marginCi} | ${(time[k].ms / time[k].n).toFixed(1)} (${time[k].max.toFixed(0)}) |`); }
  console.log(`\nprocess-hours used: ${hours.toFixed(2)}`);
}
if (require.main === module) {
  const [, , what, a, b, c] = process.argv;
  if (what === 'plan') { const s = cfg().step; if (!STEPS[s]) throw new Error('unknown step ' + s); console.log('parts=' + JSON.stringify(Array.from({ length: STEPS[s].parts }, (_, i) => i))); console.log('step=' + s); }
  else if (what === 'run') {
    const s = cfg().step, n = STEPS[s].parts * PROCS;
    for (let j = 0; j < PROCS; j++) fork(__filename, ['child', s, +a * PROCS + j, n]).on('exit', (x) => { if (x) { process.exitCode = 1; console.log('a process failed'); } });
  } else if (what === 'child') child(a, +b, +c); else if (what === 'merge') merge(a);
}
module.exports = { STEPS, merge };
