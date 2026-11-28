import { expect, it } from "vitest";
import { armorScores } from "./armorScore";

const row = (id: string, o: object = {}) => ({ id, kind: "plate", class: 6, effDur: 100, bluntThroughput: 0.2, ergoPenalty: -0.01, speedPenalty: 0, turnPenalty: 0, ...o });

it("meilleure plaque = 100, pire basse, gilets sans note, kinds séparés", () => {
  const s = armorScores([
    row("best"),
    row("worst", { class: 3, effDur: 50, bluntThroughput: 0.4, ergoPenalty: -0.05 }),
    row("vest", { kind: "vest", effDur: undefined }),
    row("helmet", { kind: "helmet", class: 4, effDur: 10 }),
  ]);
  expect(s.get("best")).toBe(100);
  expect(s.get("worst")).toBe(Math.round(45 / 2));
  expect(s.has("vest")).toBe(false);
  expect(s.get("helmet")).toBe(Math.round(30 + 15 + 10)); // seul de son type : norm = 0 sauf choc et gêne inversés
});
