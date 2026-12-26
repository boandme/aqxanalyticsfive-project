// Most demanding passages (MDP): the peak rolling-window rates of running, as in scripts/analyze.py.
// Input is a 1 Hz series of mean speed in m/s, with -1 (or NaN) for seconds that were not tracked.

export const HSR = 5.5;   // 19.8 km/h
export const SPR = 7.0;   // 25.2 km/h
export const WINDOWS = [1, 2, 3, 4, 5, 6, 8, 10];
export const COVER = 0.75; // share of a window that must be tracked
export type Metric = "dist" | "hsr" | "spr" | "acc";
export type Curve = Record<"dist" | "hsr" | "spr", (number | null)[]>; // per window, m/min
export type Peak = { value: number; start: number } | null;            // start second of the window

function prefix(a: number[]): Float64Array {
  const c = new Float64Array(a.length + 1);
  for (let i = 0; i < a.length; i++) c[i + 1] = c[i] + a[i];
  return c;
}

/** Peak rate (per minute) of `metric` over a rolling window of `w` minutes, plus where it starts. */
export function peak(v: number[], w: number, metric: "dist" | "hsr" | "spr", cover = COVER): Peak {
  const W = Math.round(w * 60);
  if (v.length < W) return null;
  const ok = v.map((x) => (x >= 0 && Number.isFinite(x) ? 1 : 0));
  const thr = metric === "hsr" ? HSR : metric === "spr" ? SPR : 0;
  const val = v.map((x, i) => (ok[i] && x >= thr ? x : 0));
  const co = prefix(ok), cv = prefix(val);
  let best: Peak = null;
  for (let i = 0; i + W <= v.length; i++) {
    const n = co[i + W] - co[i];
    if (n < cover * W) continue;
    const rate = ((cv[i + W] - cv[i]) * (W / n)) / w;
    if (!best || rate > best.value + 1e-9) best = { value: rate, start: i };
  }
  return best;
}

export function curve(v: number[], windows = WINDOWS, cover = COVER): Curve {
  const out: Curve = { dist: [], hsr: [], spr: [] };
  for (const w of windows) for (const m of ["dist", "hsr", "spr"] as const) {
    const p = peak(v, w, m, cover);
    out[m].push(p ? +p.value.toFixed(2) : null);
  }
  return out;
}

export function totals(v: number[]) {
  let secs = 0, dist = 0, hsr = 0, spr = 0, top = 0;
  for (const x of v) {
    if (!(x >= 0)) continue;
    secs++; dist += x; if (x >= HSR) hsr += x; if (x >= SPR) spr += x; if (x > top) top = x;
  }
  return { minutes: secs / 60, dist, hsr, spr, topKmh: top * 3.6 };
}

/** Power law m/min = a * t^b fitted by least squares in log-log space (Delaney et al. 2018). */
export function powerLaw(windows: number[], vals: (number | null)[]): { a: number; b: number; r2: number } | null {
  const pts = windows.map((w, i) => [Math.log(w), vals[i]] as const).filter(([, y]) => y !== null && (y as number) > 0).map(([x, y]) => [x, Math.log(y as number)]);
  if (pts.length < 3) return null;
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
  const b = sxy / sxx, a = Math.exp(my - b * mx);
  return { a, b, r2: syy > 0 ? (sxy * sxy) / (sxx * syy) : 1 };
}

// ---------- uploads ----------

export type ParsedSession = { v: number[]; hz: number; rows: number; unit: "m/s" | "km/h" | "xy"; warnings: string[] };

function parseTime(s: string): number {
  const t = s.trim();
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const m = t.match(/^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/);
  if (m) return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  const d = Date.parse(t);
  return Number.isFinite(d) ? d / 1000 : NaN;
}

/**
 * Parse a GPS / tracking export. Needs a time column (seconds, mm:ss, hh:mm:ss or ISO time) and either a speed
 * column (m/s or km/h; km/h is used when the header says so or speeds exceed 13) or x and y in metres.
 * Returns 1 Hz mean speeds with -1 for seconds without data.
 */
export function parseCsv(text: string): ParsedSession {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (lines.length < 3) throw new Error("The file needs a header row and at least two rows of data.");
  const sep = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : lines[0].includes("\t") ? "\t" : ",";
  const head = lines[0].split(sep).map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ""));
  const find = (re: RegExp) => head.findIndex((h) => re.test(h));
  // a whole-name match first, so "total_distance" or "team" is never taken for the time ("t")
  let ti = find(/^(?:t|time|timestamp|seconds|secs?|elapsed|time_s|t_s|time \(s\)|time\(s\))$/);
  if (ti < 0) ti = find(/\btime\b|^time|timestamp|elapsed|^seconds?\b/);
  const si = find(/speed|velocity|vel\b/);
  const xi = head.findIndex((h) => h === "x" || h === "x_m" || h === "pos_x");
  const yi = head.findIndex((h) => h === "y" || h === "y_m" || h === "pos_y");
  if (ti < 0) throw new Error("No time column found. Name it time, t, seconds or timestamp.");
  if (si < 0 && (xi < 0 || yi < 0)) throw new Error("No speed column (speed, velocity) and no x and y columns found.");
  const warnings: string[] = [];
  const rows: { t: number; s?: number; x?: number; y?: number }[] = [];
  for (const line of lines.slice(1)) {
    // semicolon files from European spreadsheets write decimals with a comma ("12,5")
    const c = line.split(sep).map((x) => { const v = x.trim().replace(/^"|"$/g, ""); return sep === ";" && /^-?\d+,\d+$/.test(v) ? v.replace(",", ".") : v; });
    const t = parseTime(c[ti] ?? "");
    if (!Number.isFinite(t)) continue;
    if (si >= 0) { const s = Number(c[si]); if (Number.isFinite(s)) rows.push({ t, s }); }
    else { const x = Number(c[xi]), y = Number(c[yi]); if (Number.isFinite(x) && Number.isFinite(y)) rows.push({ t, x, y }); }
  }
  if (rows.length < 2) throw new Error("Couldn't read any numeric rows.");
  rows.sort((a, b) => a.t - b.t);
  const t0 = rows[0].t;
  const dts = rows.slice(1).map((r, i) => r.t - rows[i].t).filter((d) => d > 0).sort((a, b) => a - b);
  const dt = dts[Math.floor(dts.length / 2)] ?? 1;
  const hz = 1 / dt;
  let unit: ParsedSession["unit"] = "xy";
  let speeds: { t: number; s: number }[];
  if (si >= 0) {
    const max = Math.max(...rows.map((r) => r.s!));
    const said = /km/.test(head[si]) ? "km/h" : /m\/s|mps|\bms\b|_ms$|m_s\b|per second/.test(head[si]) ? "m/s" : null;
    // no unit in the header: nobody runs faster than 11 m/s, and no session's typical moving speed is above 4.5 m/s (16 km/h)
    const moving = rows.map((r) => r.s!).filter((s) => s > 0.5).sort((a, b) => a - b);
    const mid = moving.length ? moving[Math.floor(moving.length / 2)] : 0;
    const kmh = said ? said === "km/h" : max > 11 || mid > 4.5;
    unit = kmh ? "km/h" : "m/s";
    if (!said) warnings.push(`The speed column doesn't say its unit, so it was read as ${unit} (fastest ${max.toFixed(1)}, typical moving ${mid.toFixed(1)}). If that's wrong, name the column speed_kmh or speed_ms.`);
    speeds = rows.map((r) => ({ t: r.t - t0, s: kmh ? r.s! / 3.6 : r.s! }));
  } else {
    speeds = [];
    for (let i = 1; i < rows.length; i++) {
      const d = rows[i].t - rows[i - 1].t;
      if (d <= 0 || d > 2) continue;
      speeds.push({ t: rows[i].t - t0, s: Math.hypot(rows[i].x! - rows[i - 1].x!, rows[i].y! - rows[i - 1].y!) / d });
    }
  }
  const n = Math.floor(speeds[speeds.length - 1].t) + 1;
  if (n > 6 * 3600) throw new Error("That session is longer than 6 hours; check the time column is in seconds.");
  const sum = new Float64Array(n), cnt = new Float64Array(n);
  let capped = 0, negative = 0;
  for (const { t, s } of speeds) {
    const i = Math.floor(t);
    let x = s;
    if (x > 11) { x = 11; capped++; }
    if (x < 0) { negative++; continue; }
    sum[i] += x; cnt[i]++;
  }
  if (capped) warnings.push(`${capped} samples were faster than 11 m/s (39.6 km/h) and were capped as likely errors.`);
  if (negative) warnings.push(`${negative} samples had a negative speed and were left out; check the speed column.`);
  if (hz < 1) warnings.push("Data is sampled slower than once a second; short peaks will be underestimated.");
  const v = Array.from(sum, (s, i) => (cnt[i] ? s / cnt[i] : -1));
  return { v, hz, rows: rows.length, unit, warnings };
}

// ---------- comparison with norms ----------

export type Pcts = { p10: number; p25: number; p50: number; p75: number; p90: number };
export type GroupNorms = { n: number; players: number; metrics: Record<Metric, Record<string, Pcts>>; per90: Record<Metric, Pcts>; powerlaw: { a: number; b: number } };
export type Norms = { windows: number[]; thresholds: { hsr_kmh: number; spr_kmh: number }; minMinutes: number; groups: Record<string, GroupNorms> };
export type Status = "worst-case" | "typical" | "below" | "n/a";
export type Row = { metric: "dist" | "hsr" | "spr"; window: number; value: number | null; p50: number; p90: number; status: Status; ofP90: number | null };

export function compare(c: Curve, g: GroupNorms, windows = WINDOWS): Row[] {
  const rows: Row[] = [];
  for (const m of ["dist", "hsr", "spr"] as const) {
    windows.forEach((w, i) => {
      const nm = g.metrics[m][String(w)];
      const value = c[m][i];
      const status: Status = value === null ? "n/a" : value >= nm.p90 ? "worst-case" : value >= nm.p50 ? "typical" : "below";
      rows.push({ metric: m, window: w, value, p50: nm.p50, p90: nm.p90, status, ofP90: value === null || nm.p90 <= 0 ? null : value / nm.p90 });
    });
  }
  return rows;
}

export const METRIC_LABEL: Record<Metric, string> = {
  dist: "Total distance", hsr: "High-speed running (>19.8 km/h)", spr: "Sprinting (>25.2 km/h)", acc: "Accelerations (>3 m/s²)",
};
export const METRIC_UNIT: Record<Metric, string> = { dist: "m/min", hsr: "m/min", spr: "m/min", acc: "per min" };

/** Share of worst case as a whole percent. Never shows 100% unless worst case was actually reached (204.4 of 204.5 → 99%). */
export function pctOfWorst(ofP90: number): number {
  const p = Math.round(ofP90 * 100);
  return ofP90 < 1 ? Math.min(99, p) : p;
}
