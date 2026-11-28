interface Scored { id: string; kind: string; class: number; effDur?: number; bluntThroughput: number; ergoPenalty: number; speedPenalty: number; turnPenalty: number }

/** Note 0-100 : classe 45 %, durabilité effective 30 %, choc 15 %, gêne 10 % ; comparée aux armures du même type, gilets (sans effDur) exclus. */
export function armorScores(rows: Scored[]): Map<string, number> {
  const out = new Map<string, number>();
  const kinds = new Set(rows.map((r) => r.kind));
  for (const kind of kinds) {
    const group = rows.filter((r) => r.kind === kind && r.effDur !== undefined);
    // ergo, vitesse et rotation sont dans la même unité (fractions) : somme des valeurs absolues
    const gene = (r: Scored) => Math.abs(r.ergoPenalty) + Math.abs(r.speedPenalty) + Math.abs(r.turnPenalty);
    const norm = (f: (r: Scored) => number) => {
      const v = group.map(f);
      const min = Math.min(...v), max = Math.max(...v);
      return (r: Scored) => (max === min ? 0 : (f(r) - min) / (max - min));
    };
    const eff = norm((r) => r.effDur!), blunt = norm((r) => r.bluntThroughput), pen = norm(gene);
    for (const r of group) out.set(r.id, Math.round((45 * r.class) / 6 + 30 * eff(r) + 15 * (1 - blunt(r)) + 10 * (1 - pen(r))));
  }
  return out;
}
