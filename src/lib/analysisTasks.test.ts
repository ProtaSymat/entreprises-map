import { describe, expect, it } from "vitest";
import type { CategoryKey } from "../types";
import { packCategories, packCoords, runTask, transferablesOf } from "./analysisTasks";
import { detectPoles } from "./dbscan";
import { nearestNeighbourIndex } from "./stats";

const origin = { lat: 45.76, lng: 4.84 };
const cluster = (lat: number, lng: number, n: number, category: CategoryKey) =>
  Array.from({ length: n }, (_, i) => ({ lat: lat + (i % 5) * 0.0001, lng: lng + Math.floor(i / 5) * 0.0001, category }));
const items = [...cluster(45.76, 4.84, 20, "resto"), ...cluster(45.77, 4.85, 12, "commerce"), { lat: 45.8, lng: 4.9, category: "it" as CategoryKey }];

describe("tâches d'analyse hors du fil principal", () => {
  it("donne les mêmes pôles que le calcul direct, avec les indices des membres", () => {
    const direct = detectPoles(items, origin, 50, 5);
    const viaTask = runTask({ kind: "poles", coords: packCoords(items), categories: packCategories(items), origin, eps: 50, minPts: 5 });
    expect(viaTask.noise).toBe(direct.noise);
    expect(viaTask.poles.map((p) => [p.id, p.members.length, p.dominant.category])).toEqual(direct.poles.map((p) => [p.id, p.companies.length, p.dominant.category]));
    expect(Array.from(viaTask.poles[0].members).every((i) => items[i].category === "resto")).toBe(true);
    expect(transferablesOf(viaTask)).toHaveLength(viaTask.poles.length);
  });

  it("donne le même indice du plus proche voisin", () => {
    expect(runTask({ kind: "nni", coords: packCoords(items), areaKm2: 4 })).toEqual(nearestNeighbourIndex(items, 4));
  });

  it("calcule une grille de densité", () => {
    const grid = runTask({ kind: "kde", xy: Float32Array.from([10, 10, 12, 12]), width: 30, height: 30, cell: 3, bandwidthPx: 6 });
    expect(grid).toBeInstanceOf(Float32Array);
    expect(Math.max(...grid)).toBeGreaterThan(0);
  });
});
