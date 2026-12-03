import { describe, expect, it } from "vitest";
import { COMPACT_LIMITS_SCRIPTS, DEFAULT_LIMITS_SCRIPTS, DEFAULT_STYLE, isStandardLimitsScripts, limitGroupOf, normalizeStyle, readLimitsScripts, styleHash } from "../src";

describe("Limits and scripts in the document style", () => {
  it("an older style (without them) reads unchanged, with the same fingerprint", () => {
    const old = JSON.parse(JSON.stringify(DEFAULT_STYLE));
    const n = normalizeStyle(old);
    expect(n.global.limitsScripts).toBeUndefined();
    expect(styleHash(n)).toBe(styleHash(DEFAULT_STYLE));
  });
  it("the standard settings keep the fingerprint; any change gives a new one", () => {
    const std = { ...DEFAULT_STYLE, global: { ...DEFAULT_STYLE.global, limitsScripts: DEFAULT_LIMITS_SCRIPTS } };
    expect(styleHash(std)).toBe(styleHash(DEFAULT_STYLE));
    const compact = { ...DEFAULT_STYLE, global: { ...DEFAULT_STYLE.global, limitsScripts: COMPACT_LIMITS_SCRIPTS } };
    expect(styleHash(compact)).not.toBe(styleHash(DEFAULT_STYLE));
  });
  it("travels with the document: stored and read back the same", () => {
    const s = { ...DEFAULT_STYLE, global: { ...DEFAULT_STYLE.global, limitsScripts: COMPACT_LIMITS_SCRIPTS } };
    const back = normalizeStyle(JSON.parse(JSON.stringify(s)));
    expect(back.global.limitsScripts).toEqual(COMPACT_LIMITS_SCRIPTS);
  });
  it("reads damaged values safely (missing: standard; out of range: clamped)", () => {
    const r = readLimitsScripts({ limits: { integrals: { display: "sideways", lowerGap: 9 } }, scripts: { subDrop: "x", size: 0.1 } })!;
    expect(r.limits.integrals.display).toBe("beside");
    expect(r.limits.integrals.lowerGap).toBe(1);
    expect(r.scripts.subDrop).toBe(1);
    expect(r.scripts.size).toBe(0.4);
    expect(r.limits.sums).toEqual(DEFAULT_LIMITS_SCRIPTS.limits.sums);
    expect(readLimitsScripts(null)).toBeUndefined();
    expect(isStandardLimitsScripts({ ...DEFAULT_LIMITS_SCRIPTS, preset: "custom" })).toBe(true);
  });
  it("groups: contour integrals with integrals, products with sums", () => {
    expect(limitGroupOf("∮")).toBe("integrals");
    expect(limitGroupOf("∏")).toBe("sums");
    expect(limitGroupOf("⋃")).toBe("others");
  });
});
