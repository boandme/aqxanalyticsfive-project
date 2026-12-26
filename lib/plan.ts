import type { Metric } from "./mdp";

/**
 * Next-session targets with their uncertainty. The worst-case target is the 90th percentile of the hardest
 * window across player-matches; its interval comes from a bootstrap that resamples players (not matches),
 * because one player's matches are alike and would otherwise make the target look more certain than it is.
 */
export type IndexPlayer = { id: number; group: string; tracked: number; peaks: Record<string, number | null> };
export type IndexMatch = { id: number; players: IndexPlayer[] };

export const WINDOWS = [1, 2, 3, 4, 5, 6, 8, 10];
export const METRICS: Metric[] = ["dist", "hsr", "spr", "acc"];
const MIN_TRACKED = 60;

/** numpy.percentile's default (linear interpolation between order statistics). */
export function percentile(values: number[], q: number): number {
  const s = [...values].sort((a, b) => a - b);
  if (!s.length) return NaN;
  const pos = ((s.length - 1) * q) / 100;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

/** Small deterministic generator, so the interval on the page is the same on every visit. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Player-match rows that enter the norms: the position (or all outfield), 60+ tracked minutes, every peak present. */
export function rows(index: IndexMatch[], group: string) {
  const out: { pid: number; peaks: Record<string, number> }[] = [];
  const outfield = ["Central Defender", "Full Back", "Midfield", "Wide Attacker", "Center Forward"];
  for (const m of index)
    for (const p of m.players) {
      if (!(group === "All outfield" ? outfield.includes(p.group) : p.group === group)) continue;
      if (p.tracked < MIN_TRACKED) continue;
      if (!METRICS.every((k) => WINDOWS.every((w) => typeof p.peaks[`${k}_${w}`] === "number"))) continue;
      out.push({ pid: p.id, peaks: p.peaks as Record<string, number> });
    }
  return out;
}

export interface Target {
  p50: number;
  p90: number;
  /** 90% bootstrap interval of the worst-case target */
  lo: number;
  hi: number;
  n: number;
  players: number;
}

export function target(index: IndexMatch[], group: string, metric: Metric, w: number, B = 1000, seed = 7): Target {
  const rs = rows(index, group);
  const key = `${metric}_${w}`;
  const byPlayer = new Map<number, number[]>();
  for (const r of rs) byPlayer.set(r.pid, [...(byPlayer.get(r.pid) ?? []), r.peaks[key]]);
  const players = [...byPlayer.values()];
  const all = rs.map((r) => r.peaks[key]);
  const rand = rng(seed + w * 31 + metric.length * 7);
  const boots: number[] = [];
  for (let b = 0; b < B; b++) {
    const sample: number[] = [];
    for (let i = 0; i < players.length; i++) sample.push(...players[Math.floor(rand() * players.length)]);
    boots.push(percentile(sample, 90));
  }
  return { p50: percentile(all, 50), p90: percentile(all, 90), lo: percentile(boots, 5), hi: percentile(boots, 95), n: rs.length, players: players.length };
}

/**
 * How far one session can be trusted, from the within-player match-to-match variation (CV%) measured for
 * PeakReady's own data: distance over 3 minutes 3.7%, high-speed running over 3 minutes 13.2%, sprinting over
 * 1 minute 28.5%. Accelerations were not measured; they are rare events and the least steady.
 */
export type Trust = { cv: number | null; verdict: "one" | "two" | "guide"; text: string };
export function trust(metric: Metric, reliability: Record<string, { withinCV: number }>): Trust {
  const cv = metric === "dist" ? reliability.dist_3?.withinCV : metric === "hsr" ? reliability.hsr_3?.withinCV : metric === "spr" ? reliability.spr_1?.withinCV : undefined;
  if (cv === undefined) return { cv: null, verdict: "guide", text: "Accelerations come one every few minutes, so a short drill holds only a handful. Use the figure as a guide, not a pass mark." };
  if (cv < 5) return { cv, verdict: "one", text: `The same player's peak varies about ${cv}% from match to match, so one session tells you: count a drill within ${Math.ceil(cv)}% of the target as reached.` };
  if (cv < 20) return { cv, verdict: "two", text: `The same player's peak varies about ${cv}% from match to match. A drill within ${Math.round(cv)}% of the target is inside that noise: count it as reached only if a second session also gets there.` };
  return { cv, verdict: "guide", text: `The same player's peak varies about ${cv}% from match to match, more than most differences you would look for. One session cannot show sprint readiness; use the figure as a guide and look at the trend over several sessions.` };
}

/** Metres (or efforts) a drill must hold to match the rate over its whole length. */
export const drillTotal = (rate: number, minutes: number) => rate * minutes;
