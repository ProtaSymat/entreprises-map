import type { LatLng } from "../types";
import { CATEGORY_KEYS } from "./categories";
import { detectPoles, type Pole } from "./dbscan";
import { kdeGrid } from "./kde";
import { nearestNeighbourIndex, type NearestNeighbourResult } from "./stats";

export interface NniTask {
  kind: "nni";
  coords: Float64Array;
  areaKm2: number;
}

export interface PolesTask {
  kind: "poles";
  coords: Float64Array;
  categories: Uint8Array;
  origin: LatLng;
  eps: number;
  minPts: number;
}

export interface KdeTask {
  kind: "kde";
  xy: Float32Array;
  width: number;
  height: number;
  cell: number;
  bandwidthPx: number;
}

export type Task = NniTask | PolesTask | KdeTask;

export interface IndexedPoles {
  poles: (Omit<Pole, "companies"> & { members: Int32Array })[];
  noise: number;
}

export type TaskResult<T extends Task> = T extends NniTask ? NearestNeighbourResult | null : T extends PolesTask ? IndexedPoles : Float32Array;

const CATEGORY_INDEX = new Map(CATEGORY_KEYS.map((k, i) => [k, i]));

export function packCoords(points: LatLng[]): Float64Array {
  const out = new Float64Array(points.length * 2);
  points.forEach((p, i) => {
    out[i * 2] = p.lat;
    out[i * 2 + 1] = p.lng;
  });
  return out;
}

export function packCategories(items: { category: (typeof CATEGORY_KEYS)[number] }[]): Uint8Array {
  return Uint8Array.from(items, (c) => CATEGORY_INDEX.get(c.category) ?? 0);
}

const unpack = (coords: Float64Array) => Array.from({ length: coords.length / 2 }, (_, i) => ({ lat: coords[i * 2], lng: coords[i * 2 + 1], i }));

export function runTask<T extends Task>(task: T): TaskResult<T> {
  return run(task) as TaskResult<T>;
}

function run(task: Task): TaskResult<Task> {
  if (task.kind === "nni") return nearestNeighbourIndex(unpack(task.coords), task.areaKm2);
  if (task.kind === "kde") {
    const pts = Array.from({ length: task.xy.length / 2 }, (_, i) => ({ x: task.xy[i * 2], y: task.xy[i * 2 + 1] }));
    return kdeGrid(pts, task.width, task.height, task.cell, task.bandwidthPx);
  }
  const items = unpack(task.coords).map((p) => ({ ...p, category: CATEGORY_KEYS[task.categories[p.i]] }));
  const { poles, noise } = detectPoles(items, task.origin, task.eps, task.minPts);
  return { poles: poles.map(({ companies, ...rest }) => ({ ...rest, members: Int32Array.from(companies, (c) => c.i) })), noise };
}

export function transferablesOf(value: unknown): Transferable[] {
  if (value instanceof Float32Array) return [value.buffer];
  if (value && typeof value === "object" && "poles" in value) return (value as IndexedPoles).poles.map((p) => p.members.buffer);
  return [];
}
