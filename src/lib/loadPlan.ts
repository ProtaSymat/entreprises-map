import type { LatLng } from "../types";
import { distanceKm } from "./geo";
import { areaKm2, bboxOf, type AreaGeometry } from "./geometry";
import { childrenOf, clipToRect, MAX_TILE_ZOOM, rectPolygon, rectRelation, tileBBox, tileCircle, tileKey, tilesCovering, zoomForWidth, type Tile } from "./tiles";

export const API_CAP = 10000;
export const API_MAX_PAGES = 400;

export interface Circle {
  center: LatLng;
  radiusKm: number;
}

export interface Counted {
  totalResults: number;
  totalPages: number;
}

export interface Cell {
  key: string;
  tile: Tile | null;
  relation: "inside" | "partial";
  circle: Circle;
  distance: number;
  total: number;
  pages: number;
  todo: number[];
  done: number;
  capped: boolean;
  geometry: AreaGeometry | null;
  areaKm2: number;
}

export interface Plan {
  tiled: boolean;
  cells: Cell[];
}

const pagesOf = (c: Counted) => Math.max(1, Math.min(c.totalPages, API_MAX_PAGES));
const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

type Relation = "inside" | "partial";
type Probe = (c: Circle) => Promise<Counted>;

const keptChildren = (zone: AreaGeometry, t: Tile) =>
  childrenOf(t)
    .map((k) => ({ t: k, rel: rectRelation(zone, tileBBox(k)) }))
    .filter((c): c is { t: Tile; rel: Relation } => c.rel !== "outside");

async function explore(zone: AreaGeometry, origin: LatLng, t: Tile, rel: Relation, probe: Probe, out: Cell[]): Promise<void> {
  const circle = tileCircle(t);
  const counted = await probe(circle);
  const capped = counted.totalResults >= API_CAP;
  const pages = pagesOf(counted);
  if (t.z < MAX_TILE_ZOOM && (capped || rel === "partial")) {
    const kids = keptChildren(zone, t);
    if (capped || kids.length * Math.max(1, pages / 4) < pages - 1) {
      await Promise.all(kids.map((k) => explore(zone, origin, k.t, k.rel, probe, out)));
      return;
    }
  }
  const b = tileBBox(t);
  const geometry = rel === "inside" ? rectPolygon(b) : clipToRect(zone, b);
  out.push({
    key: tileKey(t),
    tile: t,
    relation: rel,
    circle,
    total: counted.totalResults,
    pages,
    todo: range(2, pages),
    done: 1,
    capped,
    geometry,
    areaKm2: geometry ? areaKm2(geometry) : 0,
    distance: distanceKm(origin, circle.center),
  });
}

const byDistance = (a: Cell, b: Cell) => a.distance - b.distance;

export async function planLoad(zone: AreaGeometry, query: Circle, probe: Probe): Promise<Plan> {
  const root = await probe(query);
  if (root.totalResults < API_CAP) {
    const pages = pagesOf(root);
    return {
      tiled: false,
      cells: [{ key: "root", tile: null, relation: "partial", circle: query, total: root.totalResults, pages, todo: range(2, pages), done: 1, capped: false, geometry: null, areaKm2: areaKm2(zone), distance: 0 }],
    };
  }
  const z = zoomForWidth(query.radiusKm, query.center.lat);
  const start = tilesCovering(bboxOf(zone), z)
    .map((t) => ({ t, rel: rectRelation(zone, tileBBox(t)) }))
    .filter((s): s is { t: Tile; rel: Relation } => s.rel !== "outside");
  const cells: Cell[] = [];
  await Promise.all(start.map((s) => explore(zone, query.center, s.t, s.rel, probe, cells)));
  return { tiled: true, cells: cells.sort(byDistance) };
}

export const shouldSplit = (c: Cell, maxPages: number) =>
  !!c.tile && c.tile.z < MAX_TILE_ZOOM && c.pages > maxPages && c.done === 1 && c.todo.length === c.pages - 1;

export async function splitCell(plan: Plan, index: number, zone: AreaGeometry, origin: LatLng, probe: Probe): Promise<void> {
  const cell = plan.cells[index];
  const kids: Cell[] = [];
  await Promise.all(keptChildren(zone, cell.tile!).map((k) => explore(zone, origin, k.t, k.rel, probe, kids)));
  plan.cells.splice(index, 1, ...kids.sort(byDistance));
}

export const isComplete = (c: Cell) => c.done >= c.pages;

export interface PlanSummary {
  coverage: number;
  pagesDone: number;
  pagesTotal: number;
  remainingPages: number;
  pending: AreaGeometry[];
  capped: boolean;
}

export function summarizePlan(plan: Plan): PlanSummary {
  let area = 0;
  let doneArea = 0;
  let pagesDone = 0;
  let pagesTotal = 0;
  let remainingPages = 0;
  const pending: AreaGeometry[] = [];
  for (const c of plan.cells) {
    area += c.areaKm2;
    pagesDone += c.done;
    pagesTotal += c.pages;
    remainingPages += c.pages - c.done;
    if (isComplete(c)) doneArea += c.areaKm2;
    else if (c.geometry) pending.push(c.geometry);
  }
  return {
    coverage: area > 0 ? doneArea / area : 1,
    pagesDone,
    pagesTotal,
    remainingPages,
    pending,
    capped: plan.cells.some((c) => c.capped),
  };
}
