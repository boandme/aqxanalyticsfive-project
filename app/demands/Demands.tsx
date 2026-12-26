"use client";
import { useState } from "react";
import Link from "next/link";
import normsJson from "@/data/norms.json";
import { METRIC_LABEL, METRIC_UNIT, type Metric, type Norms } from "@/lib/mdp";
import { CurveChart } from "@/components/CurveChart";

const norms = normsJson as unknown as Norms;
const GROUPS = ["Central Defender", "Full Back", "Midfield", "Wide Attacker", "Center Forward", "All outfield"];
const METRICS: Metric[] = ["dist", "hsr", "spr", "acc"];

export default function Demands() {
  const [group, setGroup] = useState("Full Back");
  const [metric, setMetric] = useState<Metric>("hsr");
  const g = norms.groups[group];
  const band = norms.windows.map((w) => g.metrics[metric][String(w)]);
  const fmt = (v: number) => (metric === "acc" ? v.toFixed(2) : v.toFixed(1));
  const avg = g.per90[metric].p50 / 90;
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-4xl font-bold">Position demands</h1>
      <p className="mt-2 max-w-3xl text-muted">The hardest window of each match, for every window length from 1 to 10 minutes. The grey band is the middle half of player-matches, the solid line the typical peak (median) and the dashed black line the worst case (90th percentile).</p>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="seg" role="group" aria-label="Position">
          {GROUPS.map((x) => <button key={x} aria-pressed={x === group} onClick={() => setGroup(x)}>{x}</button>)}
        </div>
        <div className="seg" role="group" aria-label="Metric">
          {METRICS.map((m) => <button key={m} aria-pressed={m === metric} onClick={() => setMetric(m)}>{METRIC_LABEL[m].split(" (")[0]}</button>)}
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section className="card min-w-0 p-4 sm:p-5">
          <h2 className="text-xl font-semibold">{group}: {METRIC_LABEL[metric]}</h2>
          <p className="text-[15px] text-muted">{g.n} player-matches with 60+ tracked minutes from {g.players} players · peak {METRIC_UNIT[metric]} in the hardest window</p>
          <CurveChart windows={norms.windows} band={band} unit={METRIC_UNIT[metric]} title={`${group} ${METRIC_LABEL[metric]} peak by window length`} />
          {metric === "acc" && <p className="mt-2 bg-warn-soft px-3 py-2 text-[15px] text-warn">Accelerations are rare events (about one every few minutes), so short-window values move in steps and are less reliable than the running metrics.</p>}
        </section>
        <section className="space-y-4">
          <div className="card p-4">
            <h2 className="text-lg font-semibold">Targets table</h2>
            <p className="mt-1 text-[15px] text-muted">For a drill of a given length, aim for the worst-case figure before a full match. Typical is what most matches ask. &ldquo;In the drill&rdquo; is the worst case times the minutes{metric === "acc" ? " (efforts)" : ""}; the <Link className="underline" href={`/plan?group=${encodeURIComponent(group)}`}>next-session plan</Link> adds how sure each figure is.</p>
            <table className="mt-2 w-full text-left text-[15px] tabular">
              <caption className="sr-only">Peak rate by window</caption>
              <thead><tr className="border-b border-line text-muted"><th className="py-1.5 font-semibold">Window</th><th className="font-semibold">Middle half</th><th className="font-semibold">Typical</th><th className="font-semibold">Worst case</th><th className="font-semibold">In the drill</th></tr></thead>
              <tbody>
                {norms.windows.map((w, i) => (
                  <tr key={w} className="border-b border-line/60"><td className="py-1.5">{w} min</td><td>{fmt(band[i].p25)}–{fmt(band[i].p75)}</td><td>{fmt(band[i].p50)}</td><td className="font-semibold">{fmt(band[i].p90)}</td><td>{metric === "acc" ? `${(band[i].p90 * w).toFixed(1)}` : `${Math.round(band[i].p90 * w)} m`}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card p-4 text-[15px]">
            <h2 className="text-lg font-semibold">Against the match average</h2>
            <p className="mt-1 text-muted">Typical match average: <strong className="text-ink">{fmt(avg)} {METRIC_UNIT[metric]}</strong> ({g.per90[metric].p50.toFixed(metric === "acc" ? 1 : 0)} per 90 minutes).</p>
            <p className="mt-1 text-muted">The typical 1-minute peak is <strong className="text-ink">{avg > 0 ? (band[0].p50 / avg).toFixed(1) : "–"}×</strong> the average; the 10-minute peak is <strong className="text-ink">{avg > 0 ? (band[band.length - 1].p50 / avg).toFixed(1) : "–"}×</strong>.</p>
            {metric === "dist" && <p className="mt-1 text-muted">Power law fit (Delaney et al. 2018): peak ≈ {g.powerlaw.a} × minutes<sup>{g.powerlaw.b}</sup> m/min (median of per-match fits).</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
