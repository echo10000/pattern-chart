import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gradeFromStrength, gradeWhy } from "./grade";
import type { DetectedItem } from "../types";

describe("entry grades", () => {
  it("maps the detector strength range onto 1 through 10", () => {
    const expected: Array<[number, number]> = [
      [4, 1],
      [5, 2],
      [6, 3],
      [7, 4],
      [8, 6],
      [9, 7],
      [10, 8],
      [11, 9],
      [12, 10],
    ];
    for (const [strength, grade] of expected) {
      assert.equal(gradeFromStrength(strength), grade, `strength ${strength}`);
    }
  });

  it("clamps scores outside the usual range", () => {
    assert.equal(gradeFromStrength(1), 1);
    assert.equal(gradeFromStrength(20), 10);
  });

  it("describes which conditions lined up", () => {
    const item = {
      reasons: [
        "Price broke above the last swing high, so the uptrend is still in place.",
        "Price came back to support near 1.08000.",
        "Price first dipped below a recent low and then closed back above it.",
        "Hammer / Pin Bar confirmed the bounce.",
      ],
      why: "",
    } as DetectedItem;
    assert.equal(gradeWhy(item), "trend agrees, reacted at a zone, swept liquidity, candle confirmed");
  });
});
