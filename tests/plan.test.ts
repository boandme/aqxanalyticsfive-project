import { describe, expect, it } from "vitest";
import index from "@/public/data/index.json";
import norms from "@/data/norms.json";
import validation from "@/data/validation.json";
import { METRICS, WINDOWS, percentile, rows, target, trust, type IndexMatch } from "@/lib/plan";

const idx = index as unknown as IndexMatch[];
const N = norms as unknown as { groups: Record<string, { n: number; players: number; metrics: Record<string, Record<string, { p50: number; p90: number }>> }> };

describe("next-session targets", () => {
  it("percentile matches numpy's linear method", () => {
    expect(percentile([1, 2, 3, 4], 50)).toBe(2.5);
    expect(percentile([10, 20, 30, 40, 50], 90)).toBe(46);
  });
  it("rebuilds the published norms from the match index", () => {
    for (const g of Object.keys(N.groups)) {
      expect(rows(idx, g).length).toBe(N.groups[g].n);
      for (const k of METRICS) for (const w of [1, 3, 10]) {
        const t = target(idx, g, k, w, 50);
        expect(t.p90).toBeCloseTo(N.groups[g].metrics[k][String(w)].p90, 1);
        expect(t.p50).toBeCloseTo(N.groups[g].metrics[k][String(w)].p50, 1);
        expect(t.players).toBe(N.groups[g].players);
      }
    }
  });
  it("gives an interval that contains the target and is the same on every run", () => {
    const a = target(idx, "Full Back", "hsr", 3);
    const b = target(idx, "Full Back", "hsr", 3);
    expect(a).toEqual(b);
    expect(a.lo).toBeLessThanOrEqual(a.p90);
    expect(a.hi).toBeGreaterThanOrEqual(a.p90);
    expect(a.hi - a.lo).toBeGreaterThan(0);
  });
  it("is less certain with fewer players", () => {
    const wide = target(idx, "Wide Attacker", "hsr", 3);
    const all = target(idx, "All outfield", "hsr", 3);
    expect((wide.hi - wide.lo) / wide.p90).toBeGreaterThan((all.hi - all.lo) / all.p90);
  });
  it("trusts one session for distance, two for high-speed running, none for sprinting", () => {
    const r = (validation as unknown as { reliability: Record<string, { withinCV: number }> }).reliability;
    expect(trust("dist", r).verdict).toBe("one");
    expect(trust("hsr", r).verdict).toBe("two");
    expect(trust("spr", r).verdict).toBe("guide");
    expect(trust("acc", r).verdict).toBe("guide");
  });
  it("covers every window", () => expect(WINDOWS).toEqual([1, 2, 3, 4, 5, 6, 8, 10]));
});
