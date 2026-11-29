// Spawns PMC possibles de la map. Mêmes étages que les sorties (ExitsLayer) ; points à moins
// de 20 m regroupés ; marqueurs sous ceux des quêtes et des sorties. Un clic désigne « mon spawn » :
// les spawns trop proches sont grisés, les autres restent verts.
import { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import { Marker, Tooltip } from "react-leaflet";
import type { PmcSpawn } from "../types";
import type { MapCalibration } from "./calibration";
import { gameToLatLng } from "./crs";
import { displayLevelOf, isCellarEntrance, isShownOnLevel, levelOf, type Level } from "./levels";
import { mergeNearSpawns, spawnRoles, type SpawnRole } from "../lib/exits";
import { tr } from "../lib/i18n";

// un même spawn a plusieurs points à quelques mètres ; 20 m = palier mesuré sur toutes les maps, 30 m fusionne des spawns distincts sur Factory
const MERGE_DISTANCE = 20;
// estimation : BSG ne publie pas la distance minimale entre PMC au départ ; la communauté parle d'environ 100-150 m
const SAFE_RADIUS = 100;

const spawnIcon = (role: SpawnRole, dim: boolean) =>
  L.divIcon({
    className: `pmc-spawn${role === "mine" ? " is-mine" : role === "nearby" ? " is-nearby" : ""}${dim ? " is-dim" : ""}`,
    html: "P",
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });

export function SpawnsLayer({ spawns, calibration, level }: { spawns: PmcSpawn[]; calibration?: MapCalibration; level: Level }) {
  const groups = useMemo(() => mergeNearSpawns(spawns, MERGE_DISTANCE, (p) => levelOf(p, calibration)), [spawns, calibration]);
  const [mine, setMine] = useState<number | null>(null);
  // autre map : on repart de zéro
  useEffect(() => setMine(null), [spawns]);
  const roles = useMemo(() => spawnRoles(groups, mine, SAFE_RADIUS), [groups, mine]);
  return (
    <>
      {groups.map((s, i) => {
        const shownOn = displayLevelOf(s, calibration);
        const cellar = shownOn !== null && level === null && isCellarEntrance(s, calibration);
        const onLevel = isShownOnLevel(s, calibration, level);
        if (shownOn !== null && !onLevel && !cellar) return null;
        const role = roles[i];
        return (
          <Marker
            key={i}
            position={gameToLatLng(s)}
            icon={spawnIcon(role, !onLevel && !cellar)}
            zIndexOffset={-1200}
            keyboard={false}
            bubblingMouseEvents={false}
            eventHandlers={{ click: () => setMine((m) => (m === i ? null : i)) }}
          >
            <Tooltip direction="top">
              {role === "mine"
                ? tr("Mon spawn (clic pour annuler)", "My spawn (click to clear)")
                : role === "nearby"
                  ? tr("Probablement vide au départ (à moins de 100 m de ton spawn)", "Probably empty at start (within 100 m of your spawn)")
                  : s.count > 1
                    ? tr(`Spawn PMC possible (${s.count} points)`, `Possible PMC spawn (${s.count} points)`)
                    : tr("Spawn PMC possible", "Possible PMC spawn")}
            </Tooltip>
          </Marker>
        );
      })}
    </>
  );
}
