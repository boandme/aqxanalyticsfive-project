import { NextResponse } from "next/server";
import norms from "@/data/norms.json";
import validation from "@/data/validation.json";

export function GET(req: Request) {
  const g = new URL(req.url).searchParams.get("group");
  const groups = norms.groups as Record<string, unknown>;
  if (g && !groups[g]) return NextResponse.json({ error: `Unknown group. Use one of: ${Object.keys(groups).join(", ")}` }, { status: 400 });
  return NextResponse.json(g ? { ...norms, groups: { [g]: groups[g] } } : { ...norms, validation });
}
