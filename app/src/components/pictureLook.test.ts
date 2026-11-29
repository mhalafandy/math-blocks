import { describe, expect, it } from "vitest";
import { alignChars } from "./pictureLook";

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
