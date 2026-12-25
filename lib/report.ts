import { compare, curve, pctOfWorst, totals, powerLaw, WINDOWS, type GroupNorms, type Row } from "./mdp";

export type Report = {
  minutes: number; curve: ReturnType<typeof curve>; rows: Row[]; totals: ReturnType<typeof totals>;
  counts: { worst: number; typical: number; below: number; na: number };
  gaps: { metric: "dist" | "hsr" | "spr"; window: number; value: number; p90: number; pct: number }[];
  fit: { a: number; b: number; r2: number } | null; headline: string; next: string | null; notes: string[];
};

const NAME = { dist: "total distance", hsr: "high-speed running", spr: "sprinting" } as const;

export function buildReport(v: number[], g: GroupNorms, group: string): Report {
  const c = curve(v);
  const rows = compare(c, g);
  const t = totals(v);
  const counts = { worst: 0, typical: 0, below: 0, na: 0 };
  for (const r of rows) counts[r.status === "worst-case" ? "worst" : r.status === "typical" ? "typical" : r.status === "below" ? "below" : "na"]++;
  const gaps = (["dist", "hsr", "spr"] as const).map((m) => {
    const rs = rows.filter((r) => r.metric === m && r.value !== null);
    if (!rs.length) return null;
    const worst = rs.reduce((a, b) => ((a.ofP90 ?? 9) <= (b.ofP90 ?? 9) ? a : b));
    return { metric: m, window: worst.window, value: worst.value!, p90: worst.p90, pct: pctOfWorst(worst.ofP90 ?? 0) };
  }).filter((x): x is NonNullable<typeof x> => !!x);
  const notes: string[] = [];
  if (t.minutes < 10) notes.push("This session is shorter than 10 minutes, so the 10-minute window can't be checked.");
  const judged = rows.length - counts.na;
  let headline: string;
  let next: string | null = null;
  if (!judged) headline = "Not enough tracked data to compare. A session needs at least one full minute of speeds.";
  else if (counts.worst === judged) {
    headline = `This session reached the ${group.toLowerCase()} worst case in every window and metric it covers.`;
    next = "On these numbers the player has met match worst case in training. Whether they play is the medical team's decision.";
  }
  else {
    const g0 = [...gaps].sort((a, b) => a.pct - b.pct)[0];
    headline = `Biggest gap: the ${g0.window}-minute peak of ${NAME[g0.metric]} was ${g0.value.toFixed(1)} m/min, ${g0.pct}% of the ${group.toLowerCase()} worst case (${g0.p90.toFixed(1)}).`;
    next = `What to work on: a ${g0.window}-minute block of ${NAME[g0.metric]} at about ${g0.p90.toFixed(1)} m/min (this session: ${g0.value.toFixed(1)}), then check again before full-match minutes.`;
  }
  return { minutes: t.minutes, curve: c, rows, totals: t, counts, gaps, fit: powerLaw(WINDOWS, c.dist), headline, next, notes };
}
