// Planted faults: the checks must catch these, or the checks are worthless.
'use strict';
const X = require('./fast.js'), S = require('./search.js');
const B = new X.State(2), M = new X.Moves();
// Peeks at the next tile in the real bag and picks the move that leaves the rival the worst answer to it.
function peeker(k) {
  return (st, rand, g) => {
    const L = S.best(st, k); if (!g || !g.bag.length) return L[0]; const t = g.bag[g.bag.length - 1]; let hi = -Infinity, pick = L[0];
    for (const m of L) { B.copy(st).play(m.c, m.r, m.f); if (!B.fitsSomewhere(t)) continue; B.draw(t); const n = X.rank(B, M, false); let b = -Infinity; for (let i = 0; i < n; i++) if (M.v[i] > b) b = M.v[i]; if (m.v - b > hi) { hi = m.v - b; pick = m; } }
    return pick;
  };
}
const illegal = () => ({ c: X.CENTER, r: 0, f: -1 });

// THE hidden-information check. At every position, the tiles still in the bag are put in another order and the player is
// asked again with the same random numbers: a different answer means it saw the order. Returns how many answers changed.
function orderMatters(player, seeds, every) {
  let changed = 0, asked = 0;
  for (const seed of seeds) {
    const g = X.deal(2, seed), st = g.S, r = X.rng(seed + 5), h = X.rng(seed + 6);
    while (!st.over) {
      if (st.moves % every === 0 && g.bag.length > 1) {
        const said = new Set(), bag = g.bag.slice();
        for (let q = 0; q < 4; q++) { const m = player(st, X.rng(seed * 100 + st.moves), g); said.add(m.c + ':' + m.r + ':' + m.f); for (let i = g.bag.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), x = g.bag[i]; g.bag[i] = g.bag[j]; g.bag[j] = x; } }
        g.bag.splice(0, g.bag.length, ...bag); asked++; if (said.size > 1) changed++;
      }
      const m = X.hard(st, h); st.play(m.c, m.r, m.f); X.nextTile(g);
    }
  }
  return { asked, changed };
}
module.exports = { peeker, illegal, orderMatters };
