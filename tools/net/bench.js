// Speed and repeatability of a level, in CPU time (the laptop is shared, so wall time would mislead).
// Run: node tools/net/bench.js [games] [level]
'use strict';
const E = require('../../js/engine.js'), AI = require('../../js/ai.js');
const N = +process.argv[2] || 20, level = process.argv[3] || 'hard';
const cpu = () => { const c = process.cpuUsage(); return (c.user + c.system) / 1000; };

function play(seed, opts, time) {
  const st = E.newGame(Object.assign({ players: 2, seed }, opts)), rand = E.rng(seed * 7919 + 1), acts = [];
  while (!st.over) {
    const t0 = time ? process.hrtime.bigint() : 0n, a = AI.choose(st, level, rand);
    if (time) time.push(Number(process.hrtime.bigint() - t0) / 1e6);
    acts.push(a); E.applyMut(st, a);
  }
  return { scores: st.scores, acts, st };
}
for (const [name, opts] of [['base 2p', {}], ['base 5p', { players: 5 }], ['River+I&C+T&B 2p', { river: true, ic: true, tb: true }]]) {
  for (let i = 0; i < 3; i++) play(i + 1, opts);
  const c0 = cpu(), ms = []; let moves = 0;
  for (let i = 0; i < N; i++) moves += play(100 + i, opts, ms).acts.length;
  const c = cpu() - c0; ms.sort((a, b) => a - b);
  let same = 0; for (let i = 0; i < 5; i++) if (JSON.stringify(play(100 + i, opts).acts) === JSON.stringify(play(100 + i, opts).acts)) same++;
  console.log(JSON.stringify({ name, level, games: N, cpuMsPerGame: +(c / N).toFixed(1), movesPerGame: +(moves / N).toFixed(1), cpuMsPerMove: +(c / moves).toFixed(3), medianMs: +ms[ms.length >> 1].toFixed(2), p99Ms: +ms[Math.floor(ms.length * 0.99)].toFixed(2), sameSeedSameGame: same + '/5' }));
}
