import { describe, expect, it } from "vitest";
import { alignChars, caretAt } from "./pictureLook";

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
  const map = { own: extent, extent, first: [], leaves: [], leafChar: [], model } as unknown as Parameters<typeof caretAt>[0];

  it("goes down one line, at the alignment point of its column", () => {
    // Line pitch 1.3 × 10 below the first line's middle (5), caret 0.7 × 10 tall.
    expect(caretAt(map, 7, 10)).toEqual({ x: 12, y: 18 - 3.5, h: 7 });
    expect(caretAt(map, 6, 10)).toEqual({ x: 10, y: 18 - 3.5, h: 7 });
  });
});
