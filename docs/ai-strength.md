# Stronger computer: notes (wave 1, 2026-12-01, stopped at the 15-minute usage reset)

## 1. What "perfect" means here
Carcassonne has hidden random tile draws and 2-6 players, so perfect = the move with the highest expected final margin (2p) / win chance (multi). Not solved; the full game tree is far too big for a phone. Practical ceiling: Monte Carlo search over sampled tile draws (from the publicly known remaining tile counts, never the real bag order) with a strong evaluation as rollout/leaf.

## 2. Method so far
- Arena: `node tests/arena.js [games] [players]` (default River + Inns & Cathedrals), new `js/ai.js` Hard vs frozen `tests/baseline-ai.js` Hard. Old vs old: 40 games, exactly 50.0%, margin 0.00 (fair check passed).
- About 1.6 s per game on the loaded laptop; 100 games about 165 s.
- Fairness: today's Hard reads only `st.bag.length` and its own hand, not the bag order. OK.

## 4. Measured (2p, River + I&C, 100 games each, vs baseline)
| change | win % | margin |
|---|---|---|
| NEAR.hard 0.35 -> 0.02 (always near-best) | 53.5 ±9.8 | +2.8 ±7.0 |
| same + opp weight 1 -> 0.7 | 57.5 ±9.7 | +4.3 ±6.5 |
Neither is a clear gain yet, so nothing shipped.

## 5. Next step
1. Confirm the opp 0.7 + low-noise variant with 400+ games (2p and 4p).
2. Add a 1-tile lookahead / expectimax over the publicly known remaining tile types (counts minus placed), fixed sample budget, best top-8 moves only; check under ~300 ms per decision here.
3. Then tune cityPer/roadPer/meeple cost by arena self-play.
