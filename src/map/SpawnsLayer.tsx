// Spawns PMC possibles de la map. Mêmes étages que les sorties (ExitsLayer) ; points à moins
// de 20 m regroupés ; marqueurs sous ceux des quêtes et des sorties, clics transmis à la carte.
import { useMemo } from "react";
import L from "leaflet";
import { Marker, Tooltip } from "react-leaflet";
import type { PmcSpawn } from "../types";
import type { MapCalibration } from "./calibration";
import { gameToLatLng } from "./crs";
import { displayLevelOf, isCellarEntrance, isShownOnLevel, levelOf, type Level } from "./levels";
import { mergeNearSpawns } from "../lib/exits";
import { tr } from "../lib/i18n";

// un même spawn a plusieurs points à quelques mètres ; 20 m = palier mesuré sur toutes les maps, 30 m fusionne des spawns distincts sur Factory
const MERGE_DISTANCE = 20;
const spawnIcon = (dim: boolean) =>
  L.divIcon({ className: `pmc-spawn${dim ? " is-dim" : ""}`, html: "P", iconSize: [24, 24], iconAnchor: [12, 12] });

export function SpawnsLayer({ spawns, calibration, level }: { spawns: PmcSpawn[]; calibration?: MapCalibration; level: Level }) {
  const groups = useMemo(() => mergeNearSpawns(spawns, MERGE_DISTANCE, (p) => levelOf(p, calibration)), [spawns, calibration]);
  return (
    <>
      {groups.map((s, i) => {
        const shownOn = displayLevelOf(s, calibration);
        const cellar = shownOn !== null && level === null && isCellarEntrance(s, calibration);
        const onLevel = isShownOnLevel(s, calibration, level);
        if (shownOn !== null && !onLevel && !cellar) return null;
        return (
          <Marker key={i} position={gameToLatLng(s)} icon={spawnIcon(!onLevel && !cellar)} zIndexOffset={-1200} keyboard={false} bubblingMouseEvents>
            <Tooltip direction="top">
              {s.count > 1
                ? tr(`Spawn PMC possible (${s.count} points)`, `Possible PMC spawn (${s.count} points)`)
                : tr("Spawn PMC possible", "Possible PMC spawn")}
            </Tooltip>
          </Marker>
        );
      })}
    </>
  );
}
