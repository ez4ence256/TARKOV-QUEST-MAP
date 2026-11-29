// Sorties des maps (extracts, coops, transits) : classement, fusion des doublons,
// libellés. Fonctions pures, testées dans exits.test.ts.

import type { MapExit, MapSwitch } from "../types";
import type { RawBounds } from "../map/calibration";
import { tr } from "./i18n";

/** L'API n'a pas de champ « coop » : seul le nom anglais l'indique (« (Co-op) » ou « (Co-Op) »). */
export const isCoopName = (nameEn: string) => /\(\s*co-?op\s*\)/i.test(nameEn);

/** Factions d'après le champ de l'API (pmc, scav, shared ; absent = non précisé). */
export function factionsOf(raw: string | null | undefined): MapExit["factions"] {
  if (raw === "pmc") return ["pmc"];
  if (raw === "scav") return ["scav"];
  if (raw === "shared") return ["pmc", "scav"];
  return [];
}

/** Distance horizontale sous laquelle deux sorties de même nom sont la même sortie. */
const SAME_EXIT_DISTANCE = 5;

/**
 * L'API liste souvent la même sortie deux fois (une ligne PMC, une ligne Scav, au même
 * endroit). On les fusionne : une seule pastille, factions réunies.
 */
export function mergeExits(exits: MapExit[]): MapExit[] {
  const merged: MapExit[] = [];
  for (const exit of exits) {
    const twin = merged.find(
      (m) =>
        m.kind === exit.kind &&
        m.nameEn === exit.nameEn &&
        Math.hypot(m.position.x - exit.position.x, m.position.z - exit.position.z) < SAME_EXIT_DISTANCE,
    );
    if (!twin) {
      merged.push({ ...exit, factions: [...exit.factions] });
      continue;
    }
    for (const f of exit.factions) if (!twin.factions.includes(f)) twin.factions.push(f);
    twin.factions.sort();
    if (exit.top !== undefined) twin.top = Math.max(twin.top ?? exit.top, exit.top);
    if (exit.bottom !== undefined) twin.bottom = Math.min(twin.bottom ?? exit.bottom, exit.bottom);
  }
  return merged;
}

export type ExitIconKind = "extract" | "pmc" | "scav" | "shared" | "coop" | "transit";

/** Icône d'une sortie : coop et transit priment ; sinon d'après les factions (aucune : icône générique). */
export function exitIconKind(exit: Pick<MapExit, "kind" | "factions">): ExitIconKind {
  if (exit.kind !== "extract") return exit.kind;
  const pmc = exit.factions.includes("pmc");
  const scav = exit.factions.includes("scav");
  if (pmc && scav) return "shared";
  return pmc ? "pmc" : scav ? "scav" : "extract";
}

/** Spawn PMC : un point de joueur (pas de bot) ouvert aux PMC, seul ou avec les Scavs (« all »). */
export function isPmcSpawn(s: { sides?: unknown; categories?: unknown }): boolean {
  const has = (v: unknown, ...names: string[]) => Array.isArray(v) && names.some((n) => v.includes(n));
  return has(s.categories, "player") && has(s.sides, "pmc", "all");
}

/** Regroupe (glouton) les points à moins de `dist` m en x/z et de même étage ; position = moyenne du groupe. */
export function mergeNearSpawns<T extends { x: number; y: number; z: number }>(
  points: T[],
  dist: number,
  levelOf: (p: T) => unknown = () => 0,
): { x: number; y: number; z: number; count: number }[] {
  const groups: { sx: number; sy: number; sz: number; count: number; first: T }[] = [];
  for (const p of points) {
    const g = groups.find(
      (g) => levelOf(g.first) === levelOf(p) && Math.hypot(g.sx / g.count - p.x, g.sz / g.count - p.z) < dist,
    );
    if (g) {
      g.sx += p.x;
      g.sy += p.y;
      g.sz += p.z;
      g.count++;
    } else groups.push({ sx: p.x, sy: p.y, sz: p.z, count: 1, first: p });
  }
  return groups.map((g) => ({ x: g.sx / g.count, y: g.sy / g.count, z: g.sz / g.count, count: g.count }));
}

export type SpawnRole = "mine" | "nearby" | "other";

/** Rôle de chaque spawn selon « mon spawn » (indice, ou null) : lui-même, à moins de `radius` m en x/z, ou loin. */
export function spawnRoles(points: { x: number; z: number }[], mine: number | null, radius: number): SpawnRole[] {
  const m = mine === null ? undefined : points[mine];
  return points.map((p, i) => (!m ? "other" : i === mine ? "mine" : Math.hypot(p.x - m.x, p.z - m.z) < radius ? "nearby" : "other"));
}

/** Une porte à deux serrures (même clé, à moins de `dist` m en x/z, même hauteur à 2 m près) = un seul point. */
export function mergeNearLocks<T extends { key: string; position: { x: number; y: number; z: number } }>(locks: T[], dist: number): T[] {
  const kept: T[] = [];
  for (const l of locks) {
    const twin = kept.some(
      (k) =>
        k.key === l.key &&
        Math.hypot(k.position.x - l.position.x, k.position.z - l.position.z) < dist &&
        Math.abs(k.position.y - l.position.y) < 2,
    );
    if (!twin) kept.push(l);
  }
  return kept;
}

export interface ActivationPoint {
  id: string;
  name: string;
  position: MapSwitch["position"];
  /** Rang dans la chaîne (1 = racine) sur `total` interrupteurs. */
  step: number;
  total: number;
  exitId: string;
  exitName: string;
}

// les données tarkov.dev rattachent mal les switches aux sorties ; on prend la sortie la plus proche de la chaîne
const MATCH_RADIUS = 15;
/** Boutons intérieurs et déclencheurs : pas des étapes à faire. */
const IGNORED_SWITCH = /floor_button|water_plane|disable_alarm|urinal|buffer_trigger/i;

/**
 * Chaînes d'activation : racine (activatedBy faux) puis les interrupteurs qu'elle active, en
 * ignorant les boutons intérieurs. Chaque chaîne va à la sortie la plus proche d'un de ses
 * interrupteurs (x/z) si elle est à moins de MATCH_RADIUS m ; sinon elle n'est pas montrée.
 */
export function activationPoints(exits: Pick<MapExit, "id" | "name" | "kind" | "position">[], switches: MapSwitch[]): ActivationPoint[] {
  const usable = switches.filter((s) => !IGNORED_SWITCH.test(s.name));
  const byId = new Map(usable.map((s) => [s.id, s]));
  const doors = exits.filter((e) => e.kind !== "transit");
  const seen = new Set<string>();
  const points: ActivationPoint[] = [];
  for (const root of usable.filter((s) => !s.activatedBy)) {
    const chain: MapSwitch[] = [];
    const queue = [root];
    while (queue.length) {
      const s = queue.shift()!;
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      chain.push(s);
      for (const next of s.activates) if (byId.has(next)) queue.push(byId.get(next)!);
    }
    let best: { exit: (typeof doors)[number]; d: number } | null = null;
    for (const s of chain)
      for (const exit of doors) {
        const d = Math.hypot(s.position.x - exit.position.x, s.position.z - exit.position.z);
        if (!best || d < best.d) best = { exit, d };
      }
    if (!best || best.d >= MATCH_RADIUS) continue;
    chain.forEach((s, i) =>
      points.push({ id: s.id, name: s.name, position: s.position, step: i + 1, total: chain.length, exitId: best!.exit.id, exitName: best!.exit.name }),
    );
  }
  return points;
}

/** Libellé de l'étape d'après le nom de l'interrupteur dans les données. */
export function switchStepLabel(name: string): string {
  if (/power/i.test(name)) return tr("courant", "power");
  if (/call_button/i.test(name)) return tr("appeler l'ascenseur", "call the elevator");
  if (/floor_button/i.test(name)) return tr("bouton dans l'ascenseur", "elevator button");
  if (/console/i.test(name)) return tr("console", "console");
  if (/lever|electric_switcher/i.test(name)) return tr("levier / interrupteur", "lever / switch");
  return tr("interrupteur", "switch");
}

/** Sorties à afficher : sans les sorties Scav seules quand la case « Extracts Scav » est décochée. */
export function visibleExits<T extends Pick<MapExit, "kind" | "factions">>(exits: T[], showScav: boolean): T[] {
  return showScav ? exits : exits.filter((e) => exitIconKind(e) !== "scav");
}

/** Part de la taille de la map tolérée hors emprise (relevé : sorties réelles à 4 % au plus, aberrantes à 119 % et plus). */
const OFF_MAP_MARGIN = 0.5;

/**
 * Retire les sorties très loin hors de la map (Point zéro : « Barrage ONU » et « Bunker scav » sont
 * à plus d'une largeur de map, donnée de l'API telle quelle). Une sortie juste au bord reste.
 */
export function exitsNearMap<T extends Pick<MapExit, "position">>(exits: T[], bounds: RawBounds | undefined): T[] {
  if (!bounds) return exits;
  const [[x1, z1], [x2, z2]] = bounds;
  const mx = Math.abs(x2 - x1) * OFF_MAP_MARGIN;
  const mz = Math.abs(z2 - z1) * OFF_MAP_MARGIN;
  return exits.filter(
    ({ position: { x, z } }) =>
      x >= Math.min(x1, x2) - mx && x <= Math.max(x1, x2) + mx && z >= Math.min(z1, z2) - mz && z <= Math.max(z1, z2) + mz,
  );
}

export function factionLabel(factions: MapExit["factions"]): string {
  if (factions.length === 2) return tr("PMC et Scav", "PMC and Scav");
  if (factions[0] === "pmc") return "PMC";
  if (factions[0] === "scav") return "Scav";
  return tr("non précisée par les données", "not specified by the data");
}

// getters : la langue est lue à chaque accès, pas à l'import
export const EXIT_KIND_LABELS: Record<MapExit["kind"], string> = {
  get extract() {
    return tr("Sortie", "Exit");
  },
  get coop() {
    return tr("Sortie coop (PMC + Scav ensemble)", "Co-op exit (PMC + Scav together)");
  },
  get transit() {
    return tr("Transit", "Transit");
  },
};
