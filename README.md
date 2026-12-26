# PeakReady

**Live site: https://boandme.github.io/peakready/**

Return-to-play targets from the hardest minutes of real football matches. PeakReady measures the most demanding
passages (peak 1–10-minute rates of distance, high-speed running, sprinting and accelerations) for every outfield
player in 20 A-League 2024/25 matches of SkillCorner open broadcast tracking, builds position norms, and checks an
uploaded rehab or training session against them.

Who it is for: physios and performance staff deciding when a footballer returning from injury has done enough
high-intensity running in training to face a match.

**Plan the next session** (`/plan`) turns a position and a drill length into the metres the drill must hold, a 90% bootstrap interval for that target (resampling players, not matches), and whether one session can show it, from each metric's within-player match-to-match variation. It lists where the numbers fail.

![Readiness check on a real substitute appearance](docs/screenshots/04-readiness-check.png)

```bash
npm install
npm run dev        # http://localhost:3000
npm test
```

- `scripts/process_tracking.py`, `scripts/analyze.py`: the data pipeline (Python + NumPy); outputs in `data/` and `public/data/`
- `lib/plan.ts`: next-session targets, bootstrap intervals and the one-session rule
- `lib/mdp.ts`: peak windows, CSV parsing and comparison (tested against the Python output)
- `app/api/check`: readiness check (`POST { group, csv }` or `{ group, v }`), `app/api/norms`
- Hosted on GitHub Pages: every push to `main` builds the static site, where the API handlers (`route.api.ts`) run in the browser. No environment variables.

Data: [SkillCorner Open Data](https://github.com/SkillCorner/opendata), MIT licence. Thanks to SkillCorner.
Code: MIT licence (see `LICENSE`).
