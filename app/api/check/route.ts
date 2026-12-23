import { NextResponse } from "next/server";
import normsJson from "@/data/norms.json";
import { parseCsv, type Norms } from "@/lib/mdp";
import { buildReport } from "@/lib/report";

const norms = normsJson as unknown as Norms;

export async function POST(req: Request) {
  let body: { group?: string; csv?: string; v?: number[] };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Send JSON: { group, csv } or { group, v }." }, { status: 400 }); }
  const group = body.group ?? "";
  const g = norms.groups[group];
  if (!g) return NextResponse.json({ error: `Choose a position: ${Object.keys(norms.groups).join(", ")}.` }, { status: 400 });
  let v: number[]; let meta: { unit?: string; hz?: number; rows?: number; warnings: string[] } = { warnings: [] };
  try {
    if (typeof body.csv === "string") {
      if (body.csv.length > 8_000_000) throw new Error("That file is over 8 MB. Export at 10 Hz or less, or trim it to the session.");
      const p = parseCsv(body.csv);
      v = p.v; meta = { unit: p.unit, hz: p.hz, rows: p.rows, warnings: p.warnings };
    } else if (Array.isArray(body.v)) {
      if (body.v.length > 6 * 3600) throw new Error("Session longer than 6 hours.");
      v = body.v.map((x) => (typeof x === "number" && x >= 0 && x <= 11 ? x : -1));
    } else throw new Error("Upload a CSV or choose an example session.");
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  const report = buildReport(v, g, group);
  return NextResponse.json({ group, meta, report, per90: g.per90, metrics: g.metrics, windows: norms.windows, n: g.n });
}
