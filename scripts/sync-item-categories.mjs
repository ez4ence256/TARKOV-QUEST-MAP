// Catégories du flea (handbook du jeu) pour l'item finder, depuis json.tarkov.dev :
// src/data/item-categories.json = { cats: [[id, parent]…] dans l'ordre du flea, items: { feuille: [ids d'objets] } }.
// Les noms des catégories sont dans les fichiers de traductions déjà chargés par le finder (clé = id).
// Même téléchargement : src/data/ammo-armor.json = { calibers: [[id, nom lisible]…] dans l'ordre d'affichage, ammo: […], armor: […], noFlea: [ids interdits au marché] }
// pour les onglets Munitions et Armures d'Objets (sans noms : l'appli les a déjà dans les traductions).
// Usage : npm run sync:categories
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// ordre des catégories principales du flea ; les autres (objets de quête…) suivent
const ROOT_ORDER = ["barter-items", "gear", "weapon-parts-mods", "weapons", "ammo", "provisions", "medication", "keys", "info-items", "special-equipment", "maps", "money"];

const json = await (await fetch("https://json.tarkov.dev/regular/items")).json();
const all = Object.values(json.data.handbookCategories);
const rank = (c) => (ROOT_ORDER.includes(c.normalizedName) ? ROOT_ORDER.indexOf(c.normalizedName) : ROOT_ORDER.length);
const cats = [];
const visit = (c) => {
  cats.push([c.id, c.parent ?? null]);
  for (const id of c.children ?? []) visit(json.data.handbookCategories[id]);
};
all.filter((c) => !c.parent).sort((a, b) => rank(a) - rank(b)).forEach(visit);

const items = {};
for (const item of Object.values(json.data.items)) {
  const leaf = item.handbookCategories?.[0];
  if (leaf) (items[leaf] ??= []).push(item.id);
}
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "item-categories.json");
writeFileSync(out, JSON.stringify({ cats, items }));
console.log(`${cats.length} catégories, ${Object.values(items).flat().length} objets -> ${out}`);

// --- Munitions et armures ---
// calibres connus, dans l'ordre d'affichage (fusils à pompe, pistolets, PM, fusils, gros calibres) ; un calibre inconnu garde son id nettoyé, à la fin
const CALIBERS = [
  ["Caliber12g", "12/70"], ["Caliber20g", "20/70"], ["Caliber23x75", "23x75mm"],
  ["Caliber9x18PM", "9x18mm Makarov"], ["Caliber762x25TT", "7.62x25mm Tokarev"], ["Caliber9x19PARA", "9x19mm Parabellum"], ["Caliber9x21", "9x21mm Gyurza"],
  ["Caliber1143x23ACP", ".45 ACP"], ["Caliber127x33", ".50 AE"], ["Caliber9x33R", ".357 Magnum"],
  ["Caliber46x30", "4.6x30mm HK"], ["Caliber57x28", "5.7x28mm FN"],
  ["Caliber545x39", "5.45x39mm"], ["Caliber556x45NATO", "5.56x45mm NATO"], ["Caliber762x39", "7.62x39mm"], ["Caliber9x39", "9x39mm"], ["Caliber366TKM", ".366 TKM"],
  ["Caliber762x35", ".300 Blackout"], ["Caliber762x51", "7.62x51mm NATO"], ["Caliber762x54R", "7.62x54mmR"], ["Caliber68x51", "6.8x51mm"], ["Caliber58x42", "5.8x42mm"], ["Caliber784x49", ".308 Marlin Express"],
  ["Caliber86x70", ".338 Lapua Magnum"], ["Caliber93x64", "9.3x64mm"], ["Caliber127x55", "12.7x55mm"], ["Caliber127x99", ".50 BMG"],
  ["Caliber40x46", "40x46mm"],
];
// fusées de détresse et disque de jouet : pas des munitions de combat
const SKIP = new Set(["Caliber26x75", "Caliber20x1mm"]);
const caliberName = (id) => CALIBERS.find(([c]) => c === id)?.[1] ?? id.replace(/^Caliber/, "");

const ammo = [];
const armor = [];
const usedCalibers = new Set();
const plateSlots = (p) => (p.armorSlots ?? []).filter((s) => s.allowedPlates).length;
for (const item of Object.values(json.data.items)) {
  const p = item.properties;
  if (!p) continue;
  if (p.propertiesType === "ItemPropertiesAmmo") {
    // grenades et flashbangs écartés (damage 199 / 0) ; les chevrotines 40x46 restent
    if (SKIP.has(p.caliber) || (p.ammoType !== "bullet" && p.ammoType !== "buckshot") || !(p.damage > 0)) continue;
    usedCalibers.add(p.caliber);
    ammo.push({
      id: item.id, caliber: p.caliber, damage: p.damage, projectileCount: p.projectileCount, penetrationPower: p.penetrationPower, armorDamage: p.armorDamage,
      fragmentationChance: p.fragmentationChance, initialSpeed: p.initialSpeed, recoilModifier: p.recoilModifier, accuracyModifier: p.accuracyModifier,
      tracer: p.tracer, lightBleedModifier: p.lightBleedModifier, heavyBleedModifier: p.heavyBleedModifier,
    });
    continue;
  }
  const t = p.propertiesType;
  if (!["ItemPropertiesArmor", "ItemPropertiesChestRig", "ItemPropertiesHelmet", "ItemPropertiesArmorAttachment"].includes(t) || !(p.class > 0)) continue;
  const kind = t === "ItemPropertiesHelmet" ? "helmet" : t === "ItemPropertiesArmorAttachment" ? (item.types.includes("armorPlate") ? "plate" : "other") : "vest";
  const material = p.material ?? p.armorSlots?.find((s) => s.armorMaterial)?.armorMaterial ?? null;
  // durabilité effective = durabilité ÷ usure du matériau par balle ; absente si matériau inconnu ou pour un gilet (durabilité = plaques d'origine, autres matériaux)
  const wear = json.data.armorMaterials[material]?.destructibility;
  armor.push({
    id: item.id, kind, class: p.class, durability: p.durability, material, ...(wear > 0 && kind !== "vest" ? { effDur: Math.round(p.durability / wear) } : {}),
    zones: p.zones?.length ?? 0, ergoPenalty: p.ergoPenalty, speedPenalty: p.speedPenalty, turnPenalty: p.turnPenalty, bluntThroughput: p.bluntThroughput,
    armorSlots: kind === "vest" ? plateSlots(p) : 0,
  });
}
const byId = (a, b) => (a.id < b.id ? -1 : 1);
const rankOf = (id) => (CALIBERS.some(([c]) => c === id) ? CALIBERS.findIndex(([c]) => c === id) : CALIBERS.length);
const calibers = [...usedCalibers].sort((a, b) => rankOf(a) - rankOf(b) || (a < b ? -1 : 1)).map((id) => [id, caliberName(id)]);
const outAA = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "ammo-armor.json");
// noFlea : ids (munitions et armures gardées) interdits au marché, d'après le type « noFlea » de tarkov.dev
const noFlea = [...ammo, ...armor].filter((a) => json.data.items[a.id].types.includes("noFlea")).map((a) => a.id).sort();
writeFileSync(outAA, JSON.stringify({ calibers, ammo: ammo.sort(byId), armor: armor.sort(byId), noFlea }));
console.log(`${ammo.length} munitions (${calibers.length} calibres), ${armor.length} armures -> ${outAA}`);
const unmapped = calibers.filter(([id, n]) => !CALIBERS.some(([c]) => c === id) && n);
if (unmapped.length) console.warn("calibres non mappés :", unmapped.map(([id]) => id).join(", "));
