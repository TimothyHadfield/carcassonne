# Plan: the trained computer with Inns & Cathedrals, 2 players (2027-01-02)

**State:** the River's matches passed, so this may start. Made smaller by the lead on 2027-01-02: 3 rounds, limit 16 job-hours, a probe of the untrained net first.

| Step | Run | Result |
|---|---|---|
| Rules and checks | local | being built |
| Probe, not counted | | |
| Training, rounds 1-3 | | |
| Counted matches | | |

 Goal, in Tim's words: `docs/trained-computer-plan.md`. Today this expansion has only Hard.

## What is new in the rules
- 18 more tiles (89 are played without the River).
- **Inn** at a road: 2 points a tile when finished, 0 when not. **Cathedral** in a city: 3 a tile and shield when finished, 0 when not.
- **The large meeple**, one each: counts as two when it is decided who holds a feature.
- 6 players: not part of this.

## What carries over, what must be built
| Piece | Work |
|---|---|
| Fast rules (`fast.js`) | tiles; two flags a feature (inn, cathedral); strength and number of meeples counted apart (the majority needs strength, going home needs both kinds); every meeple spot once small, once large |
| Hard in the fast copy | inns, cathedrals, the 1.3 times dearer large meeple, exactly as `js/ai.js` |
| Inputs | a feature: inn or cathedral, strength instead of meeple count; the table: large meeple in my hand, in the rival's. All with weight 0 at the start, so **the whole net carries over**: round 0 is the net that plays the base game and the River |
| The net's second look | the rival's 16 best answers stay 16, now among about 1.5 times as many |
| Page | `js/expert-search.js`, `js/expert-net.js`, the table it is told (which meeples are large, large ones in hand), the action (`big`) |

**Before any training:** whole site games replayed in both engines with the same legal moves, scores and Hard values, with and without the River; every hidden-order check again with these tiles.

## Training
Half of the games with the River, half without, so one net plays both. Sizes as for the River (110,000 games and 12,000 learning steps a round, 20 short jobs). **3 rounds.** More only if round 3 beats round 1 with its lower 95% bound above 50%.

**Before it, a probe** (about 1 job-hour, not counted): the net it starts from, untrained in these rules, as `net2-12x16` against Hard and against the look-ahead.

## Price (*reasoned* from the River's measured 2.5 job-hours a round)
Times 89/83 for the tiles and about 1.5 for the moves to judge: 4 a round. **Probe 1, training 12, matches 2, together 15; limit 16.** At most 15 jobs at once.

## Bars, to be committed again with seeds before the training
Always the last round's net as `net2-12x16`, seeds 540000+, every bag twice with swapped seats, no bag order, one run, read once, without the River:
1. against the plain look-ahead `halving-16x6` with the same rules, 600 games: lower 95% bound **above 55%**;
2. against Hard, 200 games: lower bound **above 90%**;
3. against the net it started from, 300 games: lower bound **above 50%**. If only this one fails, the training was not worth it and the older net gets one run of 1 and 2 on new seeds.

For information: 200 games with the River on, against the look-ahead.

## Stops
After round 3 clearly worse (upper bound under 50%) than round 0 or than Hard; any rule, legality or hidden-order check fails; 16 job-hours.

## Afterwards
Traders & Builders has far more new rules (goods, builder with a second turn, pig): its own plan. 3-5 players: `docs/river-plan.md`.
