# Project name
PeakReady

# Tagline
Return-to-play targets from the hardest minutes of real football matches: position norms from 20 A-League matches of open tracking data, and a check that shows exactly where a rehab session falls short.

# About the project

## Inspiration
The last hurdle in a footballer's return from injury is the question "can they cope with a match?" Coaches and physios usually answer it with averages: how far a full back runs per 90 minutes, how much of it at high speed. But injuries tend to happen in the hardest stretches of a match, not the average ones. The return-to-sport framework I kept coming back to, Taberner, Allen and Cohen's "control-chaos continuum" (BJSM, 2019), ends rehab with drills "designed to test worst-case scenarios (high speed/high chaos)" and progressive sprint exposure "based on the player's relative match demands."

How hard is the worst case? Once I measured it, the answer surprised me. In 20 A-League matches, a typical player's hardest single minute had **6 to 10 times their match-average rate of high-speed running** (median by position) and 1.6 to 1.7 times their average distance per minute. A rehab session built around match averages can leave a player well short of those minutes. Delaney et al. (2018) showed these peak intensities fall with window length as a power law, so they can be turned into targets for any drill length. Clubs with expensive tracking contracts can do this. I wanted anyone, from a semi-pro physio to a college strength coach, to be able to.

## What it does
PeakReady has four parts:

1. **Position demands.** For five outfield positions and windows from 1 to 10 minutes, the peak rate of total distance, high-speed running (>19.8 km/h), sprinting (>25.2 km/h) and accelerations (>3 m/s²) in the hardest window of each match. Each chart shows the typical peak (median), the middle half of player-matches and the **worst case (90th percentile)**, with a targets table and the multiple of the match average. Example: a wide attacker's worst-case 3-minute high-speed running is 51.9 m/min, against a match average of 13.4 m/min.
2. **Readiness check.** A physio uploads a GPS or tracking export from a rehab or conditioning session (CSV with time and speed in m/s or km/h, or time with x/y, at any sampling rate) and picks the position. The app finds the session's own hardest windows and compares each one, for each metric and window, with the position's typical and worst-case peaks. The headline names the biggest gap in plain words, for example "*the 5-minute peak of sprinting was 6.0 m/min, 39% of the midfield worst case (15.6)*." Real substitute appearances from the data are built in as examples, any player can be sent over from the explorer, and the results download as a CSV or print for the medical team.
3. **Match explorer.** For every outfield player in the 20 matches: speed through the match with the high-speed and sprint thresholds, the hardest 1-minute and 5-minute windows highlighted, a strip showing when the camera actually saw the player, and where their peaks fall in the position's distribution.
4. **Method and validation.** Every number the pipeline produces, including where it does badly.

## Actionable impact
- **Drill design:** a coach planning a 4-minute conditioning game for a returning full back gets a concrete target: at worst case, 42.9 m/min of high-speed running and 167 m/min of total distance over 4 minutes (typical peaks 32.6 and 154). The table covers every window from 1 to 10 minutes and every position.
- **Return-to-play sign-off:** a session's report says which windows and metrics have reached match worst case and which haven't, by how much, so the last rehab weeks can target the gap, such as sprint exposure over 5 minutes, instead of adding more total distance.
- **Late-match exposure:** distance per minute in the last 15 minutes of regular time was 11–18% lower than in the first 15, depending on position. Returning players should hit worst-case targets late in a long session, not only when fresh.
- **Honest ranges:** the same player's 1-minute sprint peak varied 28.5% from match to match. Targets should be set from position ranges, not one match.

## How we built it
- **Data:** SkillCorner Open Data (MIT licence): broadcast tracking at 10 Hz for 20 A-League 2024/25 matches, plus SkillCorner's season physical aggregates for 407 players, which I used as an independent check.
- **Processing (Python, NumPy):** positions smoothed with a 0.5 s moving average inside each continuous run of frames, differentiated, smoothed again and capped at 11 m/s, then stored as 1-second mean speeds with the number of on-camera frames for each second. Accelerations count when above 3 m/s² for at least 0.5 s.
- **Most demanding passages:** a window of 1–10 minutes slides second by second through each half. Broadcasts cut away for replays, so the median player is tracked for 76% of their time on the pitch. A window counts only if 75% of its seconds are tracked, and its rate is taken over those seconds.
- **Norms:** 277 outfield player-matches with at least 60 tracked minutes (about 80 played), from 148 players. Percentiles by position and window, and per-match power-law fits.
- **Web app:** Next.js (App Router, TypeScript) and Tailwind with hand-built SVG charts (hover tooltips, direct labels, a table beside every chart). `/api/check` parses the upload and computes the report; `/api/norms` serves the norms. The live site is a static build on GitHub Pages that runs the API handlers in the browser, so an uploaded session never leaves the device. The TypeScript peak-window code is tested against the Python pipeline's output to 0.1 m/min on real players.
- **Tests:** 23 Vitest tests: peak windows on known signals, coverage rules, a check that doubling a window can never raise its peak, totals, power-law recovery, CSV parsing (10 Hz m/s, km/h with mm:ss times and semicolons, x/y positions, capped speeds, helpful errors), status labels, plain-language report headlines, and the cross-language match.

## Validation (real numbers, including the weak spots)
- **Against SkillCorner's own processing:** for 147 players, our distance per minute correlates r = 0.80 with SkillCorner's season aggregates (high-speed r = 0.74, sprint r = 0.72). Our totals run 9% (distance) and 26% (high-speed) higher, likely because we take rates over tracked seconds, smooth differently and use 19.8 rather than 20 km/h. Absolute values are specific to this pipeline.
- **Power law:** median R² = 0.945 per player-match (10th percentile 0.88). Leaving out the 4-minute window and predicting it from the others misses by 2.8% on average.
- **Reliability:** the same player across matches varies 3.7% in 3-minute distance peak (vs 8.6% between players) and 13.2% in 3-minute high-speed peak (vs 24.6%). The 1-minute sprint peak is the weak one: 28.5% within players vs 34.6% between.
- **Where it does badly:** the median player is on camera for only 45% of frames; extrapolated seconds are at high speed far less often (0.79%) than on-camera seconds (4.09%), so high-speed peaks may be underestimated. Requiring 90% instead of 75% coverage lowers the median 3-minute high-speed peak by 18%. Wide attackers (30) and centre forwards (34) have small samples. There are no injury records, so PeakReady makes no injury-risk predictions.

## Challenges we ran into
- **Replays and close-ups.** About a quarter of each player's seconds have no tracking at all, because the broadcast cut away. My first version required 90% coverage per window and silently dropped 146 of the longest player-matches from the norms. I switched to a 75% rule with rates over tracked seconds, and I report how much the choice moves the numbers rather than hiding it.
- **"Minutes" means two things.** Tracked minutes are about 76% of minutes played. I caught the app mixing them up when no player in the example list had more than 81 "minutes" in a match. Now the pipeline stores both, and every label says which one it uses.
- **A test that was wrong.** I assumed a longer window's peak can never exceed a shorter one's. A periodic test signal proved me wrong (a 5-minute window can catch two bursts that a 4-minute window can't). What does hold is that doubling the window can't raise the peak, and that's what the test checks now.
- **GPS versus broadcast tracking.** I can't make a physio's GPS and a TV-camera tracker agree, so the app says so beside every result and suggests a player's own pre-injury data when it exists.

## Accomplishments that we're proud of
- Turning open broadcast tracking into return-to-play targets for every position and drill length, with uncertainty shown everywhere.
- A readiness check that accepts a messy real-world CSV and says in one sentence what to train next.
- Validating against an independent source and publishing the weak spots alongside the strengths.

## What I learned
I learned how much the average hides: the hardest minute is a different kind of exercise from the average minute. I also learned how many choices sit between raw tracking and a "metres per minute" number: smoothing, thresholds, coverage rules, and what to do with off-camera frames. Each choice moved results by several percent, so reporting the sensitivity mattered as much as the result.

## What's next
- Add more leagues and the women's game as more open tracking appears.
- Speed thresholds relative to each player's own top speed, as many clubs use.
- A field test with physios: upload real rehab GPS sessions alongside the same players' match GPS to calibrate the GPS-to-broadcast difference.
- Tracking a player's sessions over a whole rehab block, so progress toward each target shows week by week.

# Data sources and licence
- SkillCorner Open Data, MIT licence: https://github.com/SkillCorner/opendata (tracking, match metadata and season physical aggregates). Thanks to SkillCorner for releasing it.
- PeakReady code: MIT licence (LICENSE file in the repository).

# References
1. Delaney JA, Thornton HR, Rowell AE, Dascombe BJ, Aughey RJ, Duthie GM (2018). Modelling the decrement in running intensity within professional soccer players. Science and Medicine in Football 2(2):86–92. https://doi.org/10.1080/24733938.2017.1383623
2. Taberner M, Allen T, Cohen DD (2019). Progressing rehabilitation after injury: consider the "control-chaos continuum". British Journal of Sports Medicine 53(18):1132–1136. https://pmc.ncbi.nlm.nih.gov/articles/PMC6818668/
3. SkillCorner Open Data. https://github.com/SkillCorner/opendata

# Built with
Python, NumPy, Next.js, React, TypeScript, Tailwind CSS, SVG, Vitest, Playwright, GitHub Pages, SkillCorner Open Data

# Links
- GitHub: https://github.com/boandme/aqxanalyticsfive-project
- Website: https://boandme.github.io/aqxanalyticsfive-project/
