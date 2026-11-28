import { expect, it } from "vitest";
import { rankPlateMaterials } from "./plateMaterials";

it("moyenne par matériau, meilleur score d'abord, plaques seulement", () => {
  const plate = (id: string, material: string, effDur: number | undefined, bluntThroughput: number, kind = "plate") => ({ id, kind, class: 6, material, effDur, bluntThroughput });
  const armor = [plate("a", "Ceramic", 60, 0.4), plate("b", "UHMWPE", 100, 0.2), plate("c", "UHMWPE", 200, 0.3), plate("d", "Ceramic", 80, 0.2), plate("e", "Aramid", 500, 0.1, "helmet"), plate("f", "Glass", undefined, 0.1)];
  const scores = new Map([["a", 55], ["b", 65], ["c", 85], ["d", 60], ["e", 99]]);
  const r = rankPlateMaterials(armor, scores);
  expect(r.map((m) => m.material)).toEqual(["UHMWPE", "Ceramic"]);
  expect(r[0].score).toBeCloseTo(((75 - 45) * 100) / 55); // classe 6 = 45 points retirés
  expect(r[0].effDur).toBe(150);
  expect(r[0].blunt).toBeCloseTo(0.25);
  expect(r[1].score).toBeCloseTo(((57.5 - 45) * 100) / 55);
});
