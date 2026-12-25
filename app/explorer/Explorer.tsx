"use client";
import { BASE_PATH } from "@/lib/api-client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import normsJson from "@/data/norms.json";
import { peak, type Norms, type Pcts } from "@/lib/mdp";
import { loadMatch, type MatchFile } from "@/lib/series";
import { SpeedChart, type Highlight } from "@/components/SpeedChart";

const norms = normsJson as unknown as Norms;
type IndexMatch = { id: number; home: string; away: string; date: string; score: [number, number]; players: { id: number; short: string; name: string; group: string; team: string; minutes: number; det: number }[] };

/** Rough percentile of a value within a group's P10..P90. */
function pctRank(v: number, p: Pcts): string {
  const pts: [number, number][] = [[p.p10, 10], [p.p25, 25], [p.p50, 50], [p.p75, 75], [p.p90, 90]];
  if (v < p.p10) return "below the 10th percentile";
  if (v >= p.p90) return "at or above the 90th percentile";
  for (let i = 1; i < pts.length; i++) if (v < pts[i][0]) {
    const [a, pa] = pts[i - 1], [b, pb] = pts[i];
    return `about the ${Math.round(pa + ((v - a) / Math.max(1e-9, b - a)) * (pb - pa))}th percentile`;
  }
  return "";
}

export default function Explorer() {
  const router = useRouter();
  const [idx, setIdx] = useState<IndexMatch[]>([]);
  const [matchId, setMatchId] = useState<number | null>(null);
  const [playerId, setPlayerId] = useState<number | null>(null);
  const [match, setMatch] = useState<MatchFile | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { fetch(`${BASE_PATH}/data/index.json`).then((r) => r.json()).then((d: IndexMatch[]) => { setIdx(d); setMatchId(d[0]?.id ?? null); }).catch(() => setErr("Couldn't load the match list.")); }, []);
  useEffect(() => {
    if (!matchId) return;
    setMatch(null);
    loadMatch(matchId).then((m) => {
      setMatch(m);
      const outfield = m.players.filter((p) => p.group !== "Other").sort((a, b) => b.minutes - a.minutes);
      setPlayerId((cur) => (m.players.some((p) => p.id === cur) ? cur : outfield.find((p) => p.group === "Full Back")?.id ?? outfield[0]?.id ?? null));
    }).catch((e) => setErr(e.message));
  }, [matchId]);

  const mi = idx.find((m) => m.id === matchId);
  const player = match?.players.find((p) => p.id === playerId);
  const summary = mi?.players.find((p) => p.id === playerId);

  const view = useMemo(() => {
    if (!player) return null;
    let offset = 0;
    const segs = player.series.map((s, k) => {
      const base = k === 0 ? 0 : offset + 120;
      const seg = { label: s.period === 1 ? "1st half" : s.period === 2 ? "2nd half" : `Period ${s.period}`, offset: base + s.start, v: s.v.map((x) => (x < 0 ? -1 : x / 10)), det: s.det };
      offset = base + s.start + s.v.length;
      return seg;
    });
    const total = offset;
    const best = (w: number, m: "dist" | "hsr") => {
      let b: { value: number; at: number } | null = null;
      segs.forEach((s) => { const p = peak(s.v, w, m); if (p && (!b || p.value > b.value)) b = { value: p.value, at: s.offset + p.start }; });
      return b as { value: number; at: number } | null;
    };
    const h1 = best(1, "hsr"), d5 = best(5, "dist"), d3 = best(3, "dist"), h3 = best(3, "hsr");
    const highlights: Highlight[] = [];
    if (d5) highlights.push({ start: d5.at, len: 300, label: "Hardest 5 min (distance)", color: "#59636e" });
    if (h1) highlights.push({ start: h1.at, len: 60, label: "Hardest 1 min (high-speed)", color: "#c2410c" });
    return { segs, total, h1, d5, d3, h3, highlights };
  }, [player]);

  const g = player && norms.groups[player.group];
  const sendToCheck = () => {
    if (!player || !mi) return;
    sessionStorage.setItem("peakready.pick", JSON.stringify({ key: `${mi.id}:${player.id}`, label: `${player.name} (${player.group}, ${player.team}) · ${Math.round(player.minutes)} min · ${mi.home} v ${mi.away}`, matchId: mi.id, playerId: player.id, group: player.group }));
    router.push("/check");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-4xl font-bold">Match explorer</h1>
      <p className="mt-2 max-w-3xl text-muted">Every outfield player in the {idx.length || 20} matches: speed through the match, their hardest windows, and how much of it the broadcast camera actually saw.</p>
      {err && <p className="mt-4 bg-bad-soft px-4 py-3 text-bad" role="alert">{err}</p>}
      <div className="card mt-6 grid gap-4 p-4 sm:grid-cols-2">
        <div>
          <label htmlFor="m" className="text-[15px] font-semibold">Match</label>
          <select id="m" value={matchId ?? ""} onChange={(e) => setMatchId(Number(e.target.value))} className="field mt-1 w-full">
            {idx.map((m) => <option key={m.id} value={m.id}>{new Date(m.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · {m.home} {m.score[0]}–{m.score[1]} {m.away}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="p" className="text-[15px] font-semibold">Player</label>
          <select id="p" value={playerId ?? ""} onChange={(e) => setPlayerId(Number(e.target.value))} className="field mt-1 w-full">
            {match?.players.filter((p) => p.group !== "Other").sort((a, b) => a.team.localeCompare(b.team) || b.minutes - a.minutes).map((p) => <option key={p.id} value={p.id}>{p.team} · {p.name} ({p.acr}, {Math.round(p.minutes)} min)</option>)}
          </select>
        </div>
      </div>

      {player && view && summary && (
        <div className="mt-5 space-y-5">
          <section className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-2xl font-semibold">{player.name} <span className="text-base font-normal text-muted">{player.group} · {player.team}</span></h2>
              <button className="btn btn-ghost" onClick={sendToCheck}>Use as a session in the readiness check</button>
            </div>
            <SpeedChart segs={view.segs} highlights={view.highlights} total={view.total} />
          </section>
          <dl className="card grid grid-cols-2 lg:grid-cols-4">
            {[
              ["Distance", `${(summary as unknown as { dist: number }).dist.toLocaleString()} m`, `${Math.round(player.minutes)} minutes played`],
              ["High-speed running", `${(summary as unknown as { hsr: number }).hsr} m`, `sprinting ${(summary as unknown as { spr: number }).spr} m`],
              ["Top speed", `${(summary as unknown as { top: number }).top} km/h`, "1-second mean, broadcast tracking"],
              ["On camera", `${Math.round(summary.det * 100)}%`, "of frames; the rest are extrapolated"],
            ].map(([a, b, c], i) => <div key={a} className={`border-ink/15 p-4 ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""}`}><dt className="text-[15px] text-muted">{a}</dt><dd className="text-2xl font-bold tabular">{b}</dd><dd className="text-[14px] text-muted">{c}</dd></div>)}
          </dl>
          {g && (
            <section className="card p-4 text-[15px]">
              <h2 className="text-lg font-semibold">Hardest windows against {player.group.toLowerCase()} norms</h2>
              <ul className="mt-2 space-y-1 tabular">
                {view.d3 && <li>3-minute distance peak: <strong>{view.d3.value.toFixed(1)} m/min</strong>, {pctRank(view.d3.value, g.metrics.dist["3"])} (worst case {g.metrics.dist["3"].p90.toFixed(1)}).</li>}
                {view.h3 && <li>3-minute high-speed peak: <strong>{view.h3.value.toFixed(1)} m/min</strong>, {pctRank(view.h3.value, g.metrics.hsr["3"])} (worst case {g.metrics.hsr["3"].p90.toFixed(1)}).</li>}
                {view.h1 && <li>1-minute high-speed peak: <strong>{view.h1.value.toFixed(1)} m/min</strong>, {pctRank(view.h1.value, g.metrics.hsr["1"])} (worst case {g.metrics.hsr["1"].p90.toFixed(1)}).</li>}
              </ul>
              {(summary as unknown as { tracked: number }).tracked < 60 && <p className="mt-2 text-[15px] text-muted">Under 60 tracked minutes, so this match is not part of the norms.</p>}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
