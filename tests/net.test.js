// The tools behind the trained computer (tools/net/). Run: node tests/net.test.js
'use strict';
const { ok, eq, done } = require('./helpers');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), X = require('../tools/net/fast.js');

// ---- the fast rules are the site's rules: same scores after every move, same tiles, same move values as Hard
{
  let worst = 0, missing = 0, scoreOff = 0, moves = 0, finals = 0, conv = 0;
  for (let i = 0; i < 24; i++) {
    const n = 2 + (i % 4), st = E.newGame({ players: n, seed: 7000 + i }), g = X.deal(n, 7000 + i), rand = E.rng(i), M = new X.Moves();
    while (!st.over) {
      const level = i % 3 === 0 ? 'random' : i % 3 === 1 ? 'hard' : 'medium';   // random games reach odd positions
      if (g.S.cur !== st.cur || g.S.turn !== st.turn || g.S.leftN !== st.bag.length) { scoreOff++; break; }
      if (moves % 3 === 0) {
        for (const S of [g.S, X.fromSite(st)]) {
          const k = X.rank(S, M, true), mine = new Map();
          for (let j = 0; j < k; j++) { const q = X.xy(M.c[j]); mine.set(q.x + ',' + q.y + ',' + M.r[j] + ',' + M.f[j], M.v[j]); }
          const site = AI.rankMoves(st, st.turn, 'hard'); if (site.length !== k) missing++;
          for (const m of site) { const v = mine.get(m.x + ',' + m.y + ',' + m.r + ',' + m.fi); if (v === undefined) missing++; else worst = Math.max(worst, Math.abs(v - m.v)); }
        }
        conv++;
      }
      const a = AI.choose(st, level, rand);
      E.applyMut(st, a); g.S.play(X.CENTER + a.y * X.W + a.x, a.r, a.fi); X.nextTile(g); moves++;
      for (let p = 0; p < n; p++) if (!st.over && (st.scores[p] !== g.S.score[p] || st.meeples[p] !== g.S.meeples[p])) scoreOff++;
    }
    if (g.S.over && st.scores.every((v, p) => v === g.S.score[p])) finals++;
  }
  eq(scoreOff, 0, `same scores, meeples and tiles over ${moves} moves`);
  eq(finals, 24, 'same final scores, farms included (24 games, 2-5 players)');
  eq(missing, 0, `same legal moves (${conv} positions)`);
  ok(worst < 1e-9, `same value for every move as the site's Hard (largest difference ${worst})`);
}
done('net');
