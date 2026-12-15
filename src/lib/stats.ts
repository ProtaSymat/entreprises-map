import type { LatLng } from "../types";
import { localProjection } from "./projection";
import { GridIndex } from "./spatialIndex";
import { locationKey } from "./group";

export interface NearestNeighbourResult {
  n: number;
  observedM: number;
  expectedM: number;
  ratio: number;
  z: number;
}

export function nearestNeighbourIndex(points: LatLng[], areaKm2: number): NearestNeighbourResult | null {
  const seen = new Set<string>();
  const distinct = points.filter((p) => {
    const k = locationKey(p);
    return seen.has(k) ? false : (seen.add(k), true);
  });
  const n = distinct.length;
  if (n < 3 || areaKm2 <= 0) return null;
  const origin = { lat: distinct.reduce((s, p) => s + p.lat, 0) / n, lng: distinct.reduce((s, p) => s + p.lng, 0) / n };
  const proj = localProjection(origin);
  const xy = distinct.map((p) => proj.forward(p));
  const area = areaKm2 * 1e6;
  const expectedM = 0.5 / Math.sqrt(n / area);
  const index = new GridIndex(xy, Math.max(10, expectedM));
  let sum = 0;
  for (let i = 0; i < n; i++) sum += index.nearestDistance(i);
  const observedM = sum / n;
  const se = 0.26136 / Math.sqrt((n * n) / area);
  return { n, observedM, expectedM, ratio: observedM / expectedM, z: (observedM - expectedM) / se };
}

export function describePattern(r: NearestNeighbourResult): string {
  const significant = Math.abs(r.z) > 1.96;
  if (!significant) return "Répartition compatible avec le hasard";
  return r.ratio < 1 ? "Répartition agrégée (significative)" : "Répartition dispersée (significative)";
}
