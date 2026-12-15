import { Circle, Polygon } from "react-leaflet";
import type { Zone } from "../lib/zone";
import { toLeafletRings, type AreaGeometry } from "../lib/geometry";

const STYLE = { color: "#2563eb", weight: 2, fillColor: "#2563eb", fillOpacity: 0.06, className: "radius-ring" };

export function ZoneLayer({ zone, filled }: { zone: Zone; filled: boolean }) {
  const pathOptions = { ...STYLE, fillOpacity: filled ? STYLE.fillOpacity : 0 };
  if (zone.kind === "circle")
    return <Circle center={[zone.center.lat, zone.center.lng]} radius={zone.radiusKm * 1000} pathOptions={pathOptions} interactive={false} />;
  return <Polygon positions={toLeafletRings(zone.geometry)} pathOptions={pathOptions} interactive={false} />;
}

const PENDING = { stroke: false, fillColor: "#334155", fillOpacity: 0.16, className: "pending-cells" };

export function PendingLayer({ areas }: { areas: AreaGeometry[] }) {
  if (!areas.length) return null;
  return <Polygon positions={areas.flatMap(toLeafletRings)} pathOptions={PENDING} interactive={false} />;
}
