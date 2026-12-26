"use client";
import { useState } from "react";
import { niceStep } from "./CurveChart";

export type Highlight = { start: number; len: number; label: string; color: string };
type Seg = { label: string; offset: number; v: number[]; det: number[] }; // offset = match second of v[0]

/** Speed through the match (km/h, 5-second means), thresholds, peak windows and camera coverage. */
export function SpeedChart({ segs, highlights, total }: { segs: Seg[]; highlights: Highlight[]; total: number }) {
  const [hover, setHover] = useState<{ t: number; v: number | null; det: number | null } | null>(null);
  const W = 1000, H = 310, L = 52, R = 16, T = 16, B = 62;
  const ymax = 36;
  const x = (s: number) => L + (s / total) * (W - L - R);
  const y = (kmh: number) => T + (1 - Math.min(kmh, ymax) / ymax) * (H - T - B);
  const BIN = 5;
  const paths: string[] = [];
  const bins: { t: number; v: number | null; det: number }[] = [];
  for (const s of segs) {
    let d = "";
    for (let i = 0; i < s.v.length; i += BIN) {
      const chunk = s.v.slice(i, i + BIN).filter((q) => q >= 0);
      const det = s.det.slice(i, i + BIN);
      const t = s.offset + i;
      const v = chunk.length >= 2 ? (chunk.reduce((a, b) => a + b, 0) / chunk.length) * 3.6 : null;
      bins.push({ t, v, det: det.reduce((a, b) => a + b, 0) / Math.max(1, det.length) / 10 });
      if (v === null) { d += " "; continue; }
      d += `${d.trim() && !d.endsWith(" ") ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`;
    }
    paths.push(d);
  }
  const step = niceStep(ymax / 5);
  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const r = (e.target as SVGRectElement).getBoundingClientRect();
    const t = ((e.clientX - r.left) / r.width) * total;
    let best = bins[0];
    for (const b of bins) if (Math.abs(b.t - t) < Math.abs(best.t - t)) best = b;
    if (best) setHover({ t: best.t, v: best.v, det: best.det });
  };
  return (
    <figure className="overflow-x-auto" tabIndex={0} aria-label="Speed through the match, scrolls sideways on small screens">
      {/* on phones the chart keeps a readable size and scrolls sideways */}
      <div className="relative min-w-[760px]">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Speed through the match with the hardest windows highlighted">
        {Array.from({ length: ymax / step + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#eceef1" /><text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="15" fill="#4a5361">{v}</text></g>
        ))}
        {highlights.map((h, k) => (
          <g key={h.label}>
            <rect x={x(h.start)} y={T} width={Math.max(2, x(h.start + h.len) - x(h.start))} height={H - T - B} fill={h.color} opacity={0.16} />
            {/* a label that would run into the one before drops to a second row */}
            <text x={x(h.start) + 3} y={T + 14 + (highlights.slice(0, k).some((o) => Math.abs(x(o.start) - x(h.start)) < 230) ? 18 : 0)} fontSize="15" fill="#111827" stroke="#fff" strokeWidth={4} paintOrder="stroke">{h.label}</text>
          </g>
        ))}
        <line x1={L} x2={W - R} y1={y(19.8)} y2={y(19.8)} stroke="#8a5300" strokeDasharray="5 4" />
        <line x1={L} x2={W - R} y1={y(25.2)} y2={y(25.2)} stroke="#b42318" strokeDasharray="5 4" />
        {paths.map((d, i) => <path key={i} d={d} fill="none" stroke="#111827" strokeWidth={1.3} strokeLinejoin="round" />)}
        <text x={W - R - 4} y={y(19.8) - 7} textAnchor="end" fontSize="15" fill="#4a5361" stroke="#fff" strokeWidth={4} paintOrder="stroke">19.8 km/h high-speed</text>
        <text x={W - R - 4} y={y(25.2) - 7} textAnchor="end" fontSize="15" fill="#4a5361" stroke="#fff" strokeWidth={4} paintOrder="stroke">25.2 km/h sprint</text>
        {/* camera coverage strip */}
        {bins.map((b, i) => <rect key={i} x={x(b.t)} y={H - B + 8} width={Math.max(0.6, x(b.t + BIN) - x(b.t))} height={8} fill="#111827" opacity={0.1 + 0.9 * b.det} />)}
        <text x={L} y={H - B + 36} fontSize="15" fill="#4a5361">Camera coverage (dark = player on screen, light = position extrapolated)</text>
        {segs.map((s) => <text key={s.label} x={x(s.offset)} y={H - 6} fontSize="15" fill="#4a5361">{s.label}</text>)}
        <text x={12} y={T} fontSize="15" fill="#4a5361" transform={`rotate(-90 12 ${T})`} textAnchor="end">km/h</text>
        {hover && <line x1={x(hover.t)} x2={x(hover.t)} y1={T} y2={H - B} stroke="#9aa5b1" />}
        <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
      </svg>
      {hover && (
        <div className="chart-tip" style={{ left: `${(x(hover.t) / W) * 100}%`, top: "6%", transform: "translate(-50%, 0)" }}>
          Minute {Math.floor(hover.t / 60)}:{String(Math.floor(hover.t % 60)).padStart(2, "0")} · {hover.v === null ? "not tracked" : `${hover.v.toFixed(1)} km/h`}{hover.det !== null && ` · ${Math.round(hover.det * 100)}% on camera`}
        </div>
      )}
      </div>
    </figure>
  );
}
