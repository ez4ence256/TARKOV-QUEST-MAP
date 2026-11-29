// Portes à carte magnétique des maps du Labo : l'icône de la carte montre sa couleur.
// Mêmes étages que les sorties ; clic = fiche de la carte dans Objets (sans clic carte).
import { useMemo } from "react";
import L from "leaflet";
import { Marker } from "react-leaflet";
import type { MapLock } from "../types";
import type { MapCalibration } from "./calibration";
import { gameToLatLng } from "./crs";
import { displayLevelOf, isCellarEntrance, isShownOnLevel, type Level } from "./levels";
import { escapeHtml } from "./exitIcons";
import { mergeNearLocks } from "../lib/exits";
import { iconSrc } from "../lib/itemIcons";

/** Couleur de bordure par carte (les cartes d'accès) ; les clés mécaniques et les inconnues restent grises. */
const KEY_COLORS: Record<string, string> = {
  "5c1d0efb86f7744baf2e7b7b": "#e0453a", // rouge
  "5c1d0dc586f7744baf2e7b79": "#3fae4a", // verte
  "5c1d0c5f86f7744bb2683cf0": "#3b6fe0", // bleue
  "5c1d0d6d86f7744bb2683e1f": "#e8c93a", // jaune
  "5c1d0f4986f7744bb01837fa": "#000000", // noire (liseré clair dans le CSS)
  "5c1e495a86f7743109743dfb": "#9a4fd0", // violette
  "5efde6b4f5448336730dbd61": "#6ec6f2", // « Keycard with a blue marking »
};
const NEUTRAL_COLOR = "#8a949a";

// une double porte a deux serrures à moins de 3 m avec la même clé : un seul marqueur
const SAME_DOOR_DISTANCE = 3;

export function LocksLayer(props: {
  locks: MapLock[];
  calibration?: MapCalibration;
  level: Level;
  itemIcons: Record<string, string>;
  onOpenItem: (itemId: string) => void;
}) {
  const { calibration, level } = props;
  const doors = useMemo(() => mergeNearLocks(props.locks, SAME_DOOR_DISTANCE), [props.locks]);
  return (
    <>
      {doors.map((d, i) => {
        const p = d.position;
        const shownOn = displayLevelOf(p, calibration);
        const cellar = shownOn !== null && level === null && isCellarEntrance(p, calibration);
        const onLevel = isShownOnLevel(p, calibration, level);
        if (shownOn !== null && !onLevel && !cellar) return null;
        const icon = L.divIcon({
          className: `lock-marker${onLevel || cellar ? "" : " is-dim"}`,
          html: `<span class="lock-ring${d.key === "5c1d0f4986f7744bb01837fa" ? " is-black" : ""}" style="border-color:${KEY_COLORS[d.key] ?? NEUTRAL_COLOR}"><img src="${escapeHtml(iconSrc(d.key, props.itemIcons))}" alt="" draggable="false"></span>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        });
        return (
          <Marker
            key={i}
            position={gameToLatLng(p)}
            icon={icon}
            zIndexOffset={-1000}
            keyboard={false}
            bubblingMouseEvents={false}
            eventHandlers={{ click: () => props.onOpenItem(d.key) }}
          />
        );
      })}
    </>
  );
}
