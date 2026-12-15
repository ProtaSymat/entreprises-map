import type { CategoryKey, Company, LatLng } from "../types";
import { areaKm2, convexHull, type PolygonGeometry, type Position } from "./geometry";
import { localProjection, type XY } from "./projection";
import { GridIndex } from "./spatialIndex";

export const NOISE = -1;

export function dbscan(points: XY[], eps: number, minPts: number): Int32Array {
  const labels = new Int32Array(points.length).fill(-2);
  const index = new GridIndex(points, eps);
  let cluster = 0;
  for (let i = 0; i < points.length; i++) {
    if (labels[i] !== -2) continue;
    const neighbours = index.within(i, eps);
    if (neighbours.length < minPts) {
      labels[i] = NOISE;
      continue;
    }
    labels[i] = cluster;
    const queue: number[] = [];
    const claim = (j: number) => {
      if (labels[j] === NOISE) labels[j] = cluster;
      else if (labels[j] === -2) {
        labels[j] = cluster;
        queue.push(j);
      }
    };
    for (const j of neighbours) claim(j);
    for (let k = 0; k < queue.length; k++) {
      const nj = index.within(queue[k], eps);
      if (nj.length >= minPts) for (const n of nj) claim(n);
    }
    cluster++;
  }
  return labels;
}

export interface Pole<T = Company> {
  id: number;
  companies: T[];
  hull: PolygonGeometry;
  center: LatLng;
  areaKm2: number;
  dominant: { category: CategoryKey; share: number };
}

export interface PoleAnalysis<T = Company> {
  poles: Pole<T>[];
  noise: number;
}

export function detectPoles<T extends LatLng & { category: CategoryKey }>(companies: T[], origin: LatLng, eps: number, minPts: number): PoleAnalysis<T> {
  const proj = localProjection(origin);
  const pts = companies.map((c) => proj.forward(c));
  const labels = dbscan(pts, eps, minPts);
  const groups = new Map<number, number[]>();
  labels.forEach((l, i) => {
    if (l === NOISE) return;
    const list = groups.get(l);
    if (list) list.push(i);
    else groups.set(l, [i]);
  });

  const poles: Pole<T>[] = [];
  for (const members of groups.values()) {
    const list = members.map((i) => companies[i]);
    const pad = eps / 2;
    const padded: XY[] = [];
    for (const p of convexHull(members.map((i) => pts[i])))
      for (let a = 0; a < 8; a++) padded.push({ x: p.x + pad * Math.cos((a * Math.PI) / 4), y: p.y + pad * Math.sin((a * Math.PI) / 4) });
    const ring: Position[] = convexHull(padded).map((p) => {
      const ll = proj.inverse(p);
      return [ll.lng, ll.lat];
    });
    ring.push(ring[0]);
    const hull: PolygonGeometry = { type: "Polygon", coordinates: [ring] };
    const cx = members.reduce((s, i) => s + pts[i].x, 0) / members.length;
    const cy = members.reduce((s, i) => s + pts[i].y, 0) / members.length;
    const counts = new Map<CategoryKey, number>();
    for (const c of list) counts.set(c.category, (counts.get(c.category) ?? 0) + 1);
    const [category, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    poles.push({ id: 0, companies: list, hull, center: proj.inverse({ x: cx, y: cy }), areaKm2: areaKm2(hull), dominant: { category, share: n / list.length } });
  }
  poles.sort((a, b) => b.companies.length - a.companies.length);
  poles.forEach((p, i) => (p.id = i + 1));
  return { poles, noise: labels.filter((l) => l === NOISE).length };
}
