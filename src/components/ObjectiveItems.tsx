// Images des objets qu'un objectif demande (objet à remettre, clé, arme à monter…), sous son texte.
import type { ReactNode } from "react";
import type { Objective } from "../types";
import { iconSrc } from "../lib/itemIcons";
import { objectiveItemRefs } from "../lib/objectiveItems";
import { tr } from "../lib/i18n";
import { ItemThumb } from "./ItemThumb";

/** Ouvre la fiche de l'objet dans la fenêtre Objets ; sans `onOpen`, le contenu seul (rendu inchangé). */
export function ItemButton({ id, onOpen, children }: { id: string; onOpen?: (id: string) => void; children: ReactNode }) {
  if (!onOpen) return <>{children}</>;
  return (
    <button type="button" className="item-link" title={tr("Voir la fiche de l'objet", "Open the item page")} onClick={() => onOpen(id)}>
      {children}
    </button>
  );
}

export function ObjectiveItems({ objective, itemIcons, itemNames, size = 28, onOpenItem }: { objective: Objective; itemIcons: Record<string, string>; itemNames: Record<string, string>; size?: number; onOpenItem?: (itemId: string) => void }) {
  const { shown, hidden, keys, count } = objectiveItemRefs(objective);
  if (shown.length + hidden.length + keys.length === 0) return null;
  const name = (id: string) => itemNames[id] ?? id;
  return (
    <span className="objective-items">
      {shown.map((id) => (
        <ItemButton key={id} id={id} onOpen={onOpenItem}>
          <ItemThumb src={iconSrc(id, itemIcons)} name={name(id)} title={name(id)} size={size} />
        </ItemButton>
      ))}
      {hidden.length > 0 && (
        <span className="chip objective-items-more" title={[...shown, ...hidden].map(name).join(", ")}>
          +{hidden.length}
        </span>
      )}
      {count > 0 && <span className="objective-items-count">×{count}</span>}
      {objective.foundInRaid && <span className="finder-pill fir">FIR</span>}
      {keys.map((id) => (
        <ItemButton key={`k${id}`} id={id} onOpen={onOpenItem}>
          <ItemThumb src={iconSrc(id, itemIcons)} name={name(id)} title={tr(`clé : ${name(id)}`, `key: ${name(id)}`)} size={Math.round(size * 0.8)} />
        </ItemButton>
      ))}
    </span>
  );
}
