import type { LatLng } from "../types";
import { distanceKm } from "./geo";
import { localProjection, type XY } from "./projection";

export type Position = [number, number];
export interface PolygonGeometry {
  type: "Polygon";
  coordinates: Position[][];
}
export interface MultiPolygonGeometry {
  type: "MultiPolygon";
  coordinates: Position[][][];
}
export type AreaGeometry = PolygonGeometry | MultiPolygonGeometry;

export interface BBox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

const EARTH_R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

export const polygonsOf = (g: AreaGeometry): Position[][][] => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);

export function bboxOf(g: AreaGeometry): BBox {
  const b = { minLng: Infinity, minLat: Infinity, maxLng: -Infinity, maxLat: -Infinity };
  for (const poly of polygonsOf(g))
    for (const [lng, lat] of poly[0]) {
      if (lng < b.minLng) b.minLng = lng;
      if (lng > b.maxLng) b.maxLng = lng;
      if (lat < b.minLat) b.minLat = lat;
      if (lat > b.maxLat) b.maxLat = lat;
    }
  return b;
}

const inBBox = (b: BBox, p: LatLng) => p.lng >= b.minLng && p.lng <= b.maxLng && p.lat >= b.minLat && p.lat <= b.maxLat;

function inRing(ring: Position[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function containsPoint(g: AreaGeometry, p: LatLng): boolean {
  for (const poly of polygonsOf(g)) {
    if (!inRing(poly[0], p.lng, p.lat)) continue;
    if (poly.slice(1).some((hole) => inRing(hole, p.lng, p.lat))) continue;
    return true;
  }
  return false;
}

export function containsFn(g: AreaGeometry): (p: LatLng) => boolean {
  const b = bboxOf(g);
  return (p) => inBBox(b, p) && containsPoint(g, p);
}

function ringArea(ring: Position[]): number {
  let total = 0;
  for (let i = 0; i < ring.length; i++) {
    const [l1, p1] = ring[i];
    const [l2, p2] = ring[(i + 1) % ring.length];
    total += rad(l2 - l1) * (2 + Math.sin(rad(p1)) + Math.sin(rad(p2)));
  }
  return Math.abs((total * EARTH_R * EARTH_R) / 2);
}

export function areaKm2(g: AreaGeometry): number {
  let m2 = 0;
  for (const poly of polygonsOf(g)) m2 += ringArea(poly[0]) - poly.slice(1).reduce((s, h) => s + ringArea(h), 0);
  return m2 / 1e6;
}

export function coveringCircle(g: AreaGeometry): { center: LatLng; radiusKm: number } {
  const b = bboxOf(g);
  const center = { lat: (b.minLat + b.maxLat) / 2, lng: (b.minLng + b.maxLng) / 2 };
  let radiusKm = 0;
  for (const poly of polygonsOf(g)) for (const [lng, lat] of poly[0]) radiusKm = Math.max(radiusKm, distanceKm(center, { lat, lng }));
  return { center, radiusKm };
}

export function circlePolygon(center: LatLng, radiusKm: number, steps = 64): PolygonGeometry {
  const proj = localProjection(center);
  const ring: Position[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (2 * Math.PI * (i % steps)) / steps;
    const p = proj.inverse({ x: Math.cos(a) * radiusKm * 1000, y: Math.sin(a) * radiusKm * 1000 });
    ring.push([p.lng, p.lat]);
  }
  return { type: "Polygon", coordinates: [ring] };
}

export function convexHull(points: XY[]): XY[] {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (pts.length < 3) return pts;
  const cross = (o: XY, a: XY, b: XY) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: XY[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: XY[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

export const toLeafletRings = (g: AreaGeometry): [number, number][][][] =>
  polygonsOf(g).map((poly) => poly.map((ring) => ring.map(([lng, lat]) => [lat, lng] as [number, number])));

export function coverageOf(g: AreaGeometry, inZone: (p: LatLng) => boolean, side = 8): number {
  const b = bboxOf(g);
  let inside = 0;
  let total = 0;
  for (let i = 0; i < side; i++)
    for (let j = 0; j < side; j++) {
      const p = { lng: b.minLng + ((i + 0.5) / side) * (b.maxLng - b.minLng), lat: b.minLat + ((j + 0.5) / side) * (b.maxLat - b.minLat) };
      if (!containsPoint(g, p)) continue;
      total++;
      if (inZone(p)) inside++;
    }
  if (total === 0) {
    const [lng, lat] = polygonsOf(g)[0][0][0];
    return inZone({ lat, lng }) ? 1 : 0;
  }
  return inside / total;
}
