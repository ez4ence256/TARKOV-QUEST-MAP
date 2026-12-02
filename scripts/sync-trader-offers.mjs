// Ce que vendent les marchands, par niveau de loyauté, comme l'écran marchand du jeu, depuis
// json.tarkov.dev (un fichier par mode, les prix et barters du PvE diffèrent) :
// src/data/trader-offers-<mode>.json = {
//   levels:  { marchand: [[niveau, niveau PMC requis, réputation requise, somme dépensée requise]…] },
//   currency: { marchand: devise de ses prix et de la somme dépensée (RUB, USD…) },
//   cash:    [[marchand, objet, niveau, prix, devise, quête qui débloque | "story:<chapitre>" | null, limite d'achat]…],
//   barters: [[marchand, objet, niveau, quantité reçue, [[objet demandé, quantité]…], quête | null, limite]…],
// }
// Usage : npm run sync:traders
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Déblocages des chapitres de la main story (tarkov.dev ne les connaît pas) : lignes
// « * Unlocks purchase of [[Objet]] at [[Marchand]] LL1 » des pages des chapitres du wiki anglais.
const wiki = async (params) => {
  const url = `https://escapefromtarkov.fandom.com/api.php?${new URLSearchParams({ format: "json", formatversion: "2", redirects: "1", ...params })}`;
  return (await (await fetch(url, { headers: { "User-Agent": "tarkov-quest-planner sync" } })).json()).parse;
};
const chapters = (await wiki({ action: "parse", page: "Story chapters", prop: "links" })).links.filter((l) => l.exists).map((l) => l.title);
const storyUnlocks = []; // [chapitre, nom anglais de l'objet, nom du marchand, niveau]
for (const chapter of chapters) {
  const { wikitext } = await wiki({ action: "parse", page: chapter, prop: "wikitext" });
  for (const m of wikitext.matchAll(/Unlocks (?:purchase|barter) of \[\[([^\]|]+)(?:\|[^\]]*)?\]\] at \[\[([^\]|]+)[^\]]*\]\] LL(\d)/gi)) {
    storyUnlocks.push([chapter, m[1].replace(/ \([^)]*\)$/, "").trim(), m[2].trim(), Number(m[3])]);
  }
}
console.log(`chapitres : ${chapters.length}, déblocages : ${JSON.stringify(storyUnlocks)}`);

for (const mode of ["regular", "pve", "pvp-season"]) {
  const get = async (path) => (await (await fetch(`https://json.tarkov.dev/${mode}/${path}`)).json()).data;
  const [traders, items, barters] = await Promise.all([get("traders"), get("items"), get("barters")]);
  const levels = {};
  const currency = {};
  for (const t of Object.values(traders)) {
    levels[t.id] = t.levels.map((l) => [l.level, l.requiredPlayerLevel, l.requiredReputation, l.requiredCommerce]);
    currency[t.id] = t.currency;
  }
  const cash = [];
  for (const item of Object.values(items.items)) {
    for (const o of item.buyFromTrader ?? []) cash.push([o.trader, item.id, o.minTraderLevel ?? 1, o.price, o.currency, o.taskUnlock ?? null, o.buyLimit ?? 0]);
  }
  const bart = Object.values(barters)
    .filter((b) => b.trader && b.offeredItem?.item)
    .map((b) => [b.trader, b.offeredItem.item, b.minTraderLevel ?? 1, b.offeredItem.count ?? 1, (b.requiredItems ?? []).map((r) => [r.item, Math.round((r.count ?? 1) * 100) / 100]), b.taskUnlock ?? null, b.buyLimit ?? 0]);
  // offre sans quête, même objet (nom anglais), même marchand et même niveau qu'un déblocage de chapitre
  const [en, tradersEn] = await Promise.all([get("items_en"), get("traders_en")]);
  const traderName = Object.fromEntries(Object.values(traders).map((t) => [t.id, tradersEn[t.name] ?? t.name]));
  for (const offers of [cash, bart]) {
    for (const o of offers) {
      if (o[5]) continue;
      const hit = storyUnlocks.find(([, item, trader, level]) => en[`${o[1]} Name`] === item && traderName[o[0]] === trader && o[2] === level);
      if (hit) o[5] = `story:${hit[0]}`;
    }
  }
  const out = join(root, "src", "data", `trader-offers-${mode}.json`);
  writeFileSync(out, JSON.stringify({ levels, currency, cash, barters: bart }));
  console.log(`${mode} : ${cash.length} achats, ${bart.length} barters -> ${out}`);
}
