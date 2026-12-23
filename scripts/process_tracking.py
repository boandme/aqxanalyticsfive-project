"""
Turn SkillCorner open broadcast tracking (10 Hz, A-League 2024/25) into compact 1 Hz speed series per player.

Usage: python3 scripts/process_tracking.py <tracking.jsonl> <match.json> <out.json>

Speed: positions are smoothed with a centred 0.5 s moving average within each continuous run of frames,
differentiated at 10 Hz, smoothed again over 0.5 s and capped at 11 m/s (faster is a tracking artefact).
Each second stores mean speed (m/s x 10, integer) and how many of its 10 frames were detected by the camera
(the rest are SkillCorner's extrapolated positions for off-screen players).
Accelerations: an effort starts when smoothed acceleration exceeds 3 m/s^2 for at least 0.5 s.
"""
import json, sys
import numpy as np

FPS = 10
CAP = 11.0

def movavg(a, k):
    if len(a) < k:
        return a.copy()
    kern = np.ones(k) / k
    pad = k // 2
    ap = np.pad(a, (pad, k - 1 - pad), mode="edge")
    return np.convolve(ap, kern, mode="valid")

def runs(frames):
    """Split sorted frame numbers into runs of consecutive frames."""
    if len(frames) == 0:
        return []
    cut = np.where(np.diff(frames) != 1)[0] + 1
    return np.split(np.arange(len(frames)), cut)

def main(trk, mjson, out):
    meta = json.load(open(mjson))
    per = {}   # player_id -> {period -> lists}
    period_start = {}
    with open(trk) as f:
        for line in f:
            d = json.loads(line)
            p = d.get("period")
            if p is None or not d["player_data"]:
                continue
            fr = d["frame"]
            period_start.setdefault(p, fr)
            for pl in d["player_data"]:
                if pl["x"] is None:
                    continue
                q = per.setdefault(pl["player_id"], {}).setdefault(p, ([], [], [], []))
                q[0].append(fr); q[1].append(pl["x"]); q[2].append(pl["y"]); q[3].append(1 if pl["is_detected"] else 0)
    players_meta = {}
    for pm in meta["players"]:
        players_meta[pm["id"]] = pm
        players_meta.setdefault(pm.get("trackable_object"), pm)
    teams = {meta["home_team"]["id"]: meta["home_team"]["short_name"], meta["away_team"]["id"]: meta["away_team"]["short_name"]}
    out_players = []
    for pid, periods in per.items():
        pm = players_meta.get(pid)
        if pm is None:
            continue
        role = pm.get("player_role") or {}
        series = []
        for p in sorted(periods):
            fr, xs, ys, det = (np.array(v) for v in periods[p])
            order = np.argsort(fr)
            fr, xs, ys, det = fr[order], xs[order].astype(float), ys[order].astype(float), det[order]
            spd = np.full(len(fr), np.nan)
            acc = np.zeros(len(fr))
            for idx in runs(fr):
                if len(idx) < 6:
                    continue
                x = movavg(xs[idx], 5); y = movavg(ys[idx], 5)
                v = np.hypot(np.gradient(x), np.gradient(y)) * FPS
                v = np.minimum(movavg(v, 5), CAP)
                spd[idx] = v
                acc[idx] = movavg(np.gradient(v) * FPS, 5)
            # accel efforts: >3 m/s^2 for >= 5 frames
            hi = acc > 3.0
            starts = np.zeros(len(fr), dtype=int)
            i = 0
            while i < len(hi):
                if hi[i]:
                    j = i
                    while j < len(hi) and hi[j]:
                        j += 1
                    if j - i >= 5:
                        starts[i] = 1
                    i = j
                else:
                    i += 1
            # bin to seconds relative to the period's first frame
            p0 = period_start[p]
            sec = (fr - p0) // FPS
            n = int(sec.max()) + 1
            s_sum = np.zeros(n); s_cnt = np.zeros(n); d_cnt = np.zeros(n); a_cnt = np.zeros(n)
            ok = ~np.isnan(spd)
            np.add.at(s_sum, sec[ok], spd[ok]); np.add.at(s_cnt, sec[ok], 1)
            np.add.at(d_cnt, sec, det); np.add.at(a_cnt, sec, starts)
            first = int(sec.min())
            v1 = np.where(s_cnt >= 5, s_sum / np.maximum(s_cnt, 1), -1)
            v1 = v1[first:]
            series.append({
                "period": int(p), "start": first,
                "v": [int(round(x * 10)) if x >= 0 else -1 for x in v1],
                "det": [int(x) for x in d_cnt[first:]],
                "acc": [int(x) for x in a_cnt[first:]],
            })
        out_players.append({
            "id": int(pm["id"]), "name": f'{pm.get("first_name","").strip()} {pm.get("last_name","").strip()}'.strip(),
            "short": pm.get("short_name"), "team": teams.get(pm.get("team_id"), ""), "teamId": pm.get("team_id"),
            "position": role.get("name"), "group": role.get("position_group"), "acr": role.get("acronym"),
            "minutes": (pm.get("playing_time") or {}).get("total", {}) and pm["playing_time"]["total"].get("minutes_played"),
            "injured": bool(pm.get("injured")), "birthday": pm.get("birthday"),
            "series": series,
        })
    res = {
        "id": meta["id"], "date": meta["date_time"], "home": meta["home_team"]["short_name"], "away": meta["away_team"]["short_name"],
        "score": [meta["home_team_score"], meta["away_team_score"]], "players": out_players,
    }
    json.dump(res, open(out, "w"), separators=(",", ":"))

if __name__ == "__main__":
    main(*sys.argv[1:4])
