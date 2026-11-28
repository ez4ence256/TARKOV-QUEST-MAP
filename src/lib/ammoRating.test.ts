import { describe, expect, it } from "vitest";
import { ammoRating } from "./ammoRating";

describe("ammoRating", () => {
  it("monte avec la pénétration et descend avec la classe", () => {
    expect([3, 4, 5, 6].map((c) => ammoRating(31, c))).toEqual([5, 3, 1, 0]);
    expect(ammoRating(70, 1)).toBe(6);
    for (let c = 1; c <= 6; c++) for (let p = 0; p < 90; p++) expect(ammoRating(p + 1, c)).toBeGreaterThanOrEqual(ammoRating(p, c));
  });
  it("seuils aux bornes (classe 4 = 40)", () => {
    const at = (diff: number) => ammoRating(40 + diff, 4);
    expect([5, 4, 0, -1, -5, -6, -10, -11, -15, -16, -20, -21].map(at)).toEqual([6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1, 0]);
  });
});
