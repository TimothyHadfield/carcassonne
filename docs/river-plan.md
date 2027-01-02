# Plan: the trained computer with The River, then Inns & Cathedrals, then 3-5 players (2027-01-02)

Goal, in Tim's words: `docs/trained-computer-plan.md`. Today both expansions have only Hard; the base game's net beats Hard in 300 of 300 games and the plain look-ahead in 98.1% of 600.

## WHERE IT STANDS (keep this current)
| Step | Run | Result |
|---|---|---|
| Rules of The River in `tools/net/fast.js` | `node tests/net.test.js`, 29 checks | built: 24 whole site games with the River replayed, same legal moves, scores and Hard values |
| River training, rounds 1-6 | 53331399841 (branch `net-river/one`) | **done**, all 127 jobs fine, 15.2 job-hours (12 expected). The net alone against Hard, 400 games a round: 99.3 to 99.8% from round 1 on. **Little growth:** against three rounds earlier 53.4% (48.8 to 58.0) in round 3 (that is against the base game's net), 57.6%, 47.9%, 52.5% (47.9 to 57.1) in round 6 |
| River matches (counted) | branch `net-run/river` | started 2027-01-02; no dev, the form was fixed before the training |
| Inns & Cathedrals | not started | after the River's result |
| 3-5 players | not started | later |

## No more rounds of the base game
Round 10 beats round 3 in 59.7% of 300 games (54.5 to 64.9; run 53327873416), so the pilot's own stop rule is not met. But the growth is used up: against the net of three rounds earlier 54.0% (49.7 to 58.3) in round 9 and 52.3% (47.8 to 56.7) in round 10. At 1.7 job-hours a round the next rules are worth more.

## The River (2 players)
**What carries over from the base net: all of it.** The same four kinds of features, the same inputs, the same 32,880 weights. New are two table numbers (river tiles left; are we still on the river) with weight 0 at the start, so round 0 IS the base net. The river itself is never claimed or scored and is not an input. The start tile goes into the bag, 83 tiles are played instead of 71. Everybody knows that river tiles come first and the lake last, so the look-ahead and the net's look at the rival's next tile both use that.

**Training:** rounds 1-6, games with the River only, each from the net of the round before; the base game's sizes (110,000 games and 12,000 learning steps a round, the last three rounds' positions), split over 20 short jobs, 18 at once.
**Price** (*reasoned*: the base game measured 1.7 job-hours a round, times 83/71): 2 a round, **12 for training, 2 for the matches**; limit 20. About 85% is training.

**Bars, fixed before the training.** Always round 6's net, as `net2-12x16`, seeds 520000+, every bag twice with the seats swapped, no bag order, one run, read once:
1. against the plain look-ahead `halving-16x6` with the same rules, 600 games: lower 95% bound **above 55%**;
2. against Hard, 200 games: lower bound **above 90%**;
3. against the base game's net playing the River untrained, 300 games: lower bound **above 50%**. This one decides what the training was worth: if 1 and 2 pass and 3 does not, no more River rounds, and the base net gets one run of 1 and 2 on new seeds (530000+) to play the River itself.

**Stops:** after round 3, clearly worse (upper bound under 50%) than three rounds earlier or than Hard: training stops by itself. 20 job-hours: stop and report.

**Launch:** (1) `git push origin trained-computer:refs/heads/net-river/one`, once. (2) `.github/net-run.json` = `{"step":"river","trainRun":"<run id>"}`, push to `net-run/river`, read the `result` job once.
**On the site:** its own file of 0.13 MB, fetched only when somebody plays Expert with 2 players and the River; same clock and checks as now.

## Inns & Cathedrals (2 players), after the River's result
**What carries over:** the whole net; new inputs start at weight 0. Needed: the 18 tiles, inns and cathedrals (two flags a feature: worth more when finished, nothing when not), the large meeple (strength 2: who holds a feature is counted in strength, and the table gets "large one in hand" for me and the rival). That touches the rules, Hard's numbers, the moves (each meeple spot twice) and the inputs, so about three times the River's building work, with the same replay test against the site.
**Price** (*reasoned*): 89 tiles and about 1.5 times as many moves to judge: 3 job-hours a round, 6 rounds **18, matches 3**. Limit 25.
**Bars:** the same three (600 games above 55% against the look-ahead with the same rules, 200 above 90% against Hard, 300 above 50% against the net it started from), written down again with seeds before its training.
River and Inns & Cathedrals together: first try the second net on both (the River's two inputs are already there).

## 3-5 players, later
**Is the 2-player net any good there?** Measured (run 53327628258, not counted; the one-move form `net1`, because `net2` is for 2 players only; 300 games a size among Hards, 120 among look-aheads):

| Players | even share | one net among Hards | one net among look-aheads (today's Expert) |
|---|---|---|---|
| 3 | 33.3% | **69.0%** (63.8 to 74.2) | 45.8% (37.5 to 54.2) |
| 4 | 25% | 24.6% (19.5 to 29.8) | 11.5% (6.4 to 16.7) |
| 5 | 20% | 16.3% (12.1 to 20.6) | 3.8% (0.5 to 7.0) |

With 3 it is already as good as today's Expert at a hundredth of the thinking; with 4 and 5 it is no better than Hard. So today's look-ahead stays there until a net is trained.
**What training would cost** (*reasoned* from the base game's 18.4 job-hours for 11 rounds): one shared net for 3, 4 and 5 players, started from the 2-player net: **20 to 28 job-hours with its matches**; a net for each size: about 55. New work first: inputs for more than one rival (today only the strongest counts), and a look at the next player's answer that values it for him, not simply against me.
