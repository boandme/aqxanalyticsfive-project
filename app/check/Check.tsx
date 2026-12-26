"use client";
import { apiFetch, BASE_PATH } from "@/lib/api-client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { METRIC_LABEL, pctOfWorst, type Pcts, type Row } from "@/lib/mdp";
import type { Report } from "@/lib/report";
import { CurveChart } from "@/components/CurveChart";
import { loadPlayerSeries } from "@/lib/series";

const GROUPS = ["Central Defender", "Full Back", "Midfield", "Wide Attacker", "Center Forward"];
type IndexPlayer = { id: number; short: string; name: string; team: string; group: string; minutes: number };
type IndexMatch = { id: number; home: string; away: string; date: string; players: IndexPlayer[] };
type Result = { group: string; meta: { unit?: string; hz?: number; rows?: number; warnings: string[] }; report: Report; per90: Record<string, Pcts>; metrics: Record<string, Record<string, Pcts>>; windows: number[]; n: number };
type Example = { key: string; label: string; matchId: number; playerId: number; group: string };

const STATUS: Record<Row["status"], { short: string; tiny: string; cls: string; fill: number }> = {
  "worst-case": { short: "Worst case reached", tiny: "Worst case", cls: "text-good", fill: 1 },
  typical: { short: "Typical, not worst case", tiny: "Typical", cls: "text-warn", fill: 0.5 },
  below: { short: "Below typical", tiny: "Below", cls: "text-bad", fill: 0 },
  "n/a": { short: "Session too short", tiny: "Too short", cls: "text-muted", fill: -1 },
};

/** A small bar that fills to how far the window got: full = worst case, half = typical, empty = below typical. */
function Mark({ fill, cls }: { fill: number; cls: string }) {
  return (
    <svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true" className={`shrink-0 ${cls}`}>
      <rect x="1" y="1" width="24" height="10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray={fill < 0 ? "2 2" : undefined} />
      {fill > 0 && <rect x="1" y="1" width={24 * fill} height="10" fill="currentColor" />}
    </svg>
  );
}

export default function Check() {
  const [group, setGroup] = useState("Full Back");
  const [mode, setMode] = useState<"example" | "upload">("example");
  const [examples, setExamples] = useState<Example[]>([]);
  const [exKey, setExKey] = useState("");
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [label, setLabel] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`${BASE_PATH}/data/index.json`).then((r) => r.json()).then((idx: IndexMatch[]) => {
      const subs: Example[] = [], full: Example[] = [];
      for (const m of idx) for (const p of m.players) {
        if (!GROUPS.includes(p.group)) continue;
        const ex = { key: `${m.id}:${p.id}`, label: `${p.name} (${p.group}, ${p.team}) · ${Math.round(p.minutes)} min · ${m.home} v ${m.away}`, matchId: m.id, playerId: p.id, group: p.group };
        if (p.minutes >= 18 && p.minutes <= 40) subs.push(ex); else if (p.minutes >= 88) full.push(ex);
      }
      const pick = [...subs.slice(0, 14), ...full.filter((_, i) => i % 9 === 0).slice(0, 10)];
      setExamples(pick);
      // a session handed over from the match explorer
      const handed = sessionStorage.getItem("peakready.pick");
      if (handed) {
        sessionStorage.removeItem("peakready.pick");
        const h = JSON.parse(handed) as Example;
        if (!pick.some((e) => e.key === h.key)) setExamples([h, ...pick]);
        setExKey(h.key); setGroup(h.group); void run({ example: h });
      } else if (subs[0]) {
        // open on a result: check the first real substitute appearance straight away
        setExKey(subs[0].key); setGroup(subs[0].group); void run({ example: subs[0] });
      }
    }).catch(() => setErr("Couldn't load the example sessions."));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (o: { example?: Example } = {}) => {
    setErr(null); setBusy(true);
    try {
      let body: Record<string, unknown>;
      let lab: string;
      const ex = o.example ?? examples.find((e) => e.key === exKey);
      const g = o.example?.group ?? group;
      if (o.example || mode === "example") {
        if (!ex) throw new Error("Choose an example session.");
        body = { group: g, v: await loadPlayerSeries(ex.matchId, ex.playerId) };
        lab = ex.label.split(" · ")[0];
      } else {
        if (!file) throw new Error("Choose a CSV file first.");
        body = { group: g, csv: file.text };
        lab = file.name;
      }
      const r = await apiFetch("/api/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Something went wrong.");
      setRes(j); setLabel(lab);
    } catch (e) { setErr((e as Error).message); setRes(null); }
    setBusy(false);
  };

  const downloadSample = async () => {
    const ex = examples.find((e) => e.key === exKey) ?? examples[0];
    if (!ex) return;
    const v = await loadPlayerSeries(ex.matchId, ex.playerId);
    const lines = ["time_s,speed_m_s"];
    v.forEach((x, i) => { if (x >= 0) lines.push(`${i},${x.toFixed(2)}`); });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = `peakready-sample-${ex.playerId}.csv`; a.click();
  };

  const downloadReport = () => {
    if (!res) return;
    const lines = ["metric,window_min,session_m_per_min,typical_peak,worst_case_p90,percent_of_worst_case,status"];
    for (const r of res.report.rows) lines.push([r.metric, r.window, r.value ?? "", r.p50, r.p90, r.ofP90 === null ? "" : pctOfWorst(r.ofP90), r.status].join(","));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`# PeakReady readiness check: ${label} vs ${res.group}\n` + lines.join("\n")], { type: "text/csv" }));
    a.download = "peakready-report.csv"; a.click();
  };
  const rep = res?.report;
  const byMetric = useMemo(() => {
    if (!rep) return null;
    return (["dist", "hsr", "spr"] as const).map((m) => ({ m, rows: rep.rows.filter((r) => r.metric === m) }));
  }, [rep]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-4xl font-bold">Readiness check</h1>
      <p className="mt-2 max-w-3xl text-muted">Compare a rehab, conditioning or training session with what a match asks of that position in its hardest windows. Upload your own GPS export, or try a real substitute appearance from the data.</p>

      <section className="card mt-6 grid gap-5 p-5 lg:grid-cols-[0.7fr_2fr_auto] lg:items-end print:hidden">
        <div>
          <label htmlFor="pos" className="font-semibold">Position to compare with</label>
          <select id="pos" value={group} onChange={(e) => setGroup(e.target.value)} className="field mt-1 w-full">
            {GROUPS.map((g) => <option key={g}>{g}</option>)}
          </select>
        </div>
        <div>
          <div className="seg mb-2" role="group" aria-label="Session source">
            <button aria-pressed={mode === "example"} onClick={() => setMode("example")}>Real example</button>
            <button aria-pressed={mode === "upload"} onClick={() => setMode("upload")}>Upload CSV</button>
          </div>
          {mode === "example" ? (
            <>
              <label htmlFor="ex" className="sr-only">Example session</label>
              <select id="ex" value={exKey} onChange={(e) => { setExKey(e.target.value); const ex = examples.find((x) => x.key === e.target.value); if (ex) setGroup(ex.group); }} className="field w-full">
                {examples.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
              </select>
            </>
          ) : (
            <div>
              <label htmlFor="csv" className="font-semibold">GPS or tracking export (.csv)</label>
              <input id="csv" type="file" accept=".csv,text/csv,.txt" className="mt-2 block w-full text-[15px] file:mr-3 file:min-h-11 file:cursor-pointer file:border-2 file:border-solid file:border-ink file:bg-white file:px-4 file:font-semibold file:text-ink hover:file:underline"
                onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFile({ name: f.name, text: await f.text() }); }} />
              <p className="mt-1 text-[15px] text-muted">Columns: time (seconds, mm:ss or hh:mm:ss) and speed (m/s or km/h; say which in the header, such as speed_kmh), or time, x and y in metres. Commas, semicolons or tabs. Any sampling rate. <button className="underline" onClick={downloadSample}>Download a sample file</button></p>
            </div>
          )}
        </div>
        <button className="btn btn-primary px-6 py-2.5" onClick={() => run()} disabled={busy}>{busy ? "Checking…" : "Check session"}</button>
      </section>
      {err && <p className="mt-4 bg-bad-soft px-4 py-3 text-bad" role="alert">{err}</p>}

      {res && rep && byMetric && (
        <div className="mt-6 space-y-5" aria-live="polite">
          <section className="card p-5">
            <p className="mb-2 hidden text-[13px] print:block">PeakReady readiness check, printed {new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}. Conditioning targets only; clearance to play is the medical team&apos;s decision.</p>
            <h2 className="text-lg font-semibold text-muted">{label} against {res.group.toLowerCase()} match peaks ({res.n} matches)</h2>
            <p className="mt-1 text-3xl font-semibold" style={{ fontFamily: "var(--font-cond)" }}>{rep.headline}</p>
            {rep.next && <p className="mt-2 max-w-4xl text-lg">{rep.next}</p>}
            <p className="no-print mt-2 text-[16px]"><Link className="font-semibold underline" href={`/plan?group=${encodeURIComponent(group)}`}>Plan the next session for a {group.toLowerCase()}</Link>: what each drill length must hold, and how many sessions it takes to trust it.</p>
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[16px]">
              <li className={`flex items-center gap-2 ${STATUS["worst-case"].cls}`}><Mark fill={1} cls="" /><span><strong className="fig">{rep.counts.worst}</strong> reached worst case</span></li>
              <li className={`flex items-center gap-2 ${STATUS.typical.cls}`}><Mark fill={0.5} cls="" /><span><strong className="fig">{rep.counts.typical}</strong> typical, not worst case</span></li>
              <li className={`flex items-center gap-2 ${STATUS.below.cls}`}><Mark fill={0} cls="" /><span><strong className="fig">{rep.counts.below}</strong> below typical</span></li>
              {rep.counts.na > 0 && <li className="flex items-center gap-2 text-muted"><Mark fill={-1} cls="" /><span><strong className="fig">{rep.counts.na}</strong> too long for this session</span></li>}
            </ul>
            <p className="mt-3 text-[15px] text-muted tabular">Session: {rep.minutes.toFixed(1)} tracked minutes · {Math.round(rep.totals.dist).toLocaleString("en-US")} m total · {Math.round(rep.totals.hsr)} m above 19.8 km/h · {Math.round(rep.totals.spr)} m above 25.2 km/h · top speed {rep.totals.topKmh.toFixed(1)} km/h (1-second mean).
              {" "}A typical {res.group.toLowerCase()} match per 90 minutes: {Math.round(res.per90.dist.p50).toLocaleString("en-US")} m total, {Math.round(res.per90.hsr.p50)} m above 19.8 km/h and {Math.round(res.per90.spr.p50)} m above 25.2 km/h.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn btn-ghost text-[15px]" onClick={downloadReport}>Download results (CSV)</button>
              <button className="btn btn-ghost text-[15px]" onClick={() => window.print()}>Print</button>
            </div>
            <details className="mt-3 text-[15px] text-muted print:hidden">
              <summary className="cursor-pointer font-semibold text-ink">How to read this</summary>
              <p className="mt-1">For each window length, PeakReady finds the hardest stretch of the session and divides the metres covered by the minutes, giving metres per minute (m/min). It does the same for every match in the data. <strong>Typical peak</strong> is what the median player-match reached in its hardest window of that length; <strong>worst case</strong> is what the hardest 10% of matches reached. A returning player who has met worst case in training has already done the most intense running a match is likely to ask of them.</p>
            </details>
            {[...res.meta.warnings, ...rep.notes].map((w) => <p key={w} className="mt-2 border-2 border-warn bg-warn-soft px-3 py-2 text-[15px] text-warn">{w}</p>)}
          </section>

          <div className="grid gap-5">
            {byMetric.map(({ m, rows }) => (
              <section key={m} className="card grid min-w-0 gap-4 p-4 lg:grid-cols-[1.7fr_1fr] lg:items-center">
                <div className="min-w-0">
                <h2 className="text-xl font-semibold">{METRIC_LABEL[m]}</h2>
                <div className="print:hidden"><CurveChart windows={res.windows} band={res.windows.map((w) => res.metrics[m][String(w)])} session={rep.curve[m]} unit="m/min" title={`${METRIC_LABEL[m]}: session against ${res.group} match peaks`} height={250} /></div>
                </div>
                <table className="w-full text-left text-[15px] max-[359px]:text-[13px]">
                  <caption className="sr-only">{METRIC_LABEL[m]}: session peak against worst case, by window</caption>
                  <thead><tr className="border-b-2 border-ink"><th className="py-1 pr-2 font-semibold">Window</th><th className="whitespace-nowrap py-1 pr-2 text-right font-semibold"><span className="mr-1 inline-block h-[3px] w-4 bg-session align-middle" aria-hidden="true" />Session</th><th className="whitespace-nowrap py-1 pr-2 text-right font-semibold">Worst case</th><th className="py-1 font-semibold">Status</th></tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.window} className="border-b border-line">
                        <td className="fig py-1.5 pr-2 print:py-0.5">{r.window} min</td>
                        <td className="fig py-1.5 pr-2 text-right">{r.value === null ? "–" : r.value.toFixed(1)}</td>
                        <td className="fig py-1.5 pr-2 text-right">{r.p90.toFixed(1)}{r.ofP90 === null ? "" : <span className="ml-1 font-normal text-muted">({pctOfWorst(r.ofP90)}%)</span>}</td>
                        <td className={`py-1.5 ${STATUS[r.status].cls}`}><span className="flex items-center gap-2"><Mark fill={STATUS[r.status].fill} cls="" /><span className="sm:hidden">{STATUS[r.status].tiny}</span><span className="hidden sm:inline">{STATUS[r.status].short}</span></span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          </div>
          <p className="text-[15px] text-muted">Worst case is the 90th percentile of {res.group.toLowerCase()} match peaks for that window. These are conditioning exposure targets from broadcast tracking; GPS units and systems measure speed differently, so compare with a player&apos;s own pre-injury data when you have it. Clearance to play stays with the medical team.</p>
        </div>
      )}
    </div>
  );
}
