import type { LatLng } from "../types";
import { areaKm2, circlePolygon, containsFn, coveringCircle, type AreaGeometry } from "./geometry";
import { distanceKm } from "./geo";

export type ZoneSource = "isochrone" | "commune" | "iris" | "drawn" | "import";

export type Zone =
  | { kind: "circle"; label: string; center: LatLng; radiusKm: number }
  | { kind: "area"; label: string; source: ZoneSource; center: LatLng; geometry: AreaGeometry; population?: number };

export const API_MAX_RADIUS_KM = 50;

export interface ZoneQuery {
  center: LatLng;
  radiusKm: number;
  truncated: boolean;
  contains: (p: LatLng) => boolean;
}

export const withinRadius = (center: LatLng, radiusKm: number, p: LatLng) => distanceKm(center, p) <= radiusKm * 1.05 + 0.02;

export function zoneQuery(zone: Zone): ZoneQuery {
  if (zone.kind === "circle") {
    const radiusKm = Math.min(zone.radiusKm, API_MAX_RADIUS_KM);
    return { center: zone.center, radiusKm, truncated: zone.radiusKm > API_MAX_RADIUS_KM, contains: (p) => withinRadius(zone.center, zone.radiusKm, p) };
  }
  const cover = coveringCircle(zone.geometry);
  const wanted = cover.radiusKm * 1.02 + 0.05;
  return { center: cover.center, radiusKm: Math.min(wanted, API_MAX_RADIUS_KM), truncated: wanted > API_MAX_RADIUS_KM, contains: containsFn(zone.geometry) };
}

export const zoneGeometry = (zone: Zone): AreaGeometry => (zone.kind === "circle" ? circlePolygon(zone.center, zone.radiusKm) : zone.geometry);

export const zoneAreaKm2 = (zone: Zone): number => (zone.kind === "circle" ? Math.PI * zone.radiusKm ** 2 : areaKm2(zone.geometry));

export function zoneKey(zone: Zone | null): string {
  if (!zone) return "";
  if (zone.kind === "circle") return `c:${zone.center.lat.toFixed(6)},${zone.center.lng.toFixed(6)}:${zone.radiusKm}`;
  const first = zone.geometry.type === "Polygon" ? zone.geometry.coordinates[0] : zone.geometry.coordinates[0][0];
  return `a:${zone.source}:${zone.label}:${first.length}:${first[0]?.join(",")}:${first[Math.floor(first.length / 2)]?.join(",")}`;
}

export const SOURCE_LABELS: Record<ZoneSource, string> = {
  isochrone: "Isochrone",
  commune: "Commune",
  iris: "IRIS",
  drawn: "Zone dessinée",
  import: "Zone importée",
};
