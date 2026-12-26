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
          <h1 className="text-4xl font-bold sm:text-6xl">Train for the hardest minutes, not the average</h1>
          <p className="mt-5 max-w-xl text-lg">
            For physios and performance staff clearing a footballer to return. A player coming back from injury has to survive the worst stretch of a match, not its average. PeakReady measures
            those stretches in {validation.matches} real A-League matches of open tracking data, turns them into targets for each
            position and every drill length from 1 to 10 minutes, and checks a rehab or training session against them.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-5">
            <Link href="/check" className="btn btn-primary px-6 text-lg">Check a session</Link>
            <Link href="/demands" className="py-2 font-semibold underline hover:decoration-2">See position demands</Link>
          </div>
        </div>
        <div className="card min-w-0 p-4 sm:p-5">
          <h2 className="text-xl font-semibold">Full backs: high-speed running in their hardest window</h2>
          <p className="text-[15px] text-muted">Peak metres per minute above 19.8 km/h, by window length. {fb.n} full-back matches with 60+ tracked minutes.</p>
          <CurveChart windows={norms.windows} band={norms.windows.map((w) => fb.metrics.hsr[String(w)])} unit="m/min" title="Full back high-speed running peak by window length" height={290} />
          <p className="mt-1 text-[15px]">Their match average is about <strong className="text-ink">{fbAvgHsr.toFixed(1)} m/min</strong>. The hardest minute is about {Math.round(fb.metrics.hsr["1"].p50 / fbAvgHsr)} times that.</p>
        </div>
      </section>

      <section className="border-y-[3px] border-ink bg-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold">What the data says</h2>
            <dl className="mt-4">
              {[
                [`${hsrLo.toFixed(0)}–${hsrHi.toFixed(0)}×`, "the match-average rate of high-speed running, reached in a typical player's hardest minute (medians by position)."],
                [`${distLo.toFixed(1)}–${distHi.toFixed(1)}×`, "the match-average distance per minute, in that same hardest minute."],
                [`${validation.outfieldFull}`, `outfield player-matches (60+ tracked minutes) from ${validation.players} players behind the targets.`],
                [`${Math.abs(validation.lateDecline.Midfield.change).toFixed(0)}%`, "less distance per minute for midfielders in the last 15 minutes than the first 15."],
              ].map(([n, t]) => (
                <div key={t} className="border-b border-line py-3 sm:grid sm:grid-cols-[8rem_1fr] sm:gap-4"><dt className="fig text-2xl">{n}</dt><dd className="text-[16px]">{t}</dd></div>
              ))}
            </dl>
          </div>
          <div>
            <h2 className="text-3xl font-bold">What you do with it</h2>
            <table className="mt-4 w-full text-left text-[16px]">
              <caption className="sr-only">The three parts of PeakReady</caption>
              <tbody>
                {[
                  ["Set targets", "/demands", "Pick a position and a drill length. See the typical peak and the worst case (90th percentile) for distance, high-speed running, sprinting and accelerations, from real matches."],
                  ["Plan the next session", "/plan", "Turn a target into metres for a drill of a given length, with how sure the target is and whether one session is enough to tell: yes for distance, a second session for high-speed running, never for sprinting alone."],
                  ["Check a session", "/check", "Upload a GPS or tracking export from a rehab or conditioning session. PeakReady finds its hardest windows and shows, metric by metric, whether it reached match worst case, and by how much it fell short."],
                  ["Weigh the evidence", "/method", "Every number shows its sample size and spread. The method page reports where the data is weak: broadcast cameras miss about half of each player's frames, and sprint peaks vary a lot from match to match."],
                ].map(([h, href, p]) => <tr key={h} className="block border-b border-line py-3 align-top sm:table-row sm:py-0"><th scope="row" className="block pr-4 sm:table-cell sm:w-40 sm:py-3"><Link className="font-semibold underline hover:decoration-2" href={href}>{h}</Link></th><td className="block pt-1 sm:table-cell sm:py-3">{p}</td></tr>)}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-7xl px-4 py-12">
          <h2 className="text-3xl font-bold">Worst-case targets at a glance</h2>
          <p className="mt-2 max-w-3xl text-muted">90th-percentile peak rates over a 3-minute window (m/min). High-speed is above 19.8 km/h, sprint above 25.2 km/h. A conditioning game that lasts 3 minutes should reach these numbers before a player is exposed to a full match.</p>
          <div className="mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label="Worst-case targets table">
            <table className="w-full text-left tabular">
              <caption className="sr-only">Worst-case 3-minute peak rates by position</caption>
              <thead><tr className="border-b-2 border-ink text-[15px]"><th className="py-2 pr-4 font-semibold">Position</th><th className="pr-4 font-semibold">Distance</th><th className="pr-4 font-semibold">High-speed<span className="hidden font-normal sm:inline"> (&gt;19.8 km/h)</span></th><th className="pr-4 font-semibold">Sprint<span className="hidden font-normal sm:inline"> (&gt;25.2 km/h)</span></th><th className="font-semibold">Matches</th></tr></thead>
              <tbody>
                {GROUPS.map((g) => {
                  const m = norms.groups[g].metrics;
                  return <tr key={g} className="border-b border-line"><td className="py-2 pr-4 font-medium">{g}</td><td className="fig pr-4">{m.dist["3"].p90.toFixed(0)}</td><td className="fig pr-4">{m.hsr["3"].p90.toFixed(1)}</td><td className="fig pr-4">{m.spr["3"].p90.toFixed(1)}</td><td className="text-muted">{norms.groups[g].n}</td></tr>;
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-4"><Link className="font-semibold underline hover:decoration-2" href="/method">Method, validation and limits</Link></p>
        </div>
      </section>
    </div>
  );
}
