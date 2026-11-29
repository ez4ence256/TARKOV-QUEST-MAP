// Points d'activation des sorties (courant, appel d'ascenseur, console, levier) : un petit carré
// ambre avec un éclair, pour ne pas les confondre avec les sorties. Mêmes étages que les sorties.
import L from "leaflet";
import { Marker, Tooltip } from "react-leaflet";
import type { MapCalibration } from "./calibration";
import { gameToLatLng } from "./crs";
import { displayLevelOf, isCellarEntrance, isShownOnLevel, type Level } from "./levels";
import { switchStepLabel, type ActivationPoint } from "../lib/exits";
import { tr } from "../lib/i18n";

const switchIcon = (dim: boolean) =>
  L.divIcon({ className: `switch-marker${dim ? " is-dim" : ""}`, html: "⚡", iconSize: [20, 20], iconAnchor: [10, 10] });

export function SwitchesLayer({ points, calibration, level }: { points: ActivationPoint[]; calibration?: MapCalibration; level: Level }) {
  return (
    <>
      {points.map((s) => {
        const p = s.position;
        const shownOn = displayLevelOf(p, calibration);
        const cellar = shownOn !== null && level === null && isCellarEntrance(p, calibration);
        const onLevel = isShownOnLevel(p, calibration, level);
        if (shownOn !== null && !onLevel && !cellar) return null;
        const step = switchStepLabel(s.name);
        return (
          <Marker key={s.id} position={gameToLatLng(p)} icon={switchIcon(!onLevel && !cellar)} zIndexOffset={-900} keyboard={false} bubblingMouseEvents={false}>
            <Tooltip direction="top">
              {tr("Activation : ", "Activation: ")}
              {s.exitName} — {s.total > 1 ? tr(`étape ${s.step}/${s.total} : `, `step ${s.step}/${s.total}: `) : ""}
              {step}
            </Tooltip>
          </Marker>
        );
      })}
    </>
  );
}
