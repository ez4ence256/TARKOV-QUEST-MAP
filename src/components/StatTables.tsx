// Onglets Munitions et Armures de la fenêtre Objets : un petit tableau triable (SortTable) pour les deux.
// Données : src/data/ammo-armor.json (npm run sync:categories), chargées à la première ouverture d'un des deux onglets.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "../lib/i18n";
import { normalizeSearch } from "../lib/points";
import { UiIcon } from "./UiIcon";
import { armorScores } from "../lib/armorScore";
import { rankPlateMaterials } from "../lib/plateMaterials";
import { ammoRating } from "../lib/ammoRating";
import { loadAmmoArmor } from "../api/itemList";
import type { ListedItem } from "../api/itemList";
import { ItemThumb } from "./ItemThumb";

export interface AmmoRow {
  id: string; caliber: string; damage: number; projectileCount: number; penetrationPower: number; armorDamage: number; fragmentationChance: number;
  initialSpeed: number; recoilModifier: number; accuracyModifier: number; tracer: boolean; lightBleedModifier: number; heavyBleedModifier: number;
}
export interface ArmorRow {
  id: string; kind: "plate" | "vest" | "helmet" | "other"; class: number; durability: number; effDur?: number; material: string | null; zones: number;
  ergoPenalty: number; speedPenalty: number; turnPenalty: number; bluntThroughput: number; armorSlots: number;
}
export interface AmmoArmorFile { calibers: [string, string][]; ammo: AmmoRow[]; armor: ArmorRow[]; noFlea: string[] }

/** Tri : clés par priorité (la colonne cliquée passe devant, les précédentes restent en départage). */
type Sort = [string, "asc" | "desc"][];
interface Col<R> { key: string; label: string; short?: string; title?: string; val: (r: R) => number | string; cell: (r: R) => ReactNode }

/** `widths` : largeurs fixes des colonnes (sauf la première, qui prend le reste), pour aligner les tableaux entre eux. */
function SortTable<R extends { id: string }>({ label, cols, rows, sort, onSort, widths }: { label: string; cols: Col<R>[]; rows: R[]; sort: Sort; onSort: (s: Sort) => void; widths?: number[] }) {
  const sorted = [...rows].sort((a, b) => {
    for (const [key, dir] of sort) {
      const v = cols.find((c) => c.key === key)!.val;
      const x = v(a), y = v(b);
      const d = typeof x === "string" ? x.localeCompare(y as string) : (x as number) - (y as number);
      if (d) return dir === "asc" ? d : -d;
    }
    return 0;
  });
  const click = (key: string) => onSort([[key, sort[0][0] === key ? (sort[0][1] === "asc" ? "desc" : "asc") : key === cols[0].key ? "asc" : "desc"], ...sort.filter(([k]) => k !== key)]);
  return (
    <div className="stat-scroll">
      <table className={`stat-table${widths ? " stat-fixed" : ""}`} aria-label={label}>
        {widths && (
          <colgroup>
            <col />
            {widths.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
        )}
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.key} scope="col" title={c.title} aria-sort={sort[0][0] === c.key ? (sort[0][1] === "asc" ? "ascending" : "descending") : "none"}>
                <button title={c.short ? c.label : undefined} aria-label={c.short ? c.label : undefined} onClick={() => click(c.key)}>
                  {c.short ?? c.label}
                  {sort[0][0] === c.key && <span aria-hidden="true">{sort[0][1] === "asc" ? " ▲" : " ▼"}</span>}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.id}>
              {cols.map((c) => (
                <td key={c.key}>{c.cell(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Largeurs (px) des colonnes de munitions après le nom : Dég., Pén., Dég. arm., Frag, Vit., Recul, Préc., C1 à C6. */
const AMMO_WIDTHS = [44, 44, 56, 40, 44, 46, 54, 30, 30, 30, 30, 30, 30];
const MATERIALS: Record<string, [string, string]> = {
  Aramid: ["Aramide", "Aramid"], Ceramic: ["Céramique", "Ceramic"], Titan: ["Titane", "Titanium"], ArmoredSteel: ["Acier blindé", "Armored steel"],
  Combined: ["Combiné", "Combined"], Aluminium: ["Aluminium", "Aluminium"], Glass: ["Verre", "Glass"], UHMWPE: ["UHMWPE", "UHMWPE"],
};
export const material = (m: string | null) => (m && MATERIALS[m] ? tr(...MATERIALS[m]) : (m ?? ""));
const pct = (v: number) => `${+(v * 100).toFixed(1)} %`;
const signed = (v: number) => (v > 0 ? `+${v}` : `${v}`);

/** Filtre de classes à cases à cocher (plusieurs classes possibles) ; se ferme au clic dehors ou avec Échap. */
function ClassFilter({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  const sorted = [...value].sort();
  return (
    <span className="stat-class" ref={box} onKeyDown={(e) => e.key === "Escape" && open && (e.stopPropagation(), setOpen(false))}>
      <button className="btn btn-small stat-class-btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        {sorted.length === 0 ? tr("Toutes les classes", "All classes") : sorted.length === 1 ? tr(`Classe ${sorted[0]}`, `Class ${sorted[0]}`) : tr(`Classes ${sorted.join(", ")}`, `Classes ${sorted.join(", ")}`)} <span aria-hidden="true">▾</span>
      </button>
      {sorted.length > 0 && (
        <button className="btn btn-small stat-class-clear" aria-label={tr("Effacer le filtre de classe", "Clear the class filter")} onClick={() => onChange([])}>
          ×
        </button>
      )}
      {open && (
        <div className="stat-tip stat-class-menu">
          {[1, 2, 3, 4, 5, 6].map((c) => (
            <label key={c} className="check">
              <input type="checkbox" checked={value.includes(c)} onChange={(e) => onChange(e.target.checked ? [...value, c] : value.filter((v) => v !== c))} />
              {tr(`Classe ${c}`, `Class ${c}`)}
            </label>
          ))}
        </div>
      )}
    </span>
  );
}

/** Pastille « i » : matériaux de plaques du meilleur au pire (score hors classe), au survol, au focus et au toucher ; Échap la ferme. */
function MaterialInfo({ armor }: { armor: ArmorRow[] }) {
  const [open, setOpen] = useState(false);
  const list = rankPlateMaterials(armor, armorScores(armor));
  if (!list.length) return null;
  return (
    <span className="stat-info" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onKeyDown={(e) => e.key === "Escape" && open && (e.stopPropagation(), setOpen(false))}>
      <button className="btn btn-small stat-info-btn" aria-label={tr("Matériaux", "Materials")} aria-describedby="stat-materials" onClick={() => setOpen(true)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
        i
      </button>
      {open && (
        <div role="tooltip" id="stat-materials" className="stat-tip">
          <p>{tr("Plaques : du meilleur matériau au pire, à classe égale (durabilité effective, choc, gêne).", "Plates: best to worst material at equal class (effective durability, blunt, encumbrance).")}</p>
          <ol>
            {list.map((m, i) => (
              <li key={m.material}>
                <span className="stat-dot" style={{ background: `hsl(${Math.round(135 * (1 - i / Math.max(list.length - 1, 1)))} 65% 45%)` }} />
                <span>
                  {material(m.material)}{" "}
                  <span className="muted">{tr(`score matériau ${Math.round(m.score)} · ≈ ${Math.round(m.effDur)} de durabilité effective · choc ${Math.round(m.blunt * 100)} %`, `material score ${Math.round(m.score)} · ≈ ${Math.round(m.effDur)} effective durability · ${Math.round(m.blunt * 100)} % blunt`)}</span>
                </span>
              </li>
            ))}
          </ol>
          <p>{tr("Choc = dégâts qui traversent quand la balle ne perce pas : plus c'est bas, mieux c'est. Pour comparer deux plaques précises, trie par « Score ».", "Blunt = damage that goes through when the bullet does not penetrate: lower is better. To compare two specific plates, sort by “Score”.")}</p>
        </div>
      )}
    </span>
  );
}

export function StatPanel({ kind, byId, icon, onPick }: { kind: "ammo" | "armor"; byId: Map<string, ListedItem>; icon: (id: string) => string | undefined; onPick: (item: ListedItem) => void }) {
  const [data, setData] = useState<AmmoArmorFile | null>(null);
  const [error, setError] = useState(false);
  const [ammoSort, setAmmoSort] = useState<Sort>([["pen", "asc"]]);
  const [armorSort, setArmorSort] = useState<Sort>([["class", "desc"], ["effDur", "desc"]]);
  const [caliber, setCaliber] = useState("");
  const [type, setType] = useState("");
  const [cls, setCls] = useState<number[]>([]);
  const [query, setQuery] = useState("");
  useEffect(() => {
    loadAmmoArmor().then(setData, () => setError(true));
  }, []);
  if (error) return <p className="muted">{tr("Données indisponibles.", "Data unavailable.")}</p>;
  if (!data) return <p className="muted" role="status">{tr("Chargement…", "Loading…")}</p>;

  const name = (id: string, short: boolean) => {
    const item = byId.get(id);
    return (short ? item?.shorts?.[0] : undefined) ?? item?.name ?? id;
  };
  const nameCol = <R extends { id: string }>(label: string, short: boolean): Col<R> => ({
    key: "name",
    label,
    val: (r) => name(r.id, short),
    cell: (r) => (
      <button className="stat-name" title={byId.get(r.id)?.name} disabled={!byId.has(r.id)} onClick={() => onPick(byId.get(r.id)!)}>
        <ItemThumb src={icon(r.id)} name="" size={24} />
        <span>{name(r.id, short)}</span>
      </button>
    ),
  });

  // nom court, nom complet et nom anglais, sans casse ni accents
  const q = normalizeSearch(query.trim());
  const matches = (id: string) => !q || (byId.get(id)?.alts ?? [id]).some((a) => normalizeSearch(a).includes(q));
  const search = (
    <div className="finder-search-wrap stat-search">
      <span className="finder-search-icon" aria-hidden="true"><UiIcon id="search" /></span>
      <input className="input finder-search" type="search" value={query} placeholder={tr("Nom…", "Name…")} aria-label={tr("Chercher par nom", "Search by name")} onChange={(e) => setQuery(e.target.value)} />
    </div>
  );

  if (kind === "ammo") {
    const sections = data.calibers
      .filter(([id]) => !caliber || id === caliber)
      .map(([id, label]): [string, string, AmmoRow[]] => [id, label, data.ammo.filter((a) => a.caliber === id && matches(a.id))])
      .filter(([, , rows]) => rows.length);
    const cols: Col<AmmoRow>[] = [
      nameCol(tr("Munition", "Ammo"), true),
      { key: "damage", label: tr("Dégâts", "Damage"), short: tr("Dég.", "Dmg"), val: (r) => r.damage * r.projectileCount, cell: (r) => (r.projectileCount > 1 ? `${r.damage}×${r.projectileCount}` : r.damage) },
      { key: "pen", label: tr("Pénétration", "Penetration"), short: tr("Pén.", "Pen"), val: (r) => r.penetrationPower, cell: (r) => r.penetrationPower },
      { key: "armorDamage", label: tr("Dégâts armure %", "Armor damage %"), short: tr("Dég. arm.", "Arm. dmg"), val: (r) => r.armorDamage, cell: (r) => r.armorDamage },
      { key: "frag", label: tr("Frag %", "Frag %"), val: (r) => r.fragmentationChance, cell: (r) => Math.round(r.fragmentationChance * 100) },
      { key: "speed", label: tr("Vitesse m/s", "Speed m/s"), short: tr("Vit.", "Spd"), val: (r) => r.initialSpeed, cell: (r) => Math.round(r.initialSpeed) },
      { key: "recoil", label: tr("Recul", "Recoil"), val: (r) => r.recoilModifier, cell: (r) => signed(Math.round(r.recoilModifier * 100)) },
      { key: "accuracy", label: tr("Précision", "Accuracy"), short: tr("Préc.", "Acc"), val: (r) => r.accuracyModifier, cell: (r) => `${signed(Math.round(r.accuracyModifier * 100))} %` },
      ...[1, 2, 3, 4, 5, 6].map((c): Col<AmmoRow> => ({
        key: `c${c}`,
        label: tr(`Classe ${c}`, `Class ${c}`),
        short: `C${c}`,
        val: (r) => ammoRating(r.penetrationPower, c),
        cell: (r) => <span className={`stat-rate stat-r${ammoRating(r.penetrationPower, c)}`}>{ammoRating(r.penetrationPower, c)}</span>,
      })),
    ];
    return (
      <div className="stat-panel">
        <div className="stat-tools">
          <select className="input" aria-label={tr("Calibre", "Caliber")} value={caliber} onChange={(e) => setCaliber(e.target.value)}>
            <option value="">{tr("Tous les calibres", "All calibers")}</option>
            {data.calibers.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
          {search}
        </div>
        {sections.length === 0 && <p className="muted finder-empty">{tr("Aucun résultat.", "None.")}</p>}
        {sections.map(([id, label, rows]) => (
          <section key={id} aria-labelledby={`cal-${id}`}>
            <h3 id={`cal-${id}`} className="finder-sub">{label}</h3>
            <SortTable label={label} cols={cols} rows={rows} sort={ammoSort} onSort={setAmmoSort} widths={AMMO_WIDTHS} />
          </section>
        ))}
        <p className="muted stat-note">{tr("Efficacité estimée à partir de la pénétration (classe × 10), pas une simulation.", "Effectiveness estimated from penetration (class × 10), not a simulation.")}</p>
        <p className="stat-legend" aria-label={tr("Légende : 0 inefficace, 6 très efficace", "Legend: 0 ineffective, 6 very effective")}>
          {[0, 1, 2, 3, 4, 5, 6].map((n) => (
            <span key={n} className={`stat-rate stat-r${n}`}>{n}</span>
          ))}
          <span className="muted">{tr("0 inefficace → 6 très efficace", "0 ineffective → 6 very effective")}</span>
        </p>
      </div>
    );
  }

  const scores = armorScores(data.armor);
  const cols: Col<ArmorRow>[] = [
    nameCol(tr("Armure", "Armor"), false),
    { key: "class", label: tr("Classe", "Class"), val: (r) => r.class, cell: (r) => r.class },
    { key: "durability", label: tr("Durabilité", "Durability"), short: tr("Dura.", "Dur."), val: (r) => r.durability, cell: (r) => r.durability },
    { key: "effDur", label: tr("Durabilité effective", "Effective durability"), short: tr("Dura. eff.", "Eff. dur."), title: tr("Durabilité effective = durabilité ÷ usure du matériau : plus c'est haut, plus la plaque encaisse de balles avant de casser.", "Effective durability = durability ÷ material wear: higher means more hits before it breaks."), val: (r) => r.effDur ?? -1, cell: (r) => r.effDur ?? "–" },
    { key: "blunt", label: tr("Choc", "Blunt"), title: tr("Part des dégâts qui traverse la plaque quand la balle ne la perce pas : plus c'est bas, mieux c'est.", "Share of damage that goes through when the bullet does not penetrate: lower is better."), val: (r) => r.bluntThroughput, cell: (r) => `${Math.round(r.bluntThroughput * 100)} %` },
    { key: "material", label: tr("Matériau", "Material"), val: (r) => material(r.material), cell: (r) => material(r.material) },
    { key: "zones", label: tr("Zones", "Zones"), val: (r) => r.zones, cell: (r) => r.zones },
    { key: "ergo", label: tr("Ergo", "Ergo"), val: (r) => r.ergoPenalty, cell: (r) => pct(r.ergoPenalty) },
    { key: "speed", label: tr("Vitesse", "Speed"), val: (r) => r.speedPenalty, cell: (r) => pct(r.speedPenalty) },
    { key: "turn", label: tr("Rotation", "Turn"), short: tr("Rot.", "Turn"), val: (r) => r.turnPenalty, cell: (r) => pct(r.turnPenalty) },
    { key: "score", label: tr("Score", "Score"), title: tr("Note sur 100 : classe 45 %, durabilité effective 30 %, choc 15 %, gêne (ergo, vitesse, rotation) 10 %. Comparée aux autres plaques (ou casques).", "Score out of 100: class 45%, effective durability 30%, blunt 15%, encumbrance (ergo, speed, turn) 10%. Compared with the other plates (or helmets)."), val: (r) => scores.get(r.id) ?? -1, cell: (r) => (scores.has(r.id) ? <span className="stat-rate" style={{ background: `hsl(${Math.round(scores.get(r.id)! * 1.3)} 65% 55%)` }}>{scores.get(r.id)}</span> : "–") },
  ];
  const types: [string, string][] = [["", tr("Tout", "All")], ["plate", tr("Plaques", "Plates")], ["vest", tr("Gilets", "Vests")], ["helmet", tr("Casques", "Helmets")]];
  const rows = data.armor.filter((a) => (!type || a.kind === type) && (!cls.length || cls.includes(a.class)) && matches(a.id));
  return (
    <div className="stat-panel">
      <div className="stat-tools">
        <div role="group" aria-label={tr("Type", "Type")} className="stat-types">
          {types.map(([k, label]) => (
            <button key={k} className={`btn btn-small${type === k ? " is-active" : ""}`} aria-pressed={type === k} onClick={() => setType(k)}>{label}</button>
          ))}
        </div>
        <ClassFilter value={cls} onChange={setCls} />
        {search}
        <MaterialInfo armor={data.armor} />
      </div>
      {(type === "" || type === "vest") && <p className="muted stat-note">{tr("Gilets : avec les plaques fournies d'origine.", "Vests: with their default plates.")}</p>}
      {rows.length === 0 && <p className="muted finder-empty">{tr("Aucun résultat.", "None.")}</p>}
      <SortTable label={tr("Armures", "Armor")} cols={cols} rows={rows} sort={armorSort} onSort={setArmorSort} />
    </div>
  );
}
