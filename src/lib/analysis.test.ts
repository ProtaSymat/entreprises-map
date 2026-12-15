import { describe, expect, it } from "vitest";
import type { CategoryKey, Company } from "../types";
import { autoHexSize, hexAreaKm2, hexAt, hexbin, hexCenter } from "./hexbin";
import { dbscan, detectPoles, NOISE } from "./dbscan";
import { nearestNeighbourIndex } from "./stats";
import { classBreaks, classOf } from "./classify";
import { areaKm2 } from "./geometry";
import { localProjection } from "./projection";
import { densityOf, locationQuotient } from "./units";

const origin = { lat: 45.76, lng: 4.83 };
const proj = localProjection(origin);
const company = (x: number, y: number, category: CategoryKey = "commerce", id = `${x},${y}`): Company => {
  const { lat, lng } = proj.inverse({ x, y });
  return {
    id, siren: id, name: id, tradeName: "", naf: "", section: "", category, address: "", city: "", isHeadOffice: true, headOfficeCity: "",
    isSoleTrader: false, isClosed: false, createdAt: null, closedAt: null, lat, lng, directors: [], employer: null, staffBand: null,
  };
};

describe("maillage hexagonal", () => {
  it("retrouve la maille d'un point placé au centre d'une maille", () => {
    const size = 100;
    for (const [q, r] of [[0, 0], [3, -2], [-5, 7]]) expect(hexAt(hexCenter(q, r, size), size)).toEqual({ q, r });
  });
  it("produit des hexagones de la surface annoncée", () => {
    const [u] = hexbin([company(10, 10)], origin, 500, () => true);
    expect(areaKm2(u.geometry)).toBeCloseTo(hexAreaKm2(500), 3);
    expect(u.coverage).toBe(1);
  });
  it("regroupe les points proches et sépare les points éloignés", () => {
    const units = hexbin([company(0, 0), company(20, 10), company(5000, 0)], origin, 300, () => true);
    expect(units.map((u) => u.companies.length).sort()).toEqual([1, 2]);
  });
  it("corrige la densité des mailles coupées par le bord de la zone", () => {
    const [u] = hexbin([company(0, 0)], origin, 1000, (p) => proj.forward(p).x < 0);
    expect(u.coverage).toBeGreaterThan(0.3);
    expect(u.coverage).toBeLessThan(0.7);
    expect(densityOf(u)).toBeCloseTo(1 / (hexAreaKm2(1000) * u.coverage), 6);
  });
  it("choisit une maille adaptée à la surface de la zone", () => {
    expect(autoHexSize(3)).toBeLessThanOrEqual(200);
    expect(autoHexSize(2000)).toBeGreaterThanOrEqual(1000);
  });
});

describe("quotient de localisation", () => {
  it("vaut 2 quand le secteur pèse deux fois plus dans l'unité que dans la zone", () => {
    const list = [...Array(5)].map((_, i) => company(i, 0, i < 4 ? "resto" : "btp"));
    const unit = { id: "u", label: "u", geometry: { type: "Polygon" as const, coordinates: [] }, areaKm2: 1, coverage: 1, companies: list };
    expect(locationQuotient(unit, "resto", 0.4)).toBeCloseTo(2, 6);
    expect(locationQuotient({ ...unit, companies: list.slice(0, 3) }, "resto", 0.4)).toBeNull();
  });
});

describe("DBSCAN", () => {
  it("trouve deux groupes et un point isolé", () => {
    const pts = [
      ...[...Array(10)].map((_, i) => ({ x: i * 10, y: 0 })),
      ...[...Array(10)].map((_, i) => ({ x: 2000 + i * 10, y: 0 })),
      { x: 1000, y: 1000 },
    ];
    const labels = dbscan(pts, 25, 3);
    expect(new Set(labels.slice(0, 10))).toEqual(new Set([0]));
    expect(new Set(labels.slice(10, 20))).toEqual(new Set([1]));
    expect(labels[20]).toBe(NOISE);
  });
  it("décrit les pôles : effectif, secteur dominant, enveloppe", () => {
    const list = [...[...Array(12)].map((_, i) => company((i % 4) * 20, Math.floor(i / 4) * 20, i < 9 ? "resto" : "it")), company(3000, 3000)];
    const { poles, noise } = detectPoles(list, origin, 50, 5);
    expect(poles).toHaveLength(1);
    expect(noise).toBe(1);
    expect(poles[0].companies).toHaveLength(12);
    expect(poles[0].dominant).toEqual({ category: "resto", share: 0.75 });
    expect(poles[0].areaKm2).toBeGreaterThan(0);
  });
});

describe("indice du plus proche voisin", () => {
  it("détecte une répartition agrégée", () => {
    const pts = [...Array(50)].map((_, i) => company((i % 5) * 5, Math.floor(i / 5) * 5));
    const r = nearestNeighbourIndex(pts, 4)!;
    expect(r.ratio).toBeLessThan(0.2);
    expect(r.z).toBeLessThan(-1.96);
  });
  it("détecte une répartition régulière (grille)", () => {
    const pts = [...Array(100)].map((_, i) => company((i % 10) * 200, Math.floor(i / 10) * 200));
    const r = nearestNeighbourIndex(pts, 4)!;
    expect(r.observedM).toBeCloseTo(200, 0);
    expect(r.ratio).toBeGreaterThan(1.5);
  });
  it("ignore les doublons d'adresse", () => {
    const pts = [company(0, 0, "it", "a"), company(0, 0, "it", "b"), company(100, 0), company(0, 100)];
    expect(nearestNeighbourIndex(pts, 1)!.n).toBe(3);
  });
});

describe("discrétisation", () => {
  const values = [1, 1, 2, 2, 3, 10, 11, 12, 30, 31, 32, 33];
  it("quantiles : classes d'effectifs comparables", () => {
    const b = classBreaks(values, 3, "quantile");
    expect(b[0]).toBe(1);
    expect(b[b.length - 1]).toBe(33);
    const sizes = [0, 0, 0];
    for (const v of values) sizes[classOf(v, b)]++;
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(2);
  });
  it("Jenks : sépare les groupes naturels", () => {
    expect(classBreaks(values, 3, "jenks")).toEqual([1, 10, 30, 33]);
  });
  it("intervalles égaux", () => {
    expect(classBreaks([0, 3, 7, 10], 2, "equal")).toEqual([0, 5, 10]);
  });
  it("une classe par valeur quand il y a peu de valeurs", () => {
    const b = classBreaks([1, 2, 2, 3], 5, "jenks");
    expect([1, 2, 3].map((v) => classOf(v, b))).toEqual([0, 1, 2]);
  });
});
