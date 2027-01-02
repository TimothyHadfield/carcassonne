# The Expert level (2027-01-02)

A look-ahead above Hard, no training. Where the idea was measured first: `docs/trained-computer-plan.md` on branch `trained-computer`.

## How it plays
It takes Hard's 16 best moves and plays the game on to its end over and over, every player on Hard, the tiles that are left in a new random order each time. The weaker half of the moves drops out and the rest get twice as many games, until one is left: 384 games a move.

| File | What |
|---|---|
| `js/expert-search.js` | the thinking: the base rules and Hard once more on flat arrays (about 20 times faster), then the look-ahead. Worker and tests only, never in the page |
| `js/expert-worker.js` | runs it away from the page |
| `js/expert.js` | page side: which games it plays, what it is told, checks its answer with the site's rules, failures |

- **It is told** the board, scores, meeples, the tile in hand and how many of each tile are left. Never the order of the bag.
- **The clock:** 1.1 s. It sees how long a game takes, shares the time left among the rounds and looks at the clock before every game. A question that reaches the worker late has less time. A fast device never reaches it. No answer for 15 s counts as a failure, but only time with the page in sight counts (a phone stops the worker while you are in another app).
- **It never turns into Hard.** A first failure is tried again quietly. If it still can't run, the game waits: "Expert could not load", with Try again and Other level. Such a game is no loss.
- **Only** the base rules with 2-5 players, not in online rooms. The Daily game stays against Hard.

## Bars
The bars came with the lead's order for this level, before the run, but this repo first says them in commit 7aef5dc, minutes AFTER the results were read. So nothing here proves they were fixed before: don't call them that. Next time commit the bar before the run.

300 games on new seeds (700000+) with the site's own engine and Hard: 2 players lower 95% bound above 80%. For 3, 4 and 5 players one Expert against Hards, its seat going round, 300 games a size: a size opens when the lower bound beats the even share.

Measured on GitHub, run 53292034090, read once. **All four sizes pass.**

| players | games | wins | 95% | even share | average points | ms a move (slowest) |
|---|---|---|---|---|---|---|
| 2 | 300 | **90.8%** | 87.6 to 94.1 | 50% | 98 – 73 | 271 (1,023) |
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

Why the clock was changed (pwa 34): with a clock of 1.5 s one slowed run had a move of 2,199 ms. Looked at from inside the worker (run 53300282914, old clock: worst 1,595), three things add up on such a device: it stands still for 100 to 800 ms at a time (the processor is taken away), a question can wait up to 500 ms before the worker starts on it, both mostly in the first few moves after loading, and the old clock was looked at only after up to 16 games. Stalls can't be prevented, so the clock is shorter, and late questions get less time. The 2,199 ms move itself was not caught again. At full speed nothing changed: 284 positions, same move and same number of games as the old code.

**NOT measured:** a real iPhone.

## When you change something
- `js/engine.js` or the Hard part of `js/ai.js`: change `js/expert-search.js` too (`tests/expert.test.js` fails until they agree) and measure again.
- Any of the three files: bump its `?v=` (in `index.html`, in `WORKER` in `js/expert.js`, in `js/expert-worker.js`) and pwa `data-version`.
- Tests: `node tests/expert.test.js`, `node tools/expert-faults.js` (29 planted faults), `node tests/expert.ui.mjs`, `node tests/expert-time.mjs`. On GitHub: push to `expert-check/<name>`; only the time on three slowed computers: `expert-time/<name>`; the matches: `expert-bars/<name>`.
