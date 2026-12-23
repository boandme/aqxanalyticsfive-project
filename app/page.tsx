import Link from "next/link";
import normsJson from "@/data/norms.json";
import validation from "@/data/validation.json";
import type { Norms } from "@/lib/mdp";
import { CurveChart } from "@/components/CurveChart";

const norms = normsJson as unknown as Norms;
const GROUPS = ["Central Defender", "Full Back", "Midfield", "Wide Attacker", "Center Forward"] as const;

export default function Home() {
  const fb = norms.groups["Full Back"];
  const ratios = Object.values(validation.peakToAverage1min);
  const hsrLo = Math.min(...ratios.map((r) => r.hsr)), hsrHi = Math.max(...ratios.map((r) => r.hsr));
  const distLo = Math.min(...ratios.map((r) => r.dist)), distHi = Math.max(...ratios.map((r) => r.dist));
  const fbAvgHsr = fb.per90.hsr.p50 / 90;
  return (
    <div>
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-10 pt-10 sm:pt-14 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-brand">Return to play, football</p>
          <h1 className="mt-3 text-4xl font-bold leading-tight sm:text-5xl">Train for the hardest minutes, not the average.</h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            A player coming back from injury has to survive the worst stretch of a match, not its average. PeakReady measures
            those stretches in {validation.matches} real A-League matches of open tracking data, turns them into targets for each
            position and every drill length from 1 to 10 minutes, and checks a rehab or training session against them.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/check" className="btn btn-primary px-5 py-3 text-base">Check a session</Link>
            <Link href="/demands" className="btn btn-ghost px-5 py-3 text-base">See position demands</Link>
          </div>
        </div>
        <div className="card p-4 sm:p-5">
          <h2 className="text-lg font-semibold">Full backs: high-speed running in their hardest window</h2>
          <p className="text-sm text-muted">Peak metres per minute above 19.8 km/h, by window length. {fb.n} full-back matches with 60+ tracked minutes.</p>
          <CurveChart windows={norms.windows} band={norms.windows.map((w) => fb.metrics.hsr[String(w)])} unit="m/min" title="Full back high-speed running peak by window length" height={290} />
          <p className="mt-1 text-sm text-muted">Their match average is about <strong className="text-ink">{fbAvgHsr.toFixed(1)} m/min</strong>. The hardest minute is about {Math.round(fb.metrics.hsr["1"].p50 / fbAvgHsr)} times that.</p>
        </div>
      </section>

      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [`${hsrLo.toFixed(0)}–${hsrHi.toFixed(0)}×`, "the match-average rate of high-speed running, reached in a typical player's hardest minute (medians by position)"],
            [`${distLo.toFixed(1)}–${distHi.toFixed(1)}×`, "the match-average distance per minute, in that same hardest minute"],
            [`${validation.outfieldFull}`, `outfield player-matches (60+ tracked minutes) from ${validation.players} players behind the targets`],
            [`${Math.abs(validation.lateDecline.Midfield.change).toFixed(0)}%`, "less distance per minute for midfielders in the last 15 minutes than the first 15"],
          ].map(([n, t]) => (
            <div key={t} className="rounded-xl bg-paper p-4"><p className="text-3xl font-bold tabular text-brand-dark">{n}</p><p className="mt-1 text-sm text-muted">{t}</p></div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12">
        <h2 className="text-3xl font-bold">How it helps</h2>
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {[
            ["Set targets", "Pick a position and a drill length. See the typical peak and the worst case (90th percentile) for distance, high-speed running, sprinting and accelerations, from real matches."],
            ["Check a session", "Upload a GPS or tracking export from a rehab or conditioning session. PeakReady finds its hardest windows and shows, metric by metric, whether it reached match worst case, and by how much it fell short."],
            ["Know the uncertainty", "Every number shows its sample size and spread, and the method page reports where the data is weak: broadcast cameras miss about half of each player's frames, and sprint peaks vary a lot from match to match."],
          ].map(([h, p]) => <div key={h} className="card p-5"><h3 className="text-xl font-semibold">{h}</h3><p className="mt-2 text-muted">{p}</p></div>)}
        </div>
      </section>

      <section className="border-t border-line bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <h2 className="text-3xl font-bold">Worst-case targets at a glance</h2>
          <p className="mt-2 max-w-3xl text-muted">90th-percentile peak rates over a 3-minute window (m/min). A conditioning game that lasts 3 minutes should reach these numbers before a player is exposed to a full match.</p>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left tabular">
              <caption className="sr-only">Worst-case 3-minute peak rates by position</caption>
              <thead><tr className="border-b border-line text-sm text-muted"><th className="py-2 pr-4 font-semibold">Position</th><th className="pr-4 font-semibold">Distance</th><th className="pr-4 font-semibold">High-speed (&gt;19.8 km/h)</th><th className="pr-4 font-semibold">Sprint (&gt;25.2 km/h)</th><th className="font-semibold">Matches</th></tr></thead>
              <tbody>
                {GROUPS.map((g) => {
                  const m = norms.groups[g].metrics;
                  return <tr key={g} className="border-b border-line/70"><td className="py-2 pr-4 font-medium">{g}</td><td className="pr-4">{m.dist["3"].p90.toFixed(0)}</td><td className="pr-4">{m.hsr["3"].p90.toFixed(1)}</td><td className="pr-4">{m.spr["3"].p90.toFixed(1)}</td><td className="text-muted">{norms.groups[g].n}</td></tr>;
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-4"><Link className="font-semibold text-brand underline" href="/method">Method, validation and limits</Link></p>
        </div>
      </section>
    </div>
  );
}
