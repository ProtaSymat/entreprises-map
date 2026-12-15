import type { LatLng } from "../types";
import { distanceKm } from "./geo";
import { areaKm2, type Position } from "./geometry";

const nf = (digits: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits });
const n0 = nf(0);
const n1 = nf(1);
const n2 = nf(2);

export function pathLengthKm(points: LatLng[], closed = false): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distanceKm(points[i - 1], points[i]);
  if (closed && points.length > 2) total += distanceKm(points[points.length - 1], points[0]);
  return total;
}

export function polygonAreaKm2(points: LatLng[]): number {
  if (points.length < 3) return 0;
  const ring: Position[] = points.map((p) => [p.lng, p.lat]);
  ring.push(ring[0]);
  return areaKm2({ type: "Polygon", coordinates: [ring] });
}

export function formatLength(km: number): string {
  const m = km * 1000;
  if (m < 10) return `${n1.format(m)} m`;
  if (m < 1000) return `${n0.format(m)} m`;
  return `${(km < 100 ? n2 : n1).format(km)} km`;
}

export function formatArea(km2: number): string {
  const m2 = km2 * 1e6;
  if (m2 < 10000) return `${n0.format(m2)} m²`;
  if (km2 < 1) return `${n2.format(m2 / 10000)} ha`;
  return `${n2.format(km2)} km²`;
}
