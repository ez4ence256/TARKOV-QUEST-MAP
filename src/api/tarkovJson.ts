// Récupération des données depuis l'API JSON publique de tarkov.dev.
//
// Format (déduit du code source, voir CREDITS.md) :
//  - https://json.tarkov.dev/<mode>/<endpoint>        -> { data, translations }
//  - https://json.tarkov.dev/<mode>/<endpoint>_<lang> -> { data: { cléDeTraduction: texte } }
// Les champs textuels du fichier principal (noms, descriptions…) contiennent des
// clés de traduction : on les remplace par le texte de la langue demandée, puis
// par l'anglais, puis par la clé elle-même (même logique que le site tarkov.dev,
// src/modules/api-request.mjs).

import { lightkeeperTaskIds } from "../lib/lightkeeper";
import type {
  ApiLocation,
  GameMap,
  GameMode,
  GamePosition,
  MapExit,
  PmcSpawn,
  MapLock,
  MapSwitch,
  Objective,
  TarkovData,
  Task,
  TaskDetails,
  TaskRewards,
  Trader,
} from "../types";
import { factionsOf, isCoopName, isPmcSpawn, mergeExits } from "../lib/exits";
import { tr } from "../lib/i18n";

export const API_BASE = "https://json.tarkov.dev/";
const FALLBACK_LANG = "en";
/** Début commun des images d'objets : retiré avant mise en cache (4 000 objets, ~100 Ko gagnés), remis par iconUrl. */
export const ICON_BASE = "https://assets.tarkov.dev/";
export const iconUrl = (stored: string) => (/^https?:/.test(stored) ? stored : ICON_BASE + stored);
const storedIcon = (url: string) => (url.startsWith(ICON_BASE) ? url.slice(ICON_BASE.length) : url);

type Dict = Record<string, unknown>;
type Translations = Record<string, string>;

export async function fetchJson(path: string, signal?: AbortSignal): Promise<Dict> {
  const res = await fetch(API_BASE + path, {
    cache: "no-cache",
    headers: { Accept: "application/json" },
    signal,
  });
  if (!res.ok) throw new Error(`${path} : HTTP ${res.status}`);
  return (await res.json()) as Dict;
}

/** Charge les traductions d'un endpoint ; renvoie {} si la langue n'existe pas. */
export async function fetchTranslations(path: string, lang: string, signal?: AbortSignal) {
  try {
    const json = await fetchJson(`${path}_${lang}`, signal);
    return (json.data ?? {}) as Translations;
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    console.warn(`Traductions ${lang} indisponibles pour ${path}`, error);
    return {};
  }
}

/**
 * Charge un endpoint et renvoie ses données + deux fonctions de traduction :
 * t (langue demandée, repli anglais) et tEn (anglais seul, pour la recherche bilingue).
 */
export async function fetchEndpoint(path: string, lang: string, signal?: AbortSignal) {
  const [main, primary, fallback] = await Promise.all([
    fetchJson(path, signal),
    fetchTranslations(path, lang, signal),
    lang === FALLBACK_LANG ? Promise.resolve({}) : fetchTranslations(path, FALLBACK_LANG, signal),
  ]);
  const english = (lang === FALLBACK_LANG ? primary : fallback) as Translations;
  const t = (key: unknown): string => {
    if (typeof key !== "string") return "";
    return primary[key] ?? english[key] ?? key;
  };
  const tEn = (key: unknown): string => {
    if (typeof key !== "string") return "";
    return english[key] ?? key;
  };
  return { data: (main.data ?? {}) as Dict, t, tEn };
}

// --- Lecture prudente des champs (le format n'est pas garanti par un schéma) ---

const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const asDict = (v: unknown): Dict => (v && typeof v === "object" ? (v as Dict) : {});
const asString = (v: unknown): string | null => (typeof v === "string" ? v : null);
/** Les collections sont des objets indexés par id, ou parfois des tableaux. */
const values = (v: unknown): Dict[] =>
  (Array.isArray(v) ? v : Object.values(asDict(v))).map(asDict);

function asPosition(v: unknown): GamePosition | null {
  const p = asDict(v);
  const x = Number(p.x);
  const y = Number(p.y ?? 0);
  const z = Number(p.z);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return { x, y: Number.isFinite(y) ? y : 0, z };
}

/** Variantes d'une même map (ids du jeu) : rattachées à la map de base et retirées de la liste. */
const MAP_VARIANTS: Record<string, string> = {
  "59fc81d786f774390775787e": "55f2d3fd4bdc2d5f408b4567", // Usine de nuit -> Usine
  "6a294a5b5eb5f9a1700417b7": "5b0fc42d86f7744a585f9105", // Le labo (Dark) -> Le labo
  "65b8d6f5cdde2479cb2a3125": "653e6760052c01c1c805532f", // Point zéro 21+ -> Point zéro
  "68236e8153654e8c1200798a": "653e6760052c01c1c805532f", // Ground Zero Tutoriel -> Point zéro
  "6a8dd1325e15a5ea2e010820": "55f2d3fd4bdc2d5f408b4567", // Usine infectée (Halloween) -> Usine
  "6a8dd0941fc6ba7a9505908f": "5b0fc42d86f7744a585f9105", // Labo infecté (Halloween) -> Le labo
};
/** Id de map, variante remplacée par sa map de base. */
const mapRef = (v: unknown): string | null => {
  const id = asString(v);
  return id && (MAP_VARIANTS[id] ?? id);
};

/** Extrait toutes les positions connues d'un objectif. */
function readLocations(obj: Dict): ApiLocation[] {
  const out: ApiLocation[] = [];
  // Zones (marquer, visiter, placer, tirer dans une zone…)
  for (const zone of values(obj.zones)) {
    const mapId = mapRef(zone.map);
    const position = asPosition(zone.position);
    if (!mapId || !position) continue;
    const outline = asArray(zone.outline)
      .map(asPosition)
      .filter((p): p is GamePosition => p !== null);
    const { top, bottom } = zone;
    out.push({
      mapId,
      position,
      outline: outline.length > 2 ? outline : undefined,
      ...(typeof top === "number" && typeof bottom === "number" ? { top, bottom } : {}),
    });
  }
  // Emplacements possibles d'un objet de quête à trouver
  for (const loc of values(obj.possibleLocations)) {
    const mapId = mapRef(loc.map);
    if (!mapId) continue;
    for (const raw of asArray(loc.positions)) {
      const position = asPosition(raw);
      if (position) out.push({ mapId, position, possible: true });
    }
  }
  // les variantes répètent les points de la map de base, parfois à quelques centimètres près
  const seen = new Set<string>();
  return out.filter((l) => {
    const key = `${l.mapId}|${l.possible ?? false}|${Math.round(l.position.x)}|${Math.round(l.position.z)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Quête liée à une map : un objectif qui a des zones sur cette map ne garde que celles-là. tarkov.dev
 * met parfois la même zone sur une autre map (Work Smarter, « secret exfil on Customs » : la zone
 * exit777 a aussi une position sur The Labyrinth).
 */
export function onTaskMap(locations: ApiLocation[], taskMap: string | null): ApiLocation[] {
  if (!taskMap || !locations.some((l) => l.mapId === taskMap)) return locations;
  return locations.filter((l) => l.mapId === taskMap);
}

/** Identifiant d'une référence, donnée soit comme chaîne, soit comme objet { id }. */
const refId = (v: unknown): string | null => asString(v) ?? asString(asDict(v).id);
const refIds = (v: unknown): string[] => asArray(v).map(refId).filter((id): id is string => id !== null);
const asNumber = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Champs complémentaires d'un objectif (quantité, objets, Find in raid, clés…), seulement s'ils existent. */
function readObjectiveExtras(obj: Dict): Partial<Objective> {
  const extras: Partial<Objective> = {};
  const count = asNumber(obj.count);
  if (count !== null) extras.count = count;
  const items = refIds(obj.items);
  if (items.length > 0) extras.itemIds = items;
  if (typeof obj.foundInRaid === "boolean") extras.foundInRaid = obj.foundInRaid;
  const questItem = refId(obj.questItem);
  if (questItem) extras.questItemId = questItem;
  const keys = asArray(obj.requiredKeys).map(refIds).filter((group) => group.length > 0);
  if (keys.length > 0) extras.requiredKeyIds = keys;
  const use = refIds(obj.useAny);
  if (use.length > 0) extras.useItemIds = use;
  const build = [...refIds([obj.item]), ...refIds(obj.containsAll)];
  if (obj.type === "buildWeapon" && build.length > 0) extras.buildItemIds = build;
  const marker = refId(obj.markerItem);
  if (marker) extras.markerItemId = marker;
  return extras;
}

function readRewards(raw: Dict, experience: unknown): TaskRewards | null {
  if (!raw || Object.keys(raw).length === 0) return null;
  return {
    experience: asNumber(experience) ?? 0,
    items: asArray(raw.items)
      .map(asDict)
      .map((r) => ({ itemId: refId(r.item) ?? "", count: asNumber(r.count) ?? 1 }))
      .filter((r) => r.itemId),
    standing: asArray(raw.traderStanding)
      .map(asDict)
      .map((r) => ({ traderId: refId(r.trader) ?? "", value: asNumber(r.standing) ?? 0 }))
      .filter((r) => r.traderId),
    offerUnlocks: asArray(raw.offerUnlock)
      .map(asDict)
      .map((r) => ({ itemId: refId(r.item) ?? "", traderId: refId(r.trader) ?? "", level: asNumber(r.level) ?? 0 }))
      .filter((r) => r.itemId),
    skills: asArray(raw.skillLevelReward)
      .map(asDict)
      .map((r) => ({ skill: asString(r.skill) ?? "", level: asNumber(r.level) ?? 0 }))
      .filter((r) => r.skill),
  };
}

function readDetails(raw: Dict, t: (k: unknown) => string): TaskDetails {
  return {
    taskRequirements: asArray(raw.taskRequirements)
      .map(asDict)
      .map((r) => ({ taskId: refId(r.task) ?? "", status: asArray(r.status).filter((s): s is string => typeof s === "string") }))
      .filter((r) => r.taskId),
    traderRequirements: asArray(raw.traderRequirements)
      .map(asDict)
      .map((r) => ({
        traderId: refId(r.trader) ?? "",
        type: asString(r.requirementType) ?? "",
        compare: asString(r.compareMethod) ?? "",
        value: asNumber(r.value) ?? 0,
      }))
      .filter((r) => r.traderId),
    neededKeys: asArray(raw.neededKeys)
      .map(asDict)
      .map((r) => ({ mapId: mapRef(refId(r.map)) ?? "", keyIds: refIds(r.keys) }))
      .filter((r) => r.keyIds.length > 0),
    rewards: readRewards(asDict(raw.finishRewards), raw.experience),
    failConditions: values(raw.failConditions).map((f) => ({
      type: asString(f.type) ?? "",
      // la clé de traduction est renvoyée telle quelle quand le texte manque : on la retire
      description: t(f.description) === asString(f.description) ? "" : t(f.description),
      ...(refId(f.task) ? { taskId: refId(f.task)!, status: asArray(f.status).filter((s): s is string => typeof s === "string") } : {}),
    })),
    restartable: raw.restartable === true,
  };
}

/** Sorties (extracts) et transits d'une map, doublons PMC/Scav fusionnés. */
function readExits(raw: Dict, t: (k: unknown) => string, tEn: (k: unknown) => string): MapExit[] {
  const exits: MapExit[] = [];
  const heights = (e: Dict) =>
    typeof e.top === "number" && typeof e.bottom === "number" ? { top: e.top, bottom: e.bottom } : {};
  for (const e of values(raw.extracts)) {
    const position = asPosition(e.position);
    if (!position) continue;
    const nameEn = tEn(e.name);
    exits.push({
      id: asString(e.id) ?? `${nameEn}@${position.x},${position.z}`,
      kind: isCoopName(nameEn) ? "coop" : "extract",
      name: t(e.name),
      nameEn,
      factions: factionsOf(asString(e.faction)),
      position,
      ...heights(e),
    });
  }
  for (const tr of values(raw.transits)) {
    const position = asPosition(tr.position);
    if (!position) continue;
    exits.push({
      id: `transit:${asString(tr.id) ?? `${position.x},${position.z}`}`,
      kind: "transit",
      name: t(tr.description),
      nameEn: tEn(tr.description),
      factions: [],
      position,
      ...heights(tr),
      ...(mapRef(tr.map) ? { destinationMapId: mapRef(tr.map)! } : {}),
    });
  }
  return mergeExits(exits);
}

/** Points de spawn PMC d'une map (on ne garde que position et zone, pour ne pas alourdir le cache). */
function readPmcSpawns(raw: Dict): PmcSpawn[] {
  return values(raw.spawns)
    .filter(isPmcSpawn)
    .flatMap((s) => {
      const p = asPosition(s.position);
      return p ? [{ ...p, zoneName: asString(s.zoneName) ?? "" }] : [];
    });
}

/** Serrures d'une map : on garde la clé, le type, le courant et la position. */
function readLocks(raw: Dict): MapLock[] {
  return values(raw.locks).flatMap((l) => {
    const position = asPosition(l.position);
    const key = asString(l.key);
    return position && key ? [{ key, lockType: asString(l.lockType) ?? "", needsPower: l.needsPower === true, position }] : [];
  });
}

/** Interrupteurs de la map. Le champ « switches » des sorties est faux : les chaînes se déduisent d'activatedBy / activates. */
function readSwitches(raw: Dict): MapSwitch[] {
  return values(raw.switches).flatMap((s) => {
    const id = asString(s.id);
    const position = asPosition(s.position);
    if (!id || !position) return [];
    const activates = values(s.activates).flatMap((a) => asString(a.switch) ?? []);
    return [{ id, name: asString(s.name) ?? "", activatedBy: asString(s.activatedBy), activates, position }];
  });
}

function readTask(raw: Dict, t: (k: unknown) => string, tEn: (k: unknown) => string): Task | null {
  const id = asString(raw.id);
  if (!id) return null;
  const taskMap = mapRef(raw.map) ?? mapRef(asDict(raw.map).id);
  const objectives: Objective[] = values(raw.objectives)
    .map((obj, index): Objective => ({
      id: asString(obj.id) ?? `${id}-obj-${index}`,
      type: asString(obj.type) ?? "unknown",
      description: t(obj.description),
      descriptionEn: tEn(obj.description),
      optional: obj.optional === true,
      mapIds: [...new Set(asArray(obj.maps).map(mapRef).filter((m): m is string => m !== null))],
      locations: onTaskMap(readLocations(obj), taskMap),
      ...readObjectiveExtras(obj),
    }));
  const faction = raw.factionName === "BEAR" || raw.factionName === "USEC" ? raw.factionName : undefined;
  const failedBy = [
    ...new Set(
      values(raw.failConditions)
        .filter((f) => f.type === "taskStatus" && asArray(f.status).includes("complete"))
        .map((f) => refId(f.task))
        .filter((x): x is string => !!x && x !== id),
    ),
  ];
  return {
    details: readDetails(raw, t),
    ...(faction ? { faction } : {}),
    ...(failedBy.length ? { failedBy } : {}),
    id,
    name: t(raw.name) || id,
    nameEn: tEn(raw.name) || id,
    normalizedName: asString(raw.normalizedName) ?? id,
    traderId: asString(raw.trader) ?? asString(asDict(raw.trader).id) ?? "",
    mapId: taskMap,
    minPlayerLevel: typeof raw.minPlayerLevel === "number" ? raw.minPlayerLevel : null,
    kappaRequired: raw.kappaRequired === true,
    lightkeeperRequired: false, // calculé après lecture de toutes les quêtes (fetchTarkovData)
    wikiLink: asString(raw.wikiLink),
    objectives,
  };
}

/**
 * Télécharge et normalise quêtes, maps et marchands pour un mode de jeu.
 * Seules les données utiles à l'app sont gardées (le fichier "maps" contient
 * aussi le loot, les conteneurs, etc., inutiles ici).
 */
export async function fetchTarkovData(
  gameMode: GameMode,
  lang: string,
  signal?: AbortSignal,
): Promise<TarkovData> {
  const [tasksRes, mapsRes, tradersRes] = await Promise.all([
    fetchEndpoint(`${gameMode}/tasks`, lang, signal),
    fetchEndpoint(`${gameMode}/maps`, lang, signal),
    fetchEndpoint(`${gameMode}/traders`, lang, signal),
  ]);

  const parsed = values(tasksRes.data.tasks)
    .map((raw) => readTask(raw, tasksRes.t, tasksRes.tEn))
    .filter((task): task is Task => task !== null);
  const lightkeeperIds = lightkeeperTaskIds(parsed);
  const tasks = parsed
    .map((task) => ({ ...task, lightkeeperRequired: lightkeeperIds.has(task.id) }))
    .sort((a, b) => a.name.localeCompare(b.name, lang));

  const maps: GameMap[] = values(mapsRes.data.maps)
    .map((m) => {
      const exits = readExits(m, mapsRes.t, mapsRes.tEn);
      return {
        id: asString(m.id) ?? "",
        name: mapsRes.t(m.name),
        nameEn: mapsRes.tEn(m.name),
        normalizedName: asString(m.normalizedName) ?? "",
        exits,
        spawns: readPmcSpawns(m),
        locks: readLocks(m),
        switches: readSwitches(m),
      };
    })
    .filter((m) => m.id && !MAP_VARIANTS[m.id])
    .sort((a, b) => a.name.localeCompare(b.name, lang));

  // traders : objet indexé par id directement sous "data"
  const traders: Trader[] = values(tradersRes.data)
    .map((tr) => ({
      id: asString(tr.id) ?? "",
      name: tradersRes.t(tr.name),
      normalizedName: asString(tr.normalizedName) ?? "",
      imageLink: asString(tr.imageLink),
    }))
    .filter((tr) => tr.id);

  if (tasks.length === 0) throw new Error(tr("L'API n'a renvoyé aucune quête.", "The API returned no quests."));

  const { names: itemNames, icons: itemIcons } = await readItems(gameMode, lang, tasks, tasksRes, signal, maps.flatMap((m) => m.locks ?? []).map((l) => l.key));

  return { gameMode, language: lang, fetchedAt: Date.now(), tasks, maps, traders, itemNames, itemIcons };
}

/** Objets cités par les quêtes : clés, objets à rendre ou à poser, marqueurs, récompenses. */
export function referencedItemIds(tasks: Task[]): Set<string> {
  const ids = new Set<string>();
  for (const task of tasks) {
    for (const o of task.objectives) {
      o.itemIds?.forEach((id) => ids.add(id));
      o.useItemIds?.forEach((id) => ids.add(id));
      o.buildItemIds?.forEach((id) => ids.add(id));
      o.requiredKeyIds?.flat().forEach((id) => ids.add(id));
      if (o.markerItemId) ids.add(o.markerItemId);
    }
    task.details?.neededKeys.forEach((k) => k.keyIds.forEach((id) => ids.add(id)));
    task.details?.rewards?.items.forEach((r) => ids.add(r.itemId));
    task.details?.rewards?.offerUnlocks.forEach((r) => ids.add(r.itemId));
  }
  return ids;
}

/**
 * Noms et images des objets utiles, dans la langue demandée. Les noms viennent du fichier
 * de traductions des objets (~1,7 Mo, clés "<id> Name"). Les images ne viennent plus du fichier
 * principal des objets (17 Mo) : iconSrc les déduit de l'id (<id>-icon.webp), les exceptions sont
 * dans src/data/item-icons.json. Seules les images des objets de quête (fichier des quêtes) sont gardées.
 */
async function readItems(
  gameMode: GameMode,
  lang: string,
  tasks: Task[],
  tasksRes: { data: Dict; t: (k: unknown) => string },
  signal?: AbortSignal,
  lockKeys: string[] = [], // noms des clés et cartes des serrures (infobulles des portes)
): Promise<{ names: Record<string, string>; icons: Record<string, string> }> {
  const names: Record<string, string> = {};
  const icons: Record<string, string> = {};
  for (const q of values(tasksRes.data.questItems)) {
    const id = asString(q.id);
    const name = tasksRes.t(q.name);
    if (id && name && name !== q.name) names[id] = name;
    const icon = asString(q.iconLink);
    if (id && icon) icons[id] = storedIcon(icon);
  }
  const translations = await fetchTranslations(`${gameMode}/items`, lang, signal);
  for (const id of [...referencedItemIds(tasks), ...lockKeys]) {
    const name = translations[`${id} Name`];
    if (name) names[id] = name;
  }
  return { names, icons };
}
