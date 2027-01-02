# Plan: a near-unbeatable Carcassonne computer (2027-01-02)

## Tim's words
- 2026-12-14: "I don't necessarily mean perfect, I mean virtually as good as you can reasonably get them, and being nearly impossible to have a winning record against in the long run, no matter the human."
- 2027-01-02: "Don't you think you should split up the computers so you have a couple on each project, or what? Also, It seems like you're often testing things quite a lot." (So: training first, testing small and only where a result changes what we do.)

## WHERE IT STANDS (keep this current)
Branch `trained-computer`, worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/carcassonne-net`. Nothing is on main or live; the site's levels are untouched.

| Step | Run | Result |
|---|---|---|
| Hard measured | laptop | done (below) |
| Look-ahead screen 1 | 53280777761 | done, read once: **plain look-ahead beats Hard 89.4%** |
| Look-ahead screen 2 | 53282308268 | done, read once: it holds without a bag order (91.8%) and against another rival (84.8%); more thinking still helps |
| Look-ahead screen 3 | 53288799326 | done, read once: stopping the look-ahead after 8 moves without any training is no better (51.6%) |
| Speed of the net's pieces | 53282940352 | done (below) |
| Pilot tools + tests | `node tests/net.test.js` | built, 26 checks pass |
| Rehearsal with tiny sizes | 53286781606, 53288269417 | all 11 training rounds and the final's step ran through on GitHub. **Hint, not evidence:** even the rehearsal's barely trained net (3,000 games, then next to nothing) won 80% of 48 games (69 to 92) against halving-16x6, on rehearsal seeds |
| Auditor | 2027-01-02 | **GO WITH CHANGES**, all written in below |
| Training (rounds 0-10) | 53291405633 | **done**, all 122 jobs fine, 18.4 job-hours (about 22 with everything before it). The net alone (one move deep, no look-ahead) against Hard, 400 games: round 0 96.5%, round 3 98.3%, round 10 99.0% (98.0 to 100). **The growth is fading:** against itself three rounds earlier 71.5% (round 3), 63.6, 62.3, 57.4, 54.5, 52.9, 54.0, 52.3% (round 10, 47.8 to 56.7) |
| dev | 53323942996 | **done**, read once, 300 games each against `halving-16x6` (about 265 ms a move): net1 94.0% (91.4 to 96.6, 3.4 ms a move), net2-12x16 95.7% (93.5 to 97.9, 150 ms), cut-8x40x2 97.5% (95.8 to 99.2, 227 ms), cut-8x28x8 95.8% (93.5 to 98.2, 219 ms). Not counted. **Chosen by the rule: `net2-12x16`** (all are within the time limit; it is within 2 points of the best and the fastest of those) |
| **final** | 53326053495 | **PASSED, read once.** `net2-12x16` beat the live look-ahead `halving-16x6` in **98.1% of 600 games (97.0 to 99.2)**, margin +40.5, at 131 ms a move against 228 (slowest 373). Bar: lower bound above 55%, in this file since 62184e8, before the training ended. For information: 95.8% of 200 (93.1 to 98.5) against the same look-ahead without training, 99.3% of 200 (98.2 to 100) against Hard, +49 |
| growth (round 10 vs round 3) | 53327873416 | done, read once: 59.7% of 300 (54.5 to 64.9). Not flat by the rule, but the last three rounds added next to nothing, so no more base rounds: `docs/river-plan.md` |
| probe (not counted) | 53327628258 | the final's games against Hard: 113 to 64 points on average. The net with 3-5 players: `docs/river-plan.md` |
| **Next: The River** | `docs/river-plan.md` | its training started 2027-01-02 |
| On the site | main ae7f0b5, pwa 35 | **live**: the net plays Expert's 2-player games (300 of 300 against Hard with the page's code, run 53330270086). Expert's rating stays 2025 |
| An outsider as yardstick | 53332919101 | JCloisterZone 4.6.1's `LegacyAiPlayer`: we won **94.0% of 200 (90.8 to 97.2)**, bar above 80%. How: `docs/outsider.md` on branch `outsider-match` |
| Look-ahead on the site as level Expert | main, pwa 34 | **live**: `halving-16x6` on the site; its own bars passed (`docs/expert-level.md` on main); not part of the pilot |

**The auditor's changes (2027-01-02):** bar raised to a lower bound above **55%** against `halving-16x6`; the final is 600 games; the untrained twin is 200 games, for information only; growth is checked (each round from 3 on against three rounds earlier, 400 games; afterwards round 10 against round 3, 300 games); 10 playing jobs at once. **Lead, 2027-01-02, until he says otherwise:** at most 8 jobs at once over ALL Carcassonne runs, so the next launches are set to 6 at once (the run already playing keeps its 10), and nothing else is launched next to a run that fills the limit. Seeds, the round-10 rule and the stops stay.

## Answer
Two things can make the computer stronger, and they may add up: **looking ahead** and **a trained judge of positions**.
Looking ahead needs no training and is already far above Hard, so it is the computer to beat. The pilot asks one question:
**does a small trained network make the look-ahead stronger at the same thinking time?**

## Today's Hard (measured 2027-01-02, `node tools/net/bench.js 20`, on a laptop at 100% load)
| | ms a game | ms a move | moves |
|---|---|---|---|
| Base game, 2 players | 158 | 2.2 | 71 |
| Base game, 5 players | 170 | 2.4 | 71 |
| River + Inns & Cathedrals + Traders & Builders, 2 players | 520 | 4.2 | 125 |

- It runs without a page in Node, and the same seed gives the same game (5 of 5, all three rule sets).
- How it chooses: it scores every legal spot, turn and meeple once (`evaluate` in `js/ai.js`): points now, plus each unfinished feature's value times a rough chance of finishing, minus what it gives the others. It then plays any move within 0.35 points of the best.
- Weak spots, read in the code: it never looks at the next tile or the rival's answer; its chance of finishing counts open edges, **not which tiles are left** to fill that very hole; it doesn't see that two cities can still be joined and taken; the value of a meeple is a fixed formula.

## The tools' base: a fast copy of the rules
`tools/net/fast.js` is the base game's rules and Hard again, on flat number arrays. It plays a Hard game in **1.4 ms** on GitHub
(measured, run 53282940352; the site's engine takes 158 ms on the busy laptop, where the fast copy took 7 ms, so about 20 times faster like for like).
The test replays 24 whole site games (2-5 players, odd random games too) through both: same scores, tiles and meeples after every move,
same legal moves, and the same value for every move as the site's Hard to 9 decimals.

## Plain look-ahead (measured on GitHub, every seed played twice with seats swapped, 95% interval over seeds)
`roll-8x48` = take Hard's 8 best moves, play each to the end 48 times with both sides on Hard and freshly shuffled tiles, play the best.

Screen 1, seeds 100000+, all against Hard:

| Player | games | wins | 95% | margin | ms a move (slowest) |
|---|---|---|---|---|---|
| look2-12 (rival's best answer to every tile, 12 moves) | 1,000 | 64.3% | 61.4 to 67.1 | +7.6 | 2 (75) |
| look2-40 (the same, 40 moves) | 1,000 | 62.5% | 59.7 to 65.3 | +7.7 | 6 (23) |
| roll-8x16 | 800 | 65.4% | 62.3 to 68.4 | +8.3 | 85 (298) |
| **roll-8x48** | 400 | **89.4%** | 86.4 to 92.3 | +24.3 | 257 (700) |

Screen 2, new seeds 200000+, in a match **without any bag order** (each tile drawn at random when it is drawn), so peeking is impossible:

| Match | games (wanted) | wins | 95% | margin | ms a move (slowest) |
|---|---|---|---|---|---|
| roll-8x48 vs Hard | 200 | **91.8%** | 88.0 to 95.5 | +32.6 | 400 (1,327) |
| roll-8x48 vs look2-12 (a rival it does not imagine) | 280 (300) | 84.8% | 80.6 to 89.1 | +23.6 | 412 (1,189) |
| **halving-16x6** vs roll-8x48 (as many games, spent better: 16 moves, the weaker half dropped again and again until one is left) | 274 (400) | 57.1% | 51.5 to 62.8 | +5.9 | 402 (1,038) |
| roll-8x192 (four times the thinking) vs roll-8x48 | 200 | 72.5% | 66.4 to 78.6 | +17.5 | 1,595 (3,180) |

The two short rows hit the time limit, which stops by the clock, not by the score. These computers were up to 2.8 times slower than the one in the speed run.

**What it says:** the gain is real (no order to peek at, and it holds against another rival). Thinking is far from used up: four times more still wins 72.5%.
So steadier, cheaper looks should be worth a lot, and that is exactly what a trained judge can give. `halving-16x6` is the computer to beat.

Screen 3, seeds 250000+, also without a bag order. It asks whether stopping after a few moves helps **without** a net, judged by the score plus Hard's own estimates (`cutH`), at about the same thinking time:

| Match | games (wanted) | wins | 95% | margin | ms a move (the other's) |
|---|---|---|---|---|---|
| cutH-16x28x8 vs halving-16x6 | 188 (240) | 51.6% | 44.4 to 58.8 | -0.1 | 251 (272) |
| cutH-16x72x2 vs halving-16x6 | 184 (240) | 18.8% | 13.3 to 24.2 | -24.3 | 192 (270) |

So a shorter look-ahead alone gains nothing. If the net's version wins, the training did it.

## Options
| | Option | Verdict |
|---|---|---|
| A | Look-ahead only | Works today, no training. Far above Hard, still growing with thinking time, but a phone can't give it four times more |
| **B** | **Look-ahead + a small net trained in our own engine** | The pilot. The net replaces the noisy "play to the end": it judges the position after a few moves, so each look costs less and is steadier |
| C | An outside program | None usable: the best one has no license (`../docs/free-programs.md`), so neither its code nor its weights. No code of it was read or used |

## The network
**What it judges:** the position right after a move, from that player's side: (1) points still to gain on the rival, (2) the chance to win.

**Inputs** (`tools/net/encode.js`, one file for training and play): every open feature on the table is one short list of numbers:
kind, my and the rival's meeples, who holds it, open edges, holes, tiles, shields, points now and if finished, **how many of the tiles left fit its worst and its average hole**,
whether a rival's, my or an unclaimed feature of the same kind touches the same hole (it can still be joined), cities of a farm, monastery squares missing, tiles left, and Hard's own estimate as a hint.
Plus the table: both scores, tiles left, both players' meeples, number of free squares. The order of the bag is not in a State at all, so it can't get in.

**Shape:** a small net per kind of feature (37 → 64 → 32), summed per kind, then 151 → 96 → 2, plus a direct line from inputs to answers. **About 33,000 weights**, 0.13 MB, plain JavaScript.
It doesn't care how big the map is or how many features there are, which is why more tiles fit in later.

**How it plays** (`tools/net/net.js`): `net1` best position after my move; `net2-12x16` also every tile the rival could draw and its best answer; `cut-8x40x2` and `cut-8x28x8` play my 8 best moves on for 2 or 8 moves with Hard, then ask the net, with more looks for the better moves.

**Speed** (measured on GitHub, run 53282940352, with a smaller 48/24/64 net; the pilot's net is *reasoned* about 1.5 times slower): net1 1.2 ms a move, net2-8x8 22 ms (slowest 33), cut-8x12x2 23 ms, roll-8x48 141 ms (slowest 244), halving-16x6 138 ms (slowest 244).
On an iPhone: **NOT measured**. *Reasoned*: about GitHub's speed or better, so mostly under 1 s (on the slowest GitHub computer the slowest move took 1.0 s). It must be measured on a phone-sized page before anything ships.

**Players and options:**
| Site option | Pilot | Later |
|---|---|---|
| 2 players | yes | |
| 3-5 players | look-ahead code takes them, not tested there; net inputs take them ("the rival" = the strongest other), not trained | own practice games, after a pass |
| Inns & Cathedrals, River, Traders & Builders, hand of tiles, 1st-edition farms, old small city, farmers off, 6 players | no: `fromSite` returns nothing and the site keeps today's Hard | one at a time in `fast.js`, each with the same replay test; then more practice games |

## Learning
Rounds of self-play, like TD-Gammon. Round 0 plays Hard against Hard; rounds 1-10 play the net of the round before against itself.
- **One round** = 10 short jobs (about 6 minutes) with 110,000 games in all, about 1.8 million positions kept; then 1 job learns from the last 3 rounds (6 million looks, Adam, our own trainer on 4 threads, no packages).
- **Variety:** three quarters of the games open with up to 45 mixed moves (Hard, the net, or one of Hard's ten best at random); only positions after that stretch are kept. After it, moves nearly as good as the best are played now and then.
- **The answers it learns:** 80% what the game went on to show, 20% what the net said a move later, down the whole game. They use the real draws (that makes them right on average); the inputs never do.
- After each round: 400 games of net1 against Hard as a health check, and from round 3 on 400 against the net of three rounds earlier. They pick nothing.

## The pilot, fixed BEFORE any counted game
**The computer to beat:** `halving-16x6`, the best plain look-ahead at about the thinking time a phone allows.

1. **Training:** rounds 0-10, one push. The net used afterwards is **always round 10's**, never the best-looking one.
2. **dev (not counted), seeds 400000-400149:** net1, net2-12x16, cut-8x40x2 and cut-8x28x8 against the computer to beat, 300 games each. Chosen: the highest win share among those whose average ms a move is **at most 1.1 times the computer to beat's own** (last column of the same row, same machines). Within 2 points, the faster one.
3. **final (counted), seeds 500000-500299:** the chosen one against `halving-16x6`, **600 games**, one read. **Pass = the lower 95% bound is above 55%.** Alongside, for information only: 200 games against `cutH-16x28x8`, its untrained twin, and 200 against Hard.
4. **growth, seeds 600000-600149:** round 10 against round 3, both in the chosen form, 300 games. **Flat (the 95% interval reaches 50% or below) = no more rounds** of this kind.

All matches use a bag with no order (each tile is drawn at random at the moment it is drawn), seats swapped, the interval over seeds. Practice seeds start at 10,000,000, so no match board was practised on.

**Stop rules**
- After round 3 the net alone is still clearly below Hard (upper 95% bound under 50% in the health check): training stops by itself. Report.
- Any test, hidden-information check or legality check fails: stop, the setup is broken.
- dev: no player reaches 50%: don't spend the final. Report; the look-ahead alone is then the answer.
- final: lower bound at or below 55%: failed. No second player, net or seed is tried. A crashed job may be rerun with the same seeds, nothing else.
- Job-hours reach 30 before the final: stop and report.
- A pass is only a pass of this bar. The auditor decides from its *size* what comes next.

**Price** (*reasoned* from the speeds measured on GitHub; a job is 4 processes)
| Step | Jobs at once | Job-hours |
|---|---|---|
| training, rounds 0-10 | 10 | 14 on fast machines, 23 on slow ones (a playing job stops after 20 minutes, whatever it has) |
| dev | 6 | 1 to 2 |
| final + growth | 6 | 1.5 to 3 |
| **Total** | at most 10 | **17 to 28, limit 40.** Training is about 80% of it |

Used so far: about 2.9 job-hours on the screens (limit 3), about 0.7 on speed and rehearsals. (Rehearsals: a branch `net-train/small-...`, or `"small": true` in net-run.json, which also uses other seeds.)

**Launch (only after the lead's go; never push to main).**
1. Once: `git push origin trained-computer:refs/heads/net-train/one`. Each round's `report.json` is in the run's summary.
2. Commit `.github/net-run.json` = `{"step":"dev","trainRun":"<run id>"}`, push to branch `net-run/dev`, read the `result` job once.
3. `{"step":"final","trainRun":"<run id>","player":"<name>"}` to `net-run/final`, read once.
4. `{"step":"growth", ...}` with the same two values to `net-run/growth`, read once.

## Hidden information
The only secret is the order of the undrawn tiles. Three guards, all in `tests/net.test.js`:
1. A State holds counts of the tiles left, never an order; a State made from a site game is identical when the site's bag is reversed.
2. Every player is asked the same position four times with the bag in different orders and must answer the same. **A planted player that peeks at the next tile is caught** (locally: 13 of 46 positions changed; the honest ones 0).
3. Counted matches have no order to peek at. *Measured* (laptop, 120 games each): the planted peeker wins 62.9% against Hard with an ordered bag and 52.5% without.

## What could mislead us
- The look-ahead imagines the rival as Hard, and in screen 1 the rival **was** Hard, which flatters it. Screen 2 (84.8% against look2) and the final use other rivals.
- Every computer here was raised on Hard's moves. A human plays differently; no human games were tested.
- Self-play can settle into its own habits. The mixed openings are there for that.
- Speeds are GitHub's, not a phone's.

## After the pilot
- **Pass:** the auditor sizes the next step (more rounds, a stronger practice partner, 3-5 players), then the options one by one, then the site.
- **Fail:** the look-ahead alone is still far above today's Hard; taking it to the site needs the phone speed check, the work off the page's main thread, and Tim's word on name and place among the levels.
- **Tim's:** whether a stronger computer replaces Hard or becomes a new level, and its name. Nothing is changed until then.
