import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseLatex } from "@mathblocks/math-latex";
import { COMPACT_LIMITS_SCRIPTS, DEFAULT_LIMITS_SCRIPTS, DEFAULT_STYLE, type LimitsScripts } from "@mathblocks/math-core";
import { CLASSIC, renderSvg, loadFont, type FontSet } from "../src";

const STIX = new URL("../node_modules/@fontsource/stix-two-math/files/stix-two-math-latin-400-normal.woff", import.meta.url);

describe.skipIf(!existsSync(STIX))("Limits and scripts (document style)", () => {
  const stix = loadFont(readFileSync(STIX));
  const fonts: FontSet = { regular: stix, italic: stix, bold: stix, boldItalic: stix, math: stix };
  const draw = (latex: string, display: boolean, ls?: LimitsScripts) =>
    renderSvg(parseLatex(latex).root, { fonts, style: CLASSIC, display, mathStyle: { ...DEFAULT_STYLE, global: { ...DEFAULT_STYLE.global, ...(ls ? { limitsScripts: ls } : {}) } } });
  const leaf = (r: ReturnType<typeof draw>, ch: string, nth = 0) => r.leaves.filter((l) => l.ch === ch)[nth]!;
  const EQS = ["\\int_{V} x^2\\,dV", "\\sum_{i=1}^{n} a_i", "\\prod_{k=0}^{m} \\vec{b}_k^2", "\\oint_{C} f\\,ds + x_1^2"];

  it("the standard settings draw exactly as a style without them (older documents unchanged)", () => {
    for (const display of [true, false]) for (const l of EQS) expect(draw(l, display, DEFAULT_LIMITS_SCRIPTS).svg).toBe(draw(l, display).svg);
  });

  it("integral limits: above/below when chosen, beside by default", () => {
    const beside = draw("\\int_{V} f", true);
    expect(leaf(beside, "V").x).toBeGreaterThan(leaf(beside, "∫").x + leaf(beside, "∫").w * 0.4);
    const ls: LimitsScripts = { ...DEFAULT_LIMITS_SCRIPTS, preset: "custom", limits: { ...DEFAULT_LIMITS_SCRIPTS.limits, integrals: { ...DEFAULT_LIMITS_SCRIPTS.limits.integrals, display: "aboveBelow" } } };
    const under = draw("\\int_{V} f", true, ls);
    const op = leaf(under, "∫");
    expect(leaf(under, "V").y).toBeGreaterThan(op.y + op.h * 0.8);
    // \nolimits in the LaTeX still wins.
    const explicit = draw("\\int\\nolimits_{V} f", true, ls);
    expect(leaf(explicit, "V").x).toBeGreaterThan(leaf(explicit, "∫").x + leaf(explicit, "∫").w * 0.4);
  });

  it("compact: the integral's lower limit moves closer, sum limits closer, scripts tighter", () => {
    const d = draw("\\int_{V} x^2", true);
    const c = draw("\\int_{V} x^2", true, COMPACT_LIMITS_SCRIPTS);
    expect(leaf(c, "V").x).toBeLessThan(leaf(d, "V").x);
    expect(leaf(c, "V").y).toBeLessThan(leaf(d, "V").y);
    const sd = draw("\\sum_{i} a", true);
    const sc = draw("\\sum_{i} a", true, COMPACT_LIMITS_SCRIPTS);
    expect(leaf(sc, "i").y - leaf(sc, "∑").y).toBeLessThan(leaf(sd, "i").y - leaf(sd, "∑").y);
    // Superscript raised less: closer to the base's baseline.
    expect(leaf(c, "x").base - leaf(c, "2").base).toBeLessThan(leaf(d, "x").base - leaf(d, "2").base);
  });

  it("scripts: size, gap and the shift after an accented letter", () => {
    const base = DEFAULT_LIMITS_SCRIPTS;
    const big: LimitsScripts = { ...base, preset: "custom", scripts: { ...base.scripts, size: 0.8 } };
    expect(leaf(draw("x^2", false, big), "2").h).toBeGreaterThan(leaf(draw("x^2", false), "2").h);
    const gap: LimitsScripts = { ...base, preset: "custom", scripts: { ...base.scripts, gap: 0.1 } };
    expect(leaf(draw("x_1", false, gap), "1").x).toBeGreaterThan(leaf(draw("x_1", false), "1").x + 50);
    const acc: LimitsScripts = { ...base, preset: "custom", scripts: { ...base.scripts, accentShift: 0.1 } };
    expect(leaf(draw("\\vec{b}_1", false, acc), "1").x).toBeGreaterThan(leaf(draw("\\vec{b}_1", false), "1").x + 50);
    // Not after a plain letter.
    expect(leaf(draw("b_1", false, acc), "1").x).toBeCloseTo(leaf(draw("b_1", false), "1").x, 5);
  });
});
