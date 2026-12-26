"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import validation from "@/data/validation.json";
import { BASE_PATH } from "@/lib/api-client";
import { METRIC_LABEL, type Metric } from "@/lib/mdp";
import { METRICS, WINDOWS, drillTotal, target, trust, type IndexMatch, type Target } from "@/lib/plan";

const V = validation as unknown as {
  matches: number; detectedShareMedian: number; detectedAtPeak3minHSR: number; trackedShareMedian: number;
  reliability: Record<string, { withinCV: number; players: number }>;
};
const GROUPS = ["Central Defender", "Full Back", "Midfield", "Wide Attacker", "Center Forward", "All outfield"];
const SHORT: Record<Metric, string> = { dist: "Total distance", hsr: "High-speed running", spr: "Sprinting", acc: "Accelerations" };
const UNIT: Record<Metric, string> = { dist: "m", hsr: "m", spr: "m", acc: "efforts" };
const round = (m: Metric, v: number) => (m === "acc" ? Math.round(v * 10) / 10 : m === "dist" ? Math.round(v / 5) * 5 : Math.round(v));
const show = (m: Metric, v: number) => `${round(m, v).toLocaleString("en-US")}${m === "acc" ? "" : " m"}`;

/** Each metric on its own scale, as a share of its worst-case target: the bar is the 90% interval, the band one session's noise. */
function IntervalChart({ rows }: { rows: { m: Metric; t: Target; cv: number | null }[] }) {
  const lo = 50, hi = 140;
  const x = (p: number) => `${((Math.min(hi, Math.max(lo, p)) - lo) / (hi - lo)) * 100}%`;
  return (
    <div className="mt-3" role="img" aria-label={rows.map(({ m, t, cv }) => `${SHORT[m]}: target interval ${Math.round((t.lo / t.p90) * 100)} to ${Math.round((t.hi / t.p90) * 100)}% of the target${cv ? `, one session varies about ${cv}%` : ""}`).join(". ")}>
      <div className="relative ml-[9.5rem] h-6 text-[13px] text-muted max-sm:ml-0" aria-hidden="true">
        {[60, 80, 100, 120, 140].map((p) => <span key={p} className="fig absolute -translate-x-1/2" style={{ left: x(p) }}>{p}%</span>)}
      </div>
      {rows.map(({ m, t, cv }) => (
        <div key={m} className="grid items-center gap-x-3 border-t border-line py-3 sm:grid-cols-[9rem_1fr]">
          <p className="text-[15px] font-semibold">{SHORT[m]}</p>
          <div className="relative h-8" aria-hidden="true">
            <div className="absolute inset-y-0 border-l-2 border-dashed border-ink" style={{ left: x(100) }} />
            {cv !== null && <div className="absolute inset-y-1 bg-warn-soft" style={{ left: x(100 - cv), width: `calc(${x(100 + cv)} - ${x(100 - cv)})` }} />}
            <div className="absolute top-1/2 h-2 -translate-y-1/2 bg-ink" style={{ left: x((t.lo / t.p90) * 100), width: `calc(${x((t.hi / t.p90) * 100)} - ${x((t.lo / t.p90) * 100)})` }} />
            <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-white" style={{ left: x((t.p50 / t.p90) * 100) }} />
            <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink" style={{ left: x(100) }} />
          </div>
        </div>
      ))}
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-muted">
        <li><span className="mr-1 inline-block h-3 w-3 rounded-full bg-ink align-middle" />worst-case target (100%)</li>
        <li><span className="mr-1 inline-block h-2 w-5 bg-ink align-middle" />90% interval of that target</li>
        <li><span className="mr-1 inline-block h-3 w-3 rounded-full border-2 border-ink align-middle" />typical match</li>
        <li><span className="mr-1 inline-block h-3 w-5 bg-warn-soft align-middle" />one player&apos;s match-to-match noise</li>
      </ul>
    </div>
  );
}

export default function Plan() {
  const [index, setIndex] = useState<IndexMatch[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [group, setGroup] = useState("Full Back");
  const [w, setW] = useState(4);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const g = q.get("group"), wq = Number(q.get("w"));
    if (g && GROUPS.includes(g)) setGroup(g);
    if (WINDOWS.includes(wq)) setW(wq);
  }, []);
  useEffect(() => {
    fetch(`${BASE_PATH}/data/index.json`).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then(setIndex).catch(() => setErr("The match data did not load. Check the connection and reload the page."));
  }, []);
  const rows = useMemo(() => (index ? METRICS.map((m) => ({ m, t: target(index, group, m, w), tr: trust(m, V.reliability) })) : null), [index, group, w]);
  const hsr = rows?.find((r) => r.m === "hsr");

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 print:py-0 print:text-[13px]">
      <div className="no-print">
        <h1 className="text-4xl font-bold">Plan the next session</h1>
        <p className="mt-2 max-w-3xl text-muted">Pick the position and the length of the hardest drill you plan to run. PeakReady turns the match data into what that drill must hold, how sure the target is, and whether one session is enough to tell.</p>
        <div className="mt-6 flex flex-col gap-3">
          <div className="seg self-start" role="group" aria-label="Position">
            {GROUPS.map((x) => <button key={x} aria-pressed={x === group} onClick={() => setGroup(x)}>{x}</button>)}
          </div>
          <div className="seg self-start" role="group" aria-label="Drill length">
            {WINDOWS.map((x) => <button key={x} aria-pressed={x === w} onClick={() => setW(x)}>{x} min</button>)}
          </div>
        </div>
      </div>

      {err && <p role="alert" className="mt-6 bg-bad-soft px-4 py-3 text-bad">{err}</p>}
      {!rows && !err && <p className="mt-6 text-muted">Loading 20 matches of tracking data…</p>}
      {rows && hsr && (
        <>
          <section className="card mt-6 p-5 print:mt-0" aria-labelledby="find-h">
            <p className="text-[15px] font-semibold text-muted">{group} · {w}-minute drill · {hsr.t.n} player-matches from {hsr.t.players} players</p>
            <h2 id="find-h" className="mt-1 text-3xl font-bold">
              Hold at least <span className="fig">{show("hsr", drillTotal(hsr.t.p90, w))}</span> above 19.8 km/h in {w} minutes to match the hardest {w} minutes of 9 in 10 matches.
            </h2>
            <p className="mt-2 max-w-4xl text-[17px]">
              A typical match asks for <strong className="fig">{show("hsr", drillTotal(hsr.t.p50, w))}</strong>. With a different set of matches the worst-case figure could plausibly sit anywhere from <strong className="fig">{show("hsr", drillTotal(hsr.t.lo, w))}</strong> to <strong className="fig">{show("hsr", drillTotal(hsr.t.hi, w))}</strong>, so for a first exposure aim for the lower end, and for clearance aim for the target. {hsr.tr.text}
            </p>
          </section>

          <section className="card mt-6 p-5 print:mt-2 print:[break-inside:auto]" aria-labelledby="tbl-h">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="tbl-h" className="text-xl font-semibold">What the drill must hold, metric by metric</h2>
              <button className="btn btn-ghost no-print" onClick={() => window.print()}>Print session card</button>
            </div>
            <ul className="mt-3 border-t-2 border-ink sm:hidden">
              {rows.map(({ m, t, tr }) => (
                <li key={m} className="border-b border-line py-3">
                  <p className="font-semibold">{METRIC_LABEL[m]}</p>
                  <p className="mt-1 text-[15px]">Target <strong className="fig text-lg">{show(m, drillTotal(t.p90, w))}{m === "acc" ? " efforts" : ""}</strong> <span className="text-muted">(interval {round(m, drillTotal(t.lo, w))} to {round(m, drillTotal(t.hi, w))}; typical {show(m, drillTotal(t.p50, w))})</span></p>
                  <p className="mt-1 text-[15px]"><strong className={tr.verdict === "one" ? "text-good" : tr.verdict === "two" ? "text-warn" : "text-bad"}>{tr.verdict === "one" ? "One session is enough" : tr.verdict === "two" ? "Confirm in a second session" : "A guide only"}.</strong> <span className="text-muted">{tr.text}</span></p>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="mt-3 w-full min-w-[640px] text-left text-[15px] tabular">
                <caption className="sr-only">Totals a {w}-minute drill must reach for a {group}</caption>
                <thead><tr className="border-b-2 border-ink"><th className="py-2 font-semibold">Metric</th><th className="font-semibold">Typical match</th><th className="font-semibold">Worst-case target</th><th className="font-semibold">90% interval</th><th className="w-[38%] font-semibold">Is one session enough?</th></tr></thead>
                <tbody>
                  {rows.map(({ m, t, tr }) => (
                    <tr key={m} className="border-b border-line align-top">
                      <th scope="row" className="py-3 pr-3 font-semibold">{METRIC_LABEL[m]}</th>
                      <td className="fig py-3">{show(m, drillTotal(t.p50, w))}{m === "acc" ? " efforts" : ""}</td>
                      <td className="fig py-3 text-lg">{show(m, drillTotal(t.p90, w))}{m === "acc" ? " efforts" : ""}</td>
                      <td className="fig py-3">{round(m, drillTotal(t.lo, w))} to {round(m, drillTotal(t.hi, w))} {UNIT[m]}</td>
                      <td className="py-3"><strong className={tr.verdict === "one" ? "text-good" : tr.verdict === "two" ? "text-warn" : "text-bad"}>{tr.verdict === "one" ? "Yes" : tr.verdict === "two" ? "Confirm in a second session" : "No, a guide only"}.</strong> <span className="text-muted">{tr.text}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="print:hidden">
            <h3 className="mt-6 text-lg font-semibold">How sure each target is</h3>
            <p className="text-[15px] text-muted">Each metric as a share of its worst-case target. A short bar means the matches agree; a wide noise band means one session can land far from a player&apos;s true level.</p>
            <IntervalChart rows={rows.map(({ m, t, tr }) => ({ m, t, cv: tr.cv }))} />
            </div>
          </section>

          <section className="card mt-6 p-5 print:mt-2 print:text-[12px]" aria-labelledby="fail-h">
            <h2 id="fail-h" className="text-xl font-semibold">Where this fails</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[16px]">
              <li><strong>{hsr.t.players} {group === "All outfield" ? "outfield players" : `${group.toLowerCase()}s`}, one league.</strong> The targets come from {V.matches} A-League 2024/25 matches. A league with a different tempo, or a team that presses higher, needs its own numbers.{hsr.t.players < 20 ? " This position has few players, so its interval is wide: lean on the lower end." : ""}</li>
              <li><strong>Broadcast tracking.</strong> Cameras follow the ball, so a player is in shot for about {Math.round(V.detectedShareMedian * 100)}% of frames and the rest is estimated; at the hardest 3 minutes of high-speed running it is {Math.round(V.detectedAtPeak3minHSR * 100)}%. Off-camera seconds are much less often at high speed, partly because extrapolation smooths them, so high-speed and sprint targets may be underestimates: a drill that reaches them is not proof of more.</li>
              <li><strong>Match running, not training load.</strong> These are the hardest passages of matches. They say nothing about how much total load a player can tolerate across a week; that stays with the medical and performance staff.</li>
              <li><strong>Sprint and acceleration peaks are noisy.</strong> {trust("spr", V.reliability).text}</li>
            </ul>
            <p className="mt-3 text-[15px] text-muted">Interval: 1,000 bootstrap samples that resample players, not matches, so a player&apos;s several matches count once. Noise: within-player coefficient of variation from players with several full matches, measured on 3-minute windows (1-minute for sprinting) and applied to every drill length. Details on the <Link className="underline" href="/method">method page</Link>.</p>
          </section>
        </>
      )}
    </div>
  );
}
