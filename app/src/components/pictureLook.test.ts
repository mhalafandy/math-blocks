import { describe, expect, it } from "vitest";
import { parseLatex } from "@mathblocks/math-latex";
import { alignChars, caretAt, fillEmptySlots } from "./pictureLook";

describe("picture look: MathLive's characters matched to the picture's", () => {
  it("matches in order and skips what only one side has", () => {
    // MathLive: A 1 = V ∫ x 2 ; picture: A 1 = ∫ V x 2 (limits after the operator) and an extra rule.
    const ml = ["A", "1", "=", "∫", "V", "x", "2"];
    const pic = ["A", "1", "=", "∫", "V", "x", "2"];
    expect([...alignChars(ml, pic)]).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const m = alignChars(["a", "b", "c"], ["a", "x", "c"]);
    expect([...m]).toEqual([0, -1, 2]);
  });
  it("handles empty sides", () => {
    expect([...alignChars([], ["a"])]).toEqual([-1]);
    expect([...alignChars(["a"], [])]).toEqual([]);
  });
});

describe("picture look: the caret on a new, empty line", () => {
  // x & = a \\ & (empty): offsets 1 first[0,0], 2 x, 3 first[0,1], 4 =, 5 a, 6 first[1,0], 7 first[1,1], 8 the array.
  type A = { type: string; parent?: A; parentBranch?: [number, number]; rows?: A[][][]; branch: () => undefined };
  const at = (type: string, r: number, c: number): A => ({ type, parentBranch: [r, c], branch: () => undefined });
  const atoms: A[] = [{ type: "first", branch: () => undefined }, at("first", 0, 0), at("mord", 0, 0), at("first", 0, 1), at("mrel", 0, 1), at("mord", 0, 1), at("first", 1, 0), at("first", 1, 1)];
  const arr: A = { type: "array", rows: [[[atoms[1]!, atoms[2]!], [atoms[3]!, atoms[4]!, atoms[5]!]], [[atoms[6]!], [atoms[7]!]]], branch: () => undefined };
  atoms.push(arr);
  for (const a of atoms.slice(1, 8)) a.parent = arr;
  const model = { root: atoms[0]!, atoms, offsetOf: (a: A) => atoms.indexOf(a) };
  const extent = [undefined, undefined, { x: 0, y: 0, w: 10, h: 10 }, undefined, { x: 12, y: 0, w: 8, h: 10 }, { x: 22, y: 0, w: 8, h: 10 }];
  const map = { own: extent, extent, first: [], leaves: [], leafChar: [], model, font: [] } as unknown as Parameters<typeof caretAt>[0];

  it("goes down one line, at the alignment point of its column", () => {
    // Line pitch 1.3 × 10 below the first line's middle (5), caret 0.7 × 10 tall.
    expect(caretAt(map, 7, 10)).toEqual({ x: 12, y: 18 - 3.5, h: 7 });
    expect(caretAt(map, 6, 10)).toEqual({ x: 10, y: 18 - 3.5, h: 7 });
  });
});

describe("picture look: the caret is as tall as the text where it is", () => {
  // x^{2}: offsets 0 first (line), 1 x, 2 first (superscript), 3 "2", 4 the scripts atom.
  type A = { type: string; parent?: A; parentBranch?: string; branch: (n: string) => A[] | undefined };
  const lists: Record<string, A[]> = {};
  const mk = (type: string): A => ({ type, branch: (n) => lists[`${type}:${n}`] });
  const root = mk("root");
  const atoms = [mk("first"), mk("mord"), mk("first"), mk("mord"), mk("subsup")];
  lists["root:body"] = [atoms[0]!, atoms[1]!, atoms[4]!];
  lists["subsup:superscript"] = [atoms[2]!, atoms[3]!];
  for (const a of lists["root:body"]) Object.assign(a, { parent: root, parentBranch: "body" });
  for (const a of lists["subsup:superscript"]) Object.assign(a, { parent: atoms[4], parentBranch: "superscript" });
  const model = { root, atoms, offsetOf: (a: A) => atoms.indexOf(a) };
  const extent = [undefined, { x: 0, y: 2, w: 5, h: 8 }, undefined, { x: 5, y: 0, w: 3, h: 4 }, { x: 0, y: 0, w: 8, h: 10 }];
  const font = [undefined, { base: 10, size: 10 }, undefined, { base: 5, size: 6 }];
  const map = { own: extent, extent, first: [], leaves: [], leafChar: [], model, font } as unknown as Parameters<typeof caretAt>[0];

  it("smaller in a superscript, on its baseline", () => {
    expect(caretAt(map, 3, 10)).toEqual({ x: 8, y: 5 - 0.78 * 6, h: 6 });
    // At the start of the superscript: the size of what is in it.
    expect(caretAt(map, 2, 10)).toEqual({ x: 5, y: 5 - 0.78 * 6, h: 6 });
  });
  it("back to the line's size after it", () => {
    expect(caretAt(map, 4, 10)).toEqual({ x: 8, y: 10 - 0.78 * 10, h: 10 });
  });
});

describe("picture look: empty slots drawn as placeholders", () => {
  type N = { kind: string; children?: N[]; num?: N; den?: N; arg?: N; sup?: N; text?: string };
  it("fills a numerator, denominator or script that is empty", () => {
    const root = fillEmptySlots(parseLatex("\\frac{a}{}+x^{}").root) as unknown as N;
    const frac = root.children!.find((n) => n.kind === "fraction")!;
    expect(frac.den!.children).toEqual([{ kind: "ident", text: "⬚" }]);
    expect(frac.num!.children!.length).toBe(1);
    expect(JSON.stringify(root)).toContain('"sup":{"kind":"row","children":[{"kind":"ident","text":"⬚"}]');
  });
  it("leaves a function's argument and the lines of a multi-line equation alone", () => {
    const f = fillEmptySlots(parseLatex("\\sin").root) as unknown as N;
    expect(JSON.stringify(f)).not.toContain("⬚");
    const al = fillEmptySlots(parseLatex("\\begin{aligned}x&=a\\\\&\\end{aligned}").root) as unknown as N;
    expect(JSON.stringify(al)).not.toContain("⬚");
  });
});
