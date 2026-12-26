import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { peak, curve, totals, powerLaw, parseCsv, compare, WINDOWS, type Norms } from "@/lib/mdp";

const norms = JSON.parse(readFileSync("data/norms.json", "utf8")) as Norms;

describe("peak windows", () => {
  it("constant running gives the same rate in every window", () => {
    const v = Array(900).fill(4);
    expect(peak(v, 1, "dist")!.value).toBeCloseTo(240);
    expect(peak(v, 10, "dist")!.value).toBeCloseTo(240);
    expect(peak(v, 3, "hsr")!.value).toBe(0);
  });
  it("finds a burst and where it starts", () => {
    const v = Array(1200).fill(2);
    for (let i = 600; i < 630; i++) v[i] = 7.5; // 30 s sprint
    const p = peak(v, 1, "spr")!;
    expect(p.value).toBeCloseTo(7.5 * 30);
    expect(p.start).toBeLessThanOrEqual(600);
    expect(p.start + 60).toBeGreaterThanOrEqual(630);
    expect(peak(v, 1, "hsr")!.value).toBeCloseTo(225);
    expect(peak(v, 1, "dist")!.value).toBeCloseTo(7.5 * 30 + 2 * 30);
  });
  it("a window twice as long can never have a higher peak rate", () => {
    const v = Array.from({ length: 3600 }, (_, i) => 2 + 3 * Math.max(0, Math.sin(i / 40)) ** 8);
    const c = curve(v);
    const at = (w: number) => c.dist[WINDOWS.indexOf(w)]!;
    for (const [a, b] of [[1, 2], [2, 4], [4, 8], [5, 10], [3, 6]]) expect(at(b)).toBeLessThanOrEqual(at(a) + 1e-9);
  });
  it("skips windows that are mostly untracked and scales partly tracked ones", () => {
    const v = Array(600).fill(3);
    for (let i = 0; i < 300; i++) v[i] = -1;
    expect(peak(v, 10, "dist")).toBeNull();
    const w = Array(60).fill(3); for (let i = 0; i < 10; i++) w[i] = -1;
    expect(peak(w, 1, "dist")!.value).toBeCloseTo(180);
  });
  it("sums totals", () => {
    const t = totals([1, 6, 8, -1, 2]);
    expect(t.minutes).toBeCloseTo(4 / 60); expect(t.dist).toBe(17); expect(t.hsr).toBe(14); expect(t.spr).toBe(8);
    expect(t.topKmh).toBeCloseTo(28.8);
  });
  it("fits a power law exactly when the data is one", () => {
    const vals = WINDOWS.map((w) => 200 * w ** -0.15);
    const f = powerLaw(WINDOWS, vals)!;
    expect(f.a).toBeCloseTo(200); expect(f.b).toBeCloseTo(-0.15); expect(f.r2).toBeCloseTo(1);
  });
});

describe("matches the Python pipeline", () => {
  const idx = JSON.parse(readFileSync("public/data/index.json", "utf8"));
  const m = idx[0];
  const data = JSON.parse(readFileSync(`public/data/matches/${m.id}.json`, "utf8"));
  const players = data.players.filter((p: { series: unknown[] }) => p.series.length).slice(0, 8);
  it.each(players.map((p: { short: string }) => [p.short, p]))("%s: same 1/3/5-minute peaks", (_n, p) => {
    const pl = p as { id: number; series: { v: number[] }[] };
    const summary = m.players.find((x: { id: number }) => x.id === pl.id);
    for (const w of [1, 3, 5]) for (const k of ["dist", "hsr"] as const) {
      const per = pl.series.map((s) => peak(s.v.map((x) => (x < 0 ? -1 : x / 10)), w, k)).filter(Boolean).map((x) => x!.value);
      const ts = per.length ? Math.max(...per) : null;
      const py = summary.peaks[`${k}_${w}`];
      if (py === null) expect(ts).toBeNull(); else expect(ts!).toBeCloseTo(py, 1);
    }
  });
});

describe("CSV upload", () => {
  it("reads 10 Hz speed in m/s", () => {
    const rows = ["time,speed"]; for (let i = 0; i < 1200; i++) rows.push(`${(i / 10).toFixed(1)},${i >= 600 && i < 900 ? 6 : 3}`);
    const s = parseCsv(rows.join("\n"));
    expect(s.unit).toBe("m/s"); expect(s.hz).toBeCloseTo(10); expect(s.v.length).toBe(120);
    expect(s.v[0]).toBeCloseTo(3); expect(s.v[70]).toBeCloseTo(6);
  });
  it("detects km/h and mm:ss times, semicolons", () => {
    const rows = ["Time;Speed (km/h)"]; for (let i = 0; i < 130; i++) rows.push(`${Math.floor(i / 60)}:${String(i % 60).padStart(2, "0")};${i < 65 ? 18 : 27}`);
    const s = parseCsv(rows.join("\n"));
    expect(s.unit).toBe("km/h"); expect(s.v[10]).toBeCloseTo(5); expect(s.v[100]).toBeCloseTo(7.5);
  });
  it("derives speed from x/y", () => {
    const rows = ["t,x,y"]; for (let i = 0; i <= 100; i++) rows.push(`${i},${i * 3},${i * 4}`);
    const s = parseCsv(rows.join("\n"));
    expect(s.unit).toBe("xy"); expect(s.v[50]).toBeCloseTo(5);
  });
  it("caps impossible speeds and warns", () => {
    const s = parseCsv("time,speed\n0,3\n1,30\n2,3\n3,3");
    expect(s.unit).toBe("km/h"); // 30 > 13 → treated as km/h, so 30 km/h is fine
    const t = parseCsv("time,speed (m/s)\n0,3\n1,12.5\n2,3\n3,3");
    expect(t.warnings[0]).toMatch(/capped/);
  });
  it("explains missing columns", () => {
    expect(() => parseCsv("a,b\n1,2\n3,4")).toThrow(/time column/);
    expect(() => parseCsv("time,heart\n1,2\n3,4")).toThrow(/speed/);
  });
});

describe("comparison with position norms", () => {
  it("labels below, typical and worst case", () => {
    const g = norms.groups["Full Back"];
    const mk = (f: number) => ({ dist: WINDOWS.map((w) => g.metrics.dist[String(w)].p90 * f), hsr: WINDOWS.map((w) => g.metrics.hsr[String(w)].p50 * f), spr: WINDOWS.map(() => null) });
    const r = compare(mk(1.01), g);
    expect(r.filter((x) => x.metric === "dist").every((x) => x.status === "worst-case")).toBe(true);
    expect(r.filter((x) => x.metric === "hsr").every((x) => x.status === "typical" || x.status === "worst-case")).toBe(true);
    expect(r.filter((x) => x.metric === "spr").every((x) => x.status === "n/a")).toBe(true);
    expect(compare(mk(0.5), g).filter((x) => x.metric === "dist").every((x) => x.status === "below")).toBe(true);
  });
  it("norms are ordered and plausible", () => {
    for (const [name, g] of Object.entries(norms.groups)) {
      expect(g.n).toBeGreaterThan(20);
      for (const w of WINDOWS) {
        const d = g.metrics.dist[String(w)];
        expect(d.p10).toBeLessThanOrEqual(d.p50); expect(d.p50).toBeLessThanOrEqual(d.p90);
        expect(d.p50).toBeGreaterThan(90); expect(d.p50).toBeLessThan(260);
      }
      expect(g.powerlaw.b, name).toBeLessThan(0);
    }
  });
});

import { buildReport } from "@/lib/report";
describe("report", () => {
  const g = norms.groups["Midfield"];
  it("names the biggest gap in plain words", () => {
    const v = Array(1500).fill(3); // steady jog, no high-speed running
    const r = buildReport(v, g, "Midfield");
    expect(r.headline).toMatch(/^Biggest gap: the \d+-minute peak of (high-speed running|sprinting) was 0\.0 m\/min, 0% of the midfield worst case/);
    expect(r.counts.below).toBeGreaterThan(0);
    expect(r.next).toMatch(/^What to work on: a \d+-minute block of (high-speed running|sprinting) at about \d+\.\d m\/min \(this session: 0\.0\)/);
  });
  it("says when a session is too short", () => {
    const r = buildReport(Array(30).fill(4), g, "Midfield");
    expect(r.headline).toMatch(/Not enough tracked data/);
    expect(r.next).toBeNull();
    expect(r.notes[0]).toMatch(/shorter than 10 minutes/);
  });
});

describe("pctOfWorst", () => {
  it("does not round a near miss up to 100%", async () => {
    const { pctOfWorst } = await import("@/lib/mdp");
    expect(pctOfWorst(204.4 / 204.5)).toBe(99);
    expect(pctOfWorst(1)).toBe(100);
    expect(pctOfWorst(0.894)).toBe(89);
  });
});

describe("negative speeds", () => {
  it("are left out with a warning instead of silently", () => {
    const csv = "time,speed\n" + Array.from({ length: 120 }, (_, i) => `${i},${i % 10 === 0 ? -2 : 4}`).join("\n");
    const s = parseCsv(csv);
    expect(s.warnings.some((w) => /12 samples had a negative speed/.test(w))).toBe(true);
  });
});

describe("uploads from other locales and without units", () => {
  it("reads semicolons with decimal commas", () => {
    const rows = ["time;speed_kmh", ...Array.from({ length: 60 }, (_, i) => `${i};${i % 10 === 0 ? "25,2" : "7,2"}`)];
    const s = parseCsv(rows.join("\n"));
    expect(s.unit).toBe("km/h");
    expect(s.v[0]).toBeCloseTo(7, 1);
    expect(s.v[1]).toBeCloseTo(2, 1);
  });
  it("a slow rehab jog in km/h with no unit is not read as m/s", () => {
    const rows = ["time,speed", ...Array.from({ length: 120 }, (_, i) => `${i},${i % 30 < 20 ? 8 : 10.5}`)];
    const s = parseCsv(rows.join("\n"));
    expect(s.unit).toBe("km/h");
    expect(s.warnings.join(" ")).toMatch(/doesn't say its unit/);
  });
  it("a session in m/s with no unit stays m/s", () => {
    const rows = ["time,speed", ...Array.from({ length: 120 }, (_, i) => `${i},${i % 30 < 25 ? 2 : 7.5}`)];
    expect(parseCsv(rows.join("\n")).unit).toBe("m/s");
  });
});

describe("the app's own sample file", () => {
  it("speed_m_s is read as m/s without a unit warning", () => {
    const rows = ["time_s,speed_m_s", ...Array.from({ length: 60 }, (_, i) => `${i},${(i % 7) + 0.5}`)];
    const s = parseCsv(rows.join("\n"));
    expect(s.unit).toBe("m/s");
    expect(s.warnings).toEqual([]);
  });
});

describe("upload: which column is time", () => {
  it("never takes a column that only starts with t (total_distance, team) for the time", () => {
    const body = (f: (i: number) => string) => Array.from({ length: 300 }, (_, i) => f(i)).join("\n");
    const a = parseCsv("total_distance,time,speed_ms\n" + body((i) => `${i * 3},${i},4`));
    expect(a.v.length).toBe(300);
    expect(a.hz).toBe(1);
    const b = parseCsv("team,timestamp,velocity\n" + body((i) => `A,${i},3`));
    expect(b.v.length).toBe(300);
    const c = parseCsv("Player,Elapsed Time,Velocity\n" + body((i) => `P,${i},3`));
    expect(c.v.length).toBe(300);
  });
});

