"use client";
import { apiFetch, BASE_PATH } from "@/lib/api-client";
import { useEffect, useMemo, useState } from "react";
import { METRIC_LABEL, type Pcts, type Row } from "@/lib/mdp";
import type { Report } from "@/lib/report";
import { CurveChart } from "@/components/CurveChart";
import { loadPlayerSeries } from "@/lib/series";

const GROUPS = ["Central Defender", "Full Back", "Midfield", "Wide Attacker", "Center Forward"];
type IndexPlayer = { id: number; short: string; name: string; team: string; group: string; minutes: number };
type IndexMatch = { id: number; home: string; away: string; date: string; players: IndexPlayer[] };
type Result = { group: string; meta: { unit?: string; hz?: number; rows?: number; warnings: string[] }; report: Report; per90: Record<string, Pcts>; metrics: Record<string, Record<string, Pcts>>; windows: number[]; n: number };
type Example = { key: string; label: string; matchId: number; playerId: number; group: string };

const STATUS: Record<Row["status"], { short: string; cls: string }> = {
  "worst-case": { short: "Worst case reached", cls: "bg-good-soft text-good" },
  typical: { short: "Typical, not worst case", cls: "bg-warn-soft text-warn" },
  below: { short: "Below typical", cls: "bg-bad-soft text-bad" },
  "n/a": { short: "Session too short", cls: "bg-paper text-muted" },
};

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
      } else if (subs[0]) { setExKey(subs[0].key); setGroup(subs[0].group); }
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
    for (const r of res.report.rows) lines.push([r.metric, r.window, r.value ?? "", r.p50, r.p90, r.ofP90 === null ? "" : Math.round(r.ofP90 * 100), r.status].join(","));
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

      <section className="card mt-6 grid gap-5 p-5 lg:grid-cols-[1fr_1.4fr_auto] lg:items-end">
        <div>
          <label htmlFor="pos" className="text-sm font-semibold">Position to compare with</label>
          <select id="pos" value={group} onChange={(e) => setGroup(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2">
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
              <select id="ex" value={exKey} onChange={(e) => { setExKey(e.target.value); const ex = examples.find((x) => x.key === e.target.value); if (ex) setGroup(ex.group); }} className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm">
                {examples.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
              </select>
            </>
          ) : (
            <div>
              <label htmlFor="csv" className="text-sm font-semibold">GPS or tracking export (.csv)</label>
              <input id="csv" type="file" accept=".csv,text/csv,.txt" className="mt-1 block w-full text-sm"
                onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFile({ name: f.name, text: await f.text() }); }} />
              <p className="mt-1 text-xs text-muted">Columns: time (seconds, mm:ss or hh:mm:ss) and speed (m/s or km/h), or time, x and y in metres. Any sampling rate. <button className="underline" onClick={downloadSample}>Download a sample file</button></p>
            </div>
          )}
        </div>
        <button className="btn btn-primary px-6 py-2.5" onClick={() => run()} disabled={busy}>{busy ? "Checking…" : "Check session"}</button>
      </section>
      {err && <p className="mt-4 rounded-lg bg-bad-soft px-4 py-3 text-bad" role="alert">{err}</p>}

      {res && rep && byMetric && (
        <div className="mt-6 space-y-5" aria-live="polite">
          <section className="card p-5">
            <p className="text-sm font-semibold uppercase tracking-wide text-brand">{label} vs {res.group} ({res.n} matches)</p>
            <p className="mt-1 text-2xl font-semibold">{rep.headline}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <span className="rounded-full bg-good-soft px-3 py-1 text-good">{rep.counts.worst} reached worst case</span>
              <span className="rounded-full bg-warn-soft px-3 py-1 text-warn">{rep.counts.typical} typical, short of worst case</span>
              <span className="rounded-full bg-bad-soft px-3 py-1 text-bad">{rep.counts.below} below typical</span>
              {rep.counts.na > 0 && <span className="rounded-full bg-paper px-3 py-1 text-muted">{rep.counts.na} too long for this session</span>}
            </div>
            <p className="mt-3 text-sm text-muted tabular">Session: {rep.minutes.toFixed(1)} tracked minutes · {Math.round(rep.totals.dist)} m total · {Math.round(rep.totals.hsr)} m above 19.8 km/h · {Math.round(rep.totals.spr)} m above 25.2 km/h · top speed {rep.totals.topKmh.toFixed(1)} km/h (1-second mean).
              {" "}A typical {res.group.toLowerCase()} match: {Math.round(res.per90.dist.p50)} m, {Math.round(res.per90.hsr.p50)} m and {Math.round(res.per90.spr.p50)} m per 90 minutes.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn btn-ghost text-sm" onClick={downloadReport}>Download results (CSV)</button>
              <button className="btn btn-ghost text-sm" onClick={() => window.print()}>Print</button>
            </div>
            <details className="mt-3 text-sm text-muted">
              <summary className="cursor-pointer font-semibold text-ink">How to read this</summary>
              <p className="mt-1">For each window length, PeakReady finds the hardest stretch of the session and divides the metres covered by the minutes, giving metres per minute (m/min). It does the same for every match in the data. <strong>Typical peak</strong> is what the median player-match reached in its hardest window of that length; <strong>worst case</strong> is what the hardest 10% of matches reached. A returning player who has met worst case in training has already done the most intense running a match is likely to ask of them.</p>
            </details>
            {[...res.meta.warnings, ...rep.notes].map((w) => <p key={w} className="mt-2 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">{w}</p>)}
          </section>

          <div className="grid gap-5">
            {byMetric.map(({ m, rows }) => (
              <section key={m} className="card grid gap-4 p-4 lg:grid-cols-[1.7fr_1fr] lg:items-center">
                <div>
                <h2 className="text-lg font-semibold">{METRIC_LABEL[m]}</h2>
                <CurveChart windows={res.windows} band={res.windows.map((w) => res.metrics[m][String(w)])} session={rep.curve[m]} unit="m/min" title={`${METRIC_LABEL[m]}: session against ${res.group} match peaks`} height={250} />
                </div>
                <ul className="divide-y divide-line text-sm">
                  {rows.map((r) => (
                    <li key={r.window} className="flex items-center justify-between gap-2 py-1.5 tabular">
                      <span>{r.window} min: <strong>{r.value === null ? "–" : r.value.toFixed(1)}</strong> <span className="text-muted">of {r.p90.toFixed(1)} worst case{r.ofP90 === null ? "" : ` (${Math.round(r.ofP90 * 100)}%)`}</span></span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[r.status].cls}`}>{STATUS[r.status].short}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <p className="text-sm text-muted">Worst case is the 90th percentile of {res.group.toLowerCase()} match peaks for that window. These are conditioning exposure targets from broadcast tracking; GPS units and systems measure speed differently, so compare with a player&apos;s own pre-injury data when you have it. Clearance to play stays with the medical team.</p>
        </div>
      )}
    </div>
  );
}
