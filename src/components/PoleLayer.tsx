import { Fragment } from "react";
import { Marker, Polygon, Tooltip } from "react-leaflet";
import L from "leaflet";
import type { Pole } from "../lib/dbscan";
import { CATEGORIES } from "../lib/categories";
import { toLeafletRings } from "../lib/geometry";
import { fmt } from "../lib/format";

const labelIcons = new Map<number, L.DivIcon>();
function labelIcon(id: number): L.DivIcon {
  let icon = labelIcons.get(id);
  if (!icon) {
    icon = L.divIcon({ className: "pole-label", html: `P${id}`, iconSize: [30, 20], iconAnchor: [15, 10] });
    labelIcons.set(id, icon);
  }
  return icon;
}

export function PoleLayer({ poles, onPick }: { poles: Pole[]; onPick: (p: Pole) => void }) {
  return (
    <>
      {poles.map((p) => (
        <Fragment key={p.id}>
          <Polygon
            positions={toLeafletRings(p.hull)}
            pathOptions={{ color: "#0f172a", weight: 2, dashArray: "6 4", fillColor: "#0f172a", fillOpacity: 0.06 }}
            eventHandlers={{ click: () => onPick(p) }}
          >
            <Tooltip sticky className="pin-tip" direction="top">
              <b>Pôle P{p.id}</b>
              <br />
              {fmt(p.companies.length)} établissements
              <br />
              {CATEGORIES[p.dominant.category].label} : {Math.round(p.dominant.share * 100)} %
            </Tooltip>
          </Polygon>
          <Marker position={[p.center.lat, p.center.lng]} icon={labelIcon(p.id)} interactive={false} keyboard={false} />
        </Fragment>
      ))}
    </>
  );
}
