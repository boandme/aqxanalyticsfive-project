# Idea: PeakReady — return-to-play targets from the hardest minutes of real matches

## Problem
When a footballer comes back from injury, the last question before they play is "can they handle a
match?" Return-to-play (RTP) progressions in elite football end with "high chaos" drills "designed to test
worst-case scenarios (high speed/high chaos)" and "progressive increments in sprint distance based on the
player's relative match demands" (Taberner, Allen & Cohen, BJSM 2019). But many teams, and nearly all clubs
below the elite level, only know *average* match demands (distance per 90). The hardest few minutes of a match
are far more intense than the average: in our data a player's most demanding minute covers about 1.6–1.7x their
match-average metres per minute, and their high-speed running in that minute is about 6–10x their match average (medians by position).
A rehab session that matches the average can still leave a player short of the minutes that actually break them.

Delaney et al. (2018) showed peak running intensity falls off with window length as a power law, so peak demands
can be modelled for any drill duration. Those position-specific "most demanding passages" numbers usually sit in
paid tracking platforms. Open broadcast tracking data now makes it possible to build them openly.

## Who it helps
Physios and sports scientists running RTP (especially at clubs without a data team), coaches designing
conditioning games, and the players themselves: a clear target for the worst 1, 3 and 5 minutes they will face.

## Data (real, licensed)
SkillCorner Open Data (MIT licence, credit requested): broadcast tracking at 10 Hz for 20 A-League 2024/25 matches
(623 player-matches), plus SkillCorner's own season physical aggregates for 407 players used as an external check.

## Solution
1. **Position demand norms**: for every outfield player-match with 60+ minutes (277 from 148 players), the peak
   rolling 1–10-minute rates of total distance, high-speed running (>19.8 km/h), sprinting (>25.2 km/h) and
   accelerations (>3 m/s² for ≥0.5 s), by position group, with percentiles and a fitted power law.
2. **Readiness check**: upload a rehab or training session (CSV of time + speed, or x/y), choose the position,
   and see the session's own demand curve against the position's typical peak (median) and worst case (90th
   percentile) for each window and metric, with the gaps stated in plain numbers.
3. **Match explorer**: any player in the 20 matches: speed over time with their hardest 1/3/5-minute windows
   highlighted, and how much of it the camera actually saw.
4. **Method and validation page** with every number, including where it does badly.

## Ideas considered (8)
1. PeakReady: RTP targets from match worst-case passages (soccer, open tracking).
2. In-match fatigue "sub signal" from rolling high-speed running vs a player's own baseline.
3. NFL lower-body injuries on synthetic turf vs grass (nflverse injury reports + schedules).
4. MLB pitcher in-game velocity fade as a fatigue/injury flag (Statcast).
5. Marathon heat: finishing-time slowdown vs WBGT to set cancellation/wave rules.
6. NBA schedule density (back-to-backs, travel) and missed games.
7. Youth pitch counts: pro velocity decline per pitch count as a teaching tool.
8. Pressing intensity by game state (soccer event data).

Uniqueness checks: open-source libraries exist for loading tracking data (DataBallPy, floodlight) and papers
describe most demanding passages, but I found no open tool that turns match worst-case passages into RTP targets
and checks a rehab session against them. Turf-vs-grass and marathon heat are well covered publicly; Statcast and
NBA data licences are unclear for redistribution.

## Scoring (1-10; weights: Practical 35, Analytical 35, Presentation 30)
| Idea | Practical | Analytical | Presentation | Weighted |
|---|---|---|---|---|
| PeakReady (RTP targets) | 9 | 9 | 8 | 8.70 |
| Sub signal (fatigue) | 8 | 7 | 8 | 7.65 |
| Turf vs grass | 7 | 7 | 7 | 7.00 |
| Pitcher velocity fade | 7 | 8 | 7 | 7.35 |

## Critique rounds
**Round 1:** "Broadcast tracking is noisy and half the positions are extrapolated off-camera." Fix: carry the
detected share per second, report it for every peak, run sensitivity analyses (coverage rule, detected vs
extrapolated seconds), and compare our totals with SkillCorner's own processed season aggregates.
**Round 1b:** "One league, 20 matches." Fix: show sample sizes everywhere, percentiles not single numbers, and
between-match reliability so users see how much a single match tells you.
**Round 2:** "A physio's GPS isn't broadcast tracking." Fix: thresholds are standard (19.8/25.2 km/h); the
readiness check states that device and system differences shift numbers and invites using a player's own
pre-injury match data when they have it (the upload works for any 1 Hz+ speed trace).
**Round 2b:** "Clinical decisions?" Fix: the output is conditioning exposure targets; clearance stays with the
medical team. No injury-risk predictions are claimed.

## Final scope
Next.js site: landing with key findings, Demands explorer, Readiness check (CSV upload + examples from real
substitute appearances), Match explorer, Method & validation. API routes: `/api/norms`, `/api/check`.
Python pipeline in `scripts/` (process → analyze), TypeScript MDP library with tests. MIT LICENSE.

## Sources
- SkillCorner Open Data: https://github.com/SkillCorner/opendata
- Delaney JA et al. (2018). Modelling the decrement in running intensity within professional soccer players. Science and Medicine in Football 2(2):86–92. doi:10.1080/24733938.2017.1383623
- Taberner M, Allen T, Cohen DD (2019). Progressing rehabilitation after injury: consider the 'control-chaos continuum'. Br J Sports Med 53(18):1132–1136. https://pmc.ncbi.nlm.nih.gov/articles/PMC6818668/
