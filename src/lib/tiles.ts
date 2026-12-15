import type { LatLng } from "../types";
import { distanceKm } from "./geo";
import { bboxOf, containsPoint, polygonsOf, type AreaGeometry, type BBox, type PolygonGeometry, type Position } from "./geometry";

export interface Tile {
  z: number;
  x: number;
  y: number;
}

export const MAX_TILE_ZOOM = 19;
const EARTH_CIRCUMFERENCE_KM = 40075.017;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

const lngToX = (lng: number, z: number) => ((lng + 180) / 360) * 2 ** z;
const latToY = (lat: number, z: number) => ((1 - Math.log(Math.tan(rad(lat)) + 1 / Math.cos(rad(lat))) / Math.PI) / 2) * 2 ** z;
const xToLng = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const yToLat = (y: number, z: number) => deg(Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))));

export const tileKey = (t: Tile) => `${t.z}/${t.x}/${t.y}`;

export const tileBBox = ({ z, x, y }: Tile): BBox => ({ minLng: xToLng(x, z), maxLng: xToLng(x + 1, z), minLat: yToLat(y + 1, z), maxLat: yToLat(y, z) });

export const childrenOf = ({ z, x, y }: Tile): Tile[] => [
  { z: z + 1, x: 2 * x, y: 2 * y },
  { z: z + 1, x: 2 * x + 1, y: 2 * y },
  { z: z + 1, x: 2 * x, y: 2 * y + 1 },
  { z: z + 1, x: 2 * x + 1, y: 2 * y + 1 },
];

const corners = (b: BBox): LatLng[] => [
  { lat: b.minLat, lng: b.minLng },
  { lat: b.minLat, lng: b.maxLng },
  { lat: b.maxLat, lng: b.maxLng },
  { lat: b.maxLat, lng: b.minLng },
];

export function tileCircle(t: Tile): { center: LatLng; radiusKm: number } {
  const b = tileBBox(t);
  const center = { lat: (b.minLat + b.maxLat) / 2, lng: (b.minLng + b.maxLng) / 2 };
  const radiusKm = Math.max(...corners(b).map((c) => distanceKm(center, c)));
  return { center, radiusKm: radiusKm * 1.01 + 0.005 };
}

export function zoomForWidth(widthKm: number, lat: number): number {
  const z = Math.floor(Math.log2((EARTH_CIRCUMFERENCE_KM * Math.cos(rad(lat))) / widthKm));
  return Math.max(0, Math.min(MAX_TILE_ZOOM, z));
}

export function tilesCovering(b: BBox, z: number): Tile[] {
  const max = 2 ** z - 1;
  const clamp = (v: number) => Math.max(0, Math.min(max, Math.floor(v)));
  const tiles: Tile[] = [];
  for (let x = clamp(lngToX(b.minLng, z)); x <= clamp(lngToX(b.maxLng, z)); x++)
    for (let y = clamp(latToY(b.maxLat, z)); y <= clamp(latToY(b.minLat, z)); y++) tiles.push({ z, x, y });
  return tiles;
}

const cross = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);

function segmentsIntersect(p1: Position, p2: Position, q1: Position, q2: Position): boolean {
  const d1 = cross(q1[0], q1[1], q2[0], q2[1], p1[0], p1[1]);
  const d2 = cross(q1[0], q1[1], q2[0], q2[1], p2[0], p2[1]);
  const d3 = cross(p1[0], p1[1], p2[0], p2[1], q1[0], q1[1]);
  const d4 = cross(p1[0], p1[1], p2[0], p2[1], q2[0], q2[1]);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function rectRelation(g: AreaGeometry, b: BBox): "outside" | "inside" | "partial" {
  const gb = bboxOf(g);
  if (gb.maxLng < b.minLng || gb.minLng > b.maxLng || gb.maxLat < b.minLat || gb.minLat > b.maxLat) return "outside";
  const rect = corners(b).map((c): Position => [c.lng, c.lat]);
  for (const poly of polygonsOf(g))
    for (const ring of poly)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        if (a[0] > b.minLng && a[0] < b.maxLng && a[1] > b.minLat && a[1] < b.maxLat) return "partial";
        for (let k = 0; k < 4; k++) if (segmentsIntersect(a, c, rect[k], rect[(k + 1) % 4])) return "partial";
      }
  return containsPoint(g, { lat: (b.minLat + b.maxLat) / 2, lng: (b.minLng + b.maxLng) / 2 }) ? "inside" : "outside";
}

export const rectPolygon = (b: BBox): PolygonGeometry => ({
  type: "Polygon",
  coordinates: [[[b.minLng, b.minLat], [b.maxLng, b.minLat], [b.maxLng, b.maxLat], [b.minLng, b.maxLat], [b.minLng, b.minLat]]],
});

function clipRing(ring: Position[], b: BBox): Position[] {
  const open = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  const edges: [(p: Position) => boolean, (p: Position, q: Position) => Position][] = [
    [(p) => p[0] >= b.minLng, (p, q) => [b.minLng, p[1] + ((q[1] - p[1]) * (b.minLng - p[0])) / (q[0] - p[0])]],
    [(p) => p[0] <= b.maxLng, (p, q) => [b.maxLng, p[1] + ((q[1] - p[1]) * (b.maxLng - p[0])) / (q[0] - p[0])]],
    [(p) => p[1] >= b.minLat, (p, q) => [p[0] + ((q[0] - p[0]) * (b.minLat - p[1])) / (q[1] - p[1]), b.minLat]],
    [(p) => p[1] <= b.maxLat, (p, q) => [p[0] + ((q[0] - p[0]) * (b.maxLat - p[1])) / (q[1] - p[1]), b.maxLat]],
  ];
  let out = open;
  for (const [inside, cut] of edges) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      if (inside(cur)) {
        if (!inside(prev)) out.push(cut(prev, cur));
        out.push(cur);
      } else if (inside(prev)) out.push(cut(prev, cur));
    }
    if (!out.length) return [];
  }
  return out.length >= 3 ? [...out, out[0]] : [];
}

export function clipToRect(g: AreaGeometry, b: BBox): AreaGeometry | null {
  const polys: Position[][][] = [];
  for (const poly of polygonsOf(g)) {
    const outer = clipRing(poly[0], b);
    if (!outer.length) continue;
    polys.push([outer, ...poly.slice(1).map((h) => clipRing(h, b)).filter((h) => h.length)]);
  }
  if (!polys.length) return null;
  return polys.length === 1 ? { type: "Polygon", coordinates: polys[0] } : { type: "MultiPolygon", coordinates: polys };
}
