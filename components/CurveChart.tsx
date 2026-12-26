"use client";
import { useEffect, useRef, useState } from "react";

/** Width of the drawing in CSS pixels, so the viewBox matches the screen and chart text stays at its set size. */
export function useChartWidth(fallback = 720, min = 520) {
  const ref = useRef<HTMLElement>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const on = () => setW(Math.max(min, Math.round(el.getBoundingClientRect().width)));
    on();
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => ro.disconnect();
  }, [min]);
  return [ref, w] as const;
}

export type Band = { p25: number; p50: number; p75: number; p90: number };
type Props = { windows: number[]; band: Band[]; session?: (number | null)[]; unit: string; title: string; sessionLabel?: string; height?: number };

const C = { band: "#d5d9df", typical: "#59636e", worst: "#111827", session: "#c2410c", grid: "#eceef1", text: "#4a5361" };

/** Peak rate vs window length: typical (median) with interquartile band, worst case (90th percentile), and an optional session. */
export function CurveChart({ windows, band, session, unit, title, sessionLabel = "This session", height = 300 }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [ref, W] = useChartWidth(720, 320);
  const narrow = W < 560; // phones: legend moves under the chart so the plot keeps its width
  const FS = 14;
  const H = height + 10, L = narrow ? 46 : 56, R = narrow ? 18 : 150, T = 16, B = 44;
  const vals = [...band.flatMap((b) => [b.p25, b.p90]), ...(session ?? []).filter((v): v is number => v !== null)];
  const max = Math.max(1, ...vals) * 1.08;
  const step = niceStep(max / 5);
  const ymax = Math.ceil(max / step) * step;
  const x = (w: number) => L + ((w - windows[0]) / (windows[windows.length - 1] - windows[0])) * (W - L - R);
  const y = (v: number) => T + (1 - v / ymax) * (H - T - B);
  const path = (pts: (number | null)[]) => pts.map((v, i) => (v === null ? "" : `${i && pts[i - 1] !== null ? "L" : "M"}${x(windows[i]).toFixed(1)},${y(v).toFixed(1)}`)).join(" ");
  const area = `M${windows.map((w, i) => `${x(w)},${y(band[i].p75)}`).join(" L")} L${[...windows].reverse().map((w, j) => `${x(w)},${y(band[windows.length - 1 - j].p25)}`).join(" L")} Z`;
  const last = windows.length - 1;
  const labels = [
    { v: band[last].p90, text: "Worst case (P90)", color: C.worst },
    { v: band[last].p50, text: "Typical peak", color: C.typical },
    ...(session && session[last] !== null && session[last] !== undefined ? [{ v: session[last] as number, text: sessionLabel, color: C.session }] : []),
  ].sort((a, b) => b.v - a.v);
  // keep end labels apart
  let prev = -Infinity;
  const placed = labels.map((l) => { let py = y(l.v); if (py - prev < 18) py = prev + 18; prev = py; return { ...l, py }; });
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`${title} (scrolls sideways on small screens)`}>
    <figure ref={ref} className="relative min-w-[270px]">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={title}>
        {Array.from({ length: Math.round(ymax / step) + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={C.grid} /><text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize={FS} fill={C.text}>{v}</text></g>
        ))}
        {windows.map((w) => <text key={w} x={x(w)} y={H - B + 20} textAnchor="middle" fontSize={FS} fill={C.text}>{w}</text>)}
        <text x={(L + W - R) / 2} y={H - 2} textAnchor="middle" fontSize={FS} fill={C.text}>Window length (minutes)</text>
        <text x={12} y={T + 4} fontSize={FS} fill={C.text} transform={`rotate(-90 12 ${T + 4})`} textAnchor="end">{unit}</text>
        <path d={area} fill={C.band} />
        <path d={path(band.map((b) => b.p50))} fill="none" stroke={C.typical} strokeWidth={2} />
        <path d={path(band.map((b) => b.p90))} fill="none" stroke={C.worst} strokeWidth={2} strokeDasharray="6 4" />
        {session && <path d={path(session)} fill="none" stroke={C.session} strokeWidth={3} />}
        {session?.map((v, i) => v === null ? null : <circle key={i} cx={x(windows[i])} cy={y(v)} r={4.5} fill={C.session} stroke="#fff" strokeWidth={2} />)}
        {!narrow && placed.map((l) => <text key={l.text} x={W - R + 8} y={l.py + 4} fontSize={FS} fill="#111827"><tspan fill={l.color}>●</tspan> {l.text}</text>)}
        {hover !== null && <line x1={x(windows[hover])} x2={x(windows[hover])} y1={T} y2={H - B} stroke="#9aa5b1" strokeDasharray="3 3" />}
        {windows.map((w, i) => {
          const half = i === 0 ? (x(windows[1]) - x(w)) / 2 : i === last ? (x(w) - x(windows[i - 1])) / 2 : (x(windows[i + 1]) - x(windows[i - 1])) / 4;
          return <rect key={w} x={x(w) - half} y={T} width={half * 2} height={H - T - B} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />;
        })}
      </svg>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[14px]" aria-hidden="true">
        {narrow && labels.map((l) => <li key={l.text} className="flex items-center gap-1.5"><span className="inline-block w-5" style={l.color === C.worst ? { borderTop: `3px dashed ${l.color}` } : { height: 3, background: l.color }} />{l.text}</li>)}
        <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-5" style={{ background: C.band }} />Shaded: middle half of matches</li>
      </ul>
      {hover !== null && (
        <div className="chart-tip" style={{ left: `${(x(windows[hover]) / W) * 100}%`, top: `${(T / H) * 100 + 4}%`, transform: "translate(-50%, 0)" }}>
          <strong>{windows[hover]}-minute peak</strong><br />
          Worst case {band[hover].p90.toFixed(1)} · typical {band[hover].p50.toFixed(1)} {unit}<br />
          Middle half of players {band[hover].p25.toFixed(1)}–{band[hover].p75.toFixed(1)}
          {session && <><br />{sessionLabel}: {session[hover] === null ? "not enough data" : `${(session[hover] as number).toFixed(1)} ${unit}`}</>}
        </div>
      )}
    </figure>
    </div>
  );
}

export function niceStep(raw: number) {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}
