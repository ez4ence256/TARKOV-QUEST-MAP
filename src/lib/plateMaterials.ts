/** Matériaux de plaques classés par score moyen hors classe décroissant (`scores` : armorScores, sans les 45 points de la classe, remis sur 100), avec durabilité effective et choc moyens. */
export function rankPlateMaterials(armor: { id: string; kind: string; class: number; material: string | null; effDur?: number; bluntThroughput: number }[], scores: Map<string, number>) {
  const sums = new Map<string, { score: number; eff: number; blunt: number; n: number }>();
  for (const a of armor) {
    const score = scores.get(a.id);
    if (a.kind !== "plate" || !a.material || a.effDur === undefined || score === undefined) continue;
    const s = sums.get(a.material) ?? { score: 0, eff: 0, blunt: 0, n: 0 };
    sums.set(a.material, { score: s.score + ((score - (45 * a.class) / 6) * 100) / 55, eff: s.eff + a.effDur, blunt: s.blunt + a.bluntThroughput, n: s.n + 1 });
  }
  return [...sums].map(([material, s]) => ({ material, score: s.score / s.n, effDur: s.eff / s.n, blunt: s.blunt / s.n })).sort((a, b) => b.score - a.score);
}
