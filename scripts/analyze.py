"""
Build position norms for most demanding passages (MDP) and the validation numbers shown on the site.

Usage: python3 scripts/analyze.py <dir with m<id>.json from process_tracking.py> <SkillCorner physical aggregates csv>
Writes data/norms.json, data/validation.json, public/data/index.json, public/data/matches/<id>.json
"""
import json, glob, os, sys, csv, math, unicodedata
import numpy as np

HSR, SPR = 5.5, 7.0              # 19.8 km/h and 25.2 km/h
WINDOWS = [1, 2, 3, 4, 5, 6, 8, 10]  # minutes
GROUPS = ["Central Defender", "Full Back", "Midfield", "Wide Attacker", "Center Forward"]
MIN_FULL = 60                    # tracked minutes (about 80 played) to enter the norms
QS = [10, 25, 50, 75, 90]

COVER = 0.75                     # share of a window that must be tracked

def mdp(series, w, cover=None):
    """Peak rolling window (w minutes) per metric, inside periods only. Returns dict incl. detected share of the window."""
    W = w * 60
    best = {"dist": None, "hsr": None, "spr": None, "acc": None}
    det_at = {}
    for s in series:
        v = np.array(s["v"], float) / 10
        ok = v >= 0
        vv = np.where(ok, v, 0)
        if len(v) < W:
            continue
        acc = np.array(s["acc"], float)
        det = np.array(s["det"], float) / 10
        def roll(a):
            c = np.concatenate([[0], np.cumsum(a)])
            return c[W:] - c[:-W]
        n_ok = roll(ok.astype(float))
        valid = n_ok >= (cover or COVER) * W
        if not valid.any():
            continue
        scale = W / np.maximum(n_ok, 1)
        metrics = {
            "dist": roll(vv) * scale / w,
            "hsr": roll(np.where(vv >= HSR, vv, 0)) * scale / w,
            "spr": roll(np.where(vv >= SPR, vv, 0)) * scale / w,
            "acc": roll(acc) * scale / w,
        }
        dshare = roll(det) / W
        for k, m in metrics.items():
            m = np.where(valid, m, -1)
            i = int(np.argmax(m))
            if m[i] >= 0 and (best[k] is None or m[i] > best[k]):
                best[k] = float(m[i]); det_at[k] = float(dshare[i])
    return best, det_at

def totals(series):
    v = np.concatenate([np.array(s["v"], float) / 10 for s in series]) if series else np.array([])
    ok = v >= 0
    vv = v[ok]
    secs = ok.sum()
    return {
        "min": secs / 60, "dist": vv.sum(), "hsr": vv[vv >= HSR].sum(), "spr": vv[vv >= SPR].sum(),
        "acc": float(sum(sum(s["acc"]) for s in series)), "top": float(vv.max()) if len(vv) else 0,
        "det": float(np.concatenate([np.array(s["det"]) for s in series]).mean() / 10) if series else 0,
    }

def norm_name(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return " ".join(s.replace("-", " ").split())

def main(mdir, agg_csv):
    matches = [json.load(open(f)) for f in sorted(glob.glob(os.path.join(mdir, "m*.json")))]
    rows = []   # player-match rows
    os.makedirs("public/data/matches", exist_ok=True)
    index = []
    for m in matches:
        mi = {"id": m["id"], "date": m["date"], "home": m["home"], "away": m["away"], "score": m["score"], "players": []}
        for p in m["players"]:
            t = totals(p["series"])
            row = {"match": m["id"], "pid": p["id"], "name": p["name"], "short": p["short"], "team": p["team"], "group": p["group"],
                   "acr": p["acr"], **{f"tot_{k}": v for k, v in t.items()}}
            peaks = {}
            for w in WINDOWS:
                b, d = mdp(p["series"], w)
                for k, v in b.items():
                    row[f"{k}_{w}"] = v
                    peaks[f"{k}_{w}"] = None if v is None else round(v, 2)
                for k, v in d.items():
                    row[f"det_{k}_{w}"] = v
            rows.append(row)
            mi["players"].append({"id": p["id"], "short": p["short"], "name": p["name"], "team": p["team"], "group": p["group"], "acr": p["acr"],
                                  "minutes": round(p["minutes"] or 0, 1), "tracked": round(t["min"], 1), "dist": round(t["dist"]), "hsr": round(t["hsr"]), "spr": round(t["spr"]),
                                  "acc": int(t["acc"]), "top": round(t["top"] * 3.6, 1), "det": round(t["det"], 2), "peaks": peaks})
            # compact per-second file for the match explorer
        compact = [p | {"series": [{"period": s["period"], "start": s["start"], "v": s["v"], "det": s["det"],
                                    "acc": [i for i, a in enumerate(s["acc"]) if a]} for s in p["series"]]} for p in m["players"]]
        json.dump({k: m[k] for k in ["id", "date", "home", "away", "score"]} | {"players": compact},
                  open(f"public/data/matches/{m['id']}.json", "w"), separators=(",", ":"))
        index.append(mi)
    json.dump(index, open("public/data/index.json", "w"), separators=(",", ":"))

    full = [r for r in rows if r["group"] in GROUPS and r["tot_min"] >= MIN_FULL and all(r[f"{k}_{w}"] is not None for k in ["dist", "hsr", "spr", "acc"] for w in WINDOWS)]
    print("dropped for gaps:", sum(1 for r in rows if r["group"] in GROUPS and r["tot_min"] >= MIN_FULL) - len(full))
    norms = {"windows": WINDOWS, "thresholds": {"hsr_kmh": 19.8, "spr_kmh": 25.2}, "minMinutes": MIN_FULL, "groups": {}}
    for g in GROUPS + ["All outfield"]:
        rs = [r for r in full if g == "All outfield" or r["group"] == g]
        gd = {"n": len(rs), "players": len({r["pid"] for r in rs}), "metrics": {}}
        for k in ["dist", "hsr", "spr", "acc"]:
            gd["metrics"][k] = {str(w): {f"p{q}": round(float(np.percentile([r[f"{k}_{w}"] for r in rs if r[f"{k}_{w}"] is not None], q)), 2) for q in QS} for w in WINDOWS}
        tot = {}
        for k in ["dist", "hsr", "spr", "acc"]:
            per90 = [r[f"tot_{k}"] / r["tot_min"] * 90 for r in rs]
            tot[k] = {f"p{q}": round(float(np.percentile(per90, q)), 1) for q in QS}
        gd["per90"] = tot
        # power law for distance: m/min = a * t^b
        logs_t = np.log(WINDOWS)
        bs, as_ = [], []
        for r in rs:
            y = np.log([r[f"dist_{w}"] for w in WINDOWS])
            b, la = np.polyfit(logs_t, y, 1)
            bs.append(b); as_.append(math.exp(la))
        gd["powerlaw"] = {"a": round(float(np.median(as_)), 1), "b": round(float(np.median(bs)), 3)}
        norms["groups"][g] = gd
    os.makedirs("data", exist_ok=True)
    json.dump(norms, open("data/norms.json", "w"), indent=1)

    val = {"matches": len(matches), "playerMatches": len(rows), "outfieldFull": len(full), "players": len({r["pid"] for r in full})}
    # 1. detection coverage
    # tracked share (broadcast cuts, replays) and sensitivity of the norms to the coverage rule
    tracked = []
    for m in matches:
        for p in m["players"]:
            for s in p["series"]:
                v = np.array(s["v"]); tracked.append((v >= 0).mean())
    val["trackedShareMedian"] = round(float(np.median(tracked)), 3)
    strict = []
    for m in matches:
        for p in m["players"]:
            r = next((r for r in full if r["match"] == m["id"] and r["pid"] == p["id"]), None)
            if r is None:
                continue
            b, _ = mdp(p["series"], 3, cover=0.9)
            if b["dist"] and b["hsr"]:
                strict.append((b["dist"] / r["dist_3"], b["hsr"] / r["hsr_3"] if r["hsr_3"] else None))
    val["coverage90vs75"] = {"n": len(strict), "dist3Ratio": round(float(np.median([a for a, _ in strict])), 3),
                             "hsr3Ratio": round(float(np.median([b for _, b in strict if b])), 3)}
    val["detectedShareMedian"] = round(float(np.median([r["tot_det"] for r in full])), 3)
    val["detectedAtPeak3minHSR"] = round(float(np.median([r["det_hsr_3"] for r in full if "det_hsr_3" in r])), 3)
    # 2. power-law fit quality and leave-one-window-out
    r2s, ape = [], []
    for r in full:
        t = np.log(WINDOWS); y = np.log([r[f"dist_{w}"] for w in WINDOWS])
        b, a = np.polyfit(t, y, 1); pred = a + b * t
        r2s.append(1 - ((y - pred) ** 2).sum() / ((y - y.mean()) ** 2).sum())
        mask = np.array(WINDOWS) != 4
        b2, a2 = np.polyfit(t[mask], y[mask], 1)
        p4 = math.exp(a2 + b2 * math.log(4)); ape.append(abs(p4 - r["dist_4"]) / r["dist_4"])
    val["powerlawR2Median"] = round(float(np.median(r2s)), 3)
    val["powerlawR2P10"] = round(float(np.percentile(r2s, 10)), 3)
    val["predict4minMAPE"] = round(float(np.mean(ape)) * 100, 1)
    # 3. same player, different matches: within-player CV vs between-player spread
    rel = {}
    for k in ["dist_3", "hsr_3", "spr_1"]:
        within, between_vals = [], []
        by = {}
        for r in full:
            by.setdefault(r["pid"], []).append(r[k])
        means = []
        for pid, vals in by.items():
            vals = [v for v in vals if v is not None]
            if len(vals) >= 2 and np.mean(vals) > 0:
                within.append(np.std(vals, ddof=1) / np.mean(vals))
                means.append(np.mean(vals))
        rel[k] = {"players": len(within), "withinCV": round(float(np.median(within)) * 100, 1) if within else None,
                  "betweenCV": round(float(np.std(means, ddof=1) / np.mean(means)) * 100, 1) if len(means) > 2 else None}
    val["reliability"] = rel
    # 4. comparison with SkillCorner's own season aggregates (their processing, whole season)
    agg = list(csv.DictReader(open(agg_csv)))
    amap = {}
    for a in agg:
        amap[(norm_name(a["player_name"]), a["team_name"][:6].lower())] = a
        amap.setdefault((norm_name(a["player_short_name"]), "short"), a)
    by_player = {}
    for r in full:
        by_player.setdefault(r["pid"], []).append(r)
    pairs = {"dist": [], "hi": [], "spr": []}
    matched = 0
    for pid, rs in by_player.items():
        r0 = rs[0]
        a = None
        for (nm, tm), cand in amap.items():
            if tm == "short":
                continue
            if nm == norm_name(r0["name"]):
                a = cand; break
        if a is None:
            a = amap.get((norm_name(r0["short"] or ""), "short"))
        if a is None or float(a["minutes_full_all"] or 0) < 30:
            continue
        matched += 1
        mins = sum(r["tot_min"] for r in rs)
        am = float(a["minutes_full_all"])
        pairs["dist"].append((sum(r["tot_dist"] for r in rs) / mins, float(a["total_distance_full_all"]) / am))
        pairs["hi"].append((sum(r["tot_hsr"] for r in rs) / mins, float(a["hi_distance_full_all"]) / am))
        pairs["spr"].append((sum(r["tot_spr"] for r in rs) / mins, float(a["sprint_distance_full_all"]) / am))
    cmp = {"players": matched}
    for k, ps in pairs.items():
        x = np.array([p[0] for p in ps]); y = np.array([p[1] for p in ps])
        cmp[k] = {"r": round(float(np.corrcoef(x, y)[0, 1]), 3), "medianRatio": round(float(np.median(x / y)), 3)}
    val["vsSkillCornerSeason"] = cmp
    # 5. late-match decline: distance per minute, first 15 vs last 15 of regular time (full 90 players)
    dec = {}
    for g in GROUPS:
        ch = []
        for m in matches:
            for p in m["players"]:
                if p["group"] != g:
                    continue
                s1 = [s for s in p["series"] if s["period"] == 1]
                s2 = [s for s in p["series"] if s["period"] == 2]
                if not s1 or not s2 or s1[0]["start"] > 5 or len(s2[0]["v"]) < 45 * 60 or s2[0]["start"] > 5:
                    continue
                a = np.array(s1[0]["v"][:15 * 60], float) / 10; b = np.array(s2[0]["v"][30 * 60:45 * 60], float) / 10
                a, b = a[a >= 0], b[b >= 0]
                if len(a) > 600 and len(b) > 600:
                    ah = np.where(a >= HSR, a, 0).sum() / len(a) * 60; bh = np.where(b >= HSR, b, 0).sum() / len(b) * 60
                    ch.append((a.mean() * 60, b.mean() * 60, ah, bh))
        if ch:
            c = np.array(ch)
            dec[g] = {"n": len(ch), "first15": round(float(c[:, 0].mean()), 1), "last15": round(float(c[:, 1].mean()), 1),
                      "change": round(float((c[:, 1].mean() / c[:, 0].mean() - 1) * 100), 1),
                      "hsrFirst15": round(float(c[:, 2].mean()), 1), "hsrLast15": round(float(c[:, 3].mean()), 1)}
    val["lateDecline"] = dec
    # 6. how far above the per-90 average the worst minutes are (the point of the tool)
    ratios = {}
    for g in GROUPS:
        rs = [r for r in full if r["group"] == g]
        ratios[g] = {k: round(float(np.median([r[f"{k}_1"] / (r[f"tot_{k}"] / r["tot_min"]) for r in rs if r[f"tot_{k}"] > 0 and r[f"{k}_1"]])), 2) for k in ["dist", "hsr"]}
    val["peakToAverage1min"] = ratios
    # 7. extrapolated vs detected seconds: share of seconds at HSR
    det_hi, ext_hi = [0, 0], [0, 0]
    for m in matches:
        for p in m["players"]:
            if p["group"] not in GROUPS:
                continue
            for s in p["series"]:
                for v, d in zip(s["v"], s["det"]):
                    if v < 0:
                        continue
                    if d >= 8:
                        det_hi[0] += v >= 55; det_hi[1] += 1
                    elif d <= 2:
                        ext_hi[0] += v >= 55; ext_hi[1] += 1
    val["hsrShareDetected"] = round(det_hi[0] / det_hi[1] * 100, 2)
    val["hsrShareExtrapolated"] = round(ext_hi[0] / ext_hi[1] * 100, 2)
    json.dump(val, open("data/validation.json", "w"), indent=1)
    print(json.dumps(val, indent=1))
    for g in GROUPS:
        gd = norms["groups"][g]
        print(g, gd["n"], "dist3", gd["metrics"]["dist"]["3"], "hsr3", gd["metrics"]["hsr"]["3"], "per90", gd["per90"]["dist"]["p50"], gd["powerlaw"])

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
