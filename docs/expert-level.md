# The Expert level (2027-01-02)

Two computers under one name: **with 2 players a trained network** (pwa 35; with The River from pwa 36), with 3-5 players a look-ahead without training. Plan, training and all its matches: `docs/trained-computer-plan.md` on branch `trained-computer`.

## How it plays with 2 players
A small network (33,076 weights, 0.13 MB) says how good a position is. The Expert judges all its moves one move deep, then the best 12 again: every tile the rival could draw, by how many are left, and the best of the 16 answers Hard likes most. No chance in it: same table, same move. It learned by playing against itself (rounds 0-10, 1.2 million games, 18.4 computer hours on GitHub, run 53291405633).

**The counted match** (run 53326053495, read once, bar fixed before: lower bound above 55%): it beats the Expert that was here before, the look-ahead, in **98.1% of 600 games (97.0 to 99.2)**, in about half the time a move.

**Bar for the page's own code, written before the run:** 300 two-player games against the site's Hard with the site's engine (`expert-bars/two`): lower 95% bound **above 90%**. **Passed** (run 53330270086, read once): it won all 300, 112 to 64 points on average, 131 ms a move (slowest 336).

- **The file** `js/expert-net.bin` is fetched on the Expert's first turn in a 2-player game and kept for offline from then on. It is NOT in the offline list: who never plays the Expert never loads it, and without internet before that first turn the page says "Expert could not load". A damaged or wrong file is an error too. The look-ahead never steps in.
- **The same player as measured:** `tests/expert-net.json` holds 85 tables with the measured players' moves, with and without The River; on 540 positions of 12 whole games (6 of each) the page's copy chose the same move every time.

### With The River
The same network trained on for 6 rounds with The River only (run 53331399841, 15.2 computer hours), in its own file `js/expert-river.bin`, fetched only for such a game. Only with 2 players: with 3-5 nobody has measured the look-ahead there, so the page doesn't offer it.

**The counted matches** (run 53350598984, read once, bars committed before the training, `docs/river-plan.md` on branch `trained-computer`): **98.6% of 600 games (97.7 to 99.5)** against the look-ahead with the same rules, 200 of 200 against Hard, 59.5% of 300 (54.9 to 64.1) against the base game's network playing The River.

**Bar for the page's own code, written before the run:** 300 games with The River against the site's Hard with the site's engine (`expert-bars/river`, seeds 770000+): lower 95% bound **above 90%**. **Passed** (run 53353580838, read once): 99.7% (99.0 to 100), 123 to 68 points on average, 135 ms a move (slowest 330).

## How it plays with 3-5 players
It takes Hard's 16 best moves and plays the game on to its end over and over, every player on Hard, the tiles that are left in a new random order each time. The weaker half of the moves drops out and the rest get twice as many games, until one is left: 384 games a move.

| File | What |
|---|---|
| `js/expert-net.js`, `js/expert-net.bin`, `js/expert-river.bin` | 2 players: the network, its thinking, its weights without and with The River. Worker and tests only |
| `js/expert-search.js` | the base rules, The River and Hard once more on flat arrays (about 20 times faster), then the look-ahead for 3-5 players. Worker and tests only, never in the page |
| `js/expert-worker.js` | runs it away from the page |
| `js/expert.js` | page side: which games it plays, what it is told, checks its answer with the site's rules, failures |

- **It is told** the board, scores, meeples, the tile in hand and how many of each tile are left. Never the order of the bag.
- **The clock:** 1.1 s. It sees how long a game takes, shares the time left among the rounds and looks at the clock before every game (the network: before every tile the rival could draw; a move not looked at all the way does not count). A question that reaches the worker late has less time. A fast device never reaches it. No answer for 15 s counts as a failure, but only time with the page in sight counts (a phone stops the worker while you are in another app).
- **It never turns into Hard.** A first failure is tried again quietly. If it still can't run, the game waits: "Expert could not load", with Try again and Other level. Such a game is no loss.
- **Only** the base rules with 2-5 players, and The River with 2, not in online rooms. The Daily game stays against Hard.

## Bars of the look-ahead
The bars came with the lead's order for this level, before the run, but this repo first says them in commit 7aef5dc, minutes AFTER the results were read. So nothing here proves they were fixed before: don't call them that. Next time commit the bar before the run.

300 games on new seeds (700000+) with the site's own engine and Hard: 2 players lower 95% bound above 80%. For 3, 4 and 5 players one Expert against Hards, its seat going round, 300 games a size: a size opens when the lower bound beats the even share.

Measured on GitHub, run 53292034090, read once. **All four sizes pass.**

| players | games | wins | 95% | even share | average points | ms a move (slowest) |
|---|---|---|---|---|---|---|
| 2 (until pwa 34) | 300 | **90.8%** | 87.6 to 94.1 | 50% | 98 – 73 | 271 (1,023) |
| 3 | 300 | **67.1%** | 61.9 to 72.4 | 33.3% | 76 – 65 | 291 (896) |
| 4 | 300 | **59.8%** | 54.3 to 65.3 | 25% | 64 – 54 | 307 (918) |
| 5 | 300 | **52.2%** | 46.6 to 57.7 | 20% | 54 – 45 | 318 (936) |
| 2, with a third of the thinking (128 games a move) | 200 | 64.8% | 58.5 to 71.0 | 50% | 86 – 79 | 83 (390) |

The last row is no bar. It shows what the clock costs: **a device slow enough to be cut to a third is clearly weaker**, still above Hard.

## Time
`node tests/expert-time.mjs` on GitHub (full speed: run 53292390987; slowed: run 53302177581, three computers side by side): 144 positions with 2, 3 and 5 players, asked as the page asks.

| Browser | middle | longest | games a move (of about 373) |
|---|---|---|---|
| Safari's engine | 118 ms | 201 ms | 373 |
| Chrome | 181 ms | 302 ms | 373 |
| Safari's engine, held to a quarter of one processor | 497 to 697 ms | **1,002 / 1,190 / 1,196 ms** | 309 to 346 |
| Chrome, held to a quarter of one processor | 685 to 894 ms | **1,003 / 1,006 / 1,187 ms** | 300 to 348 |

Since pwa 35 (72 of the 144 tables have 2 players, where the network plays; run 53327269278, three slowed computers): longest 1,102 / 1,192 / 1,194 ms in Safari's engine, 1,008 / 1,014 / 1,208 ms in Chrome; on average 11.3 of its 12 moves looked at.

Since pwa 36 (one of the two 2-player games in this test has The River; run 53353580505, three slowed computers, Safari's engine and Chrome on each): longest 1,204 ms.

Why the clock was changed (pwa 34): with a clock of 1.5 s one slowed run had a move of 2,199 ms. Looked at from inside the worker (run 53300282914, old clock: worst 1,595), three things add up on such a device: it stands still for 100 to 800 ms at a time (the processor is taken away), a question can wait up to 500 ms before the worker starts on it, both mostly in the first few moves after loading, and the old clock was looked at only after up to 16 games. Stalls can't be prevented, so the clock is shorter, and late questions get less time. The 2,199 ms move itself was not caught again. At full speed nothing changed: 284 positions, same move and same number of games as the old code.

**NOT measured:** a real iPhone.

## When you change something
- `js/engine.js` or the Hard part of `js/ai.js`: change `js/expert-search.js` too (`tests/expert.test.js` fails until they agree) and measure again.
- The network's inputs, sizes or weights, or how it thinks: train or measure again; new weights need a new `CHECK` in `js/expert-net.js`, `?v=` in `NET` in `js/expert.js`, and a new `tests/expert-net.json`.
- Any of the files: bump its `?v=` (in `index.html`, in `WORKER` in `js/expert.js`, in `js/expert-worker.js`) and pwa `data-version`.
- Tests: `node tests/expert.test.js`, `node tools/expert-faults.js` (53 planted faults), `node tests/expert.ui.mjs`, `node tests/expert-time.mjs`. On GitHub: push to `expert-check/<name>`; only the time on three slowed computers: `expert-time/<name>`; the matches: `expert-bars/<name>`.
