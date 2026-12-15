import { describe, expect, it } from "vitest";
import { areaKm2, bboxOf, circlePolygon, containsFn, containsPoint, convexHull, coveringCircle, type AreaGeometry } from "./geometry";
import { distanceKm } from "./geo";

const square: AreaGeometry = {
  type: "Polygon",
  coordinates: [
    [[4.8, 45.7], [4.9, 45.7], [4.9, 45.8], [4.8, 45.8], [4.8, 45.7]],
    [[4.84, 45.74], [4.86, 45.74], [4.86, 45.76], [4.84, 45.76], [4.84, 45.74]],
  ],
};

describe("point dans polygone", () => {
  it("gère l'intérieur, l'extérieur et les trous", () => {
    expect(containsPoint(square, { lat: 45.72, lng: 4.82 })).toBe(true);
    expect(containsPoint(square, { lat: 45.75, lng: 4.85 })).toBe(false);
    expect(containsPoint(square, { lat: 45.9, lng: 4.85 })).toBe(false);
  });
  it("gère les multipolygones", () => {
    const multi: AreaGeometry = { type: "MultiPolygon", coordinates: [square.coordinates as never, [[[5, 46], [5.1, 46], [5.1, 46.1], [5, 46]]]] };
    const inside = containsFn(multi);
    expect(inside({ lat: 46.01, lng: 5.05 })).toBe(true);
    expect(inside({ lat: 45.72, lng: 4.82 })).toBe(true);
    expect(inside({ lat: 46.09, lng: 5.01 })).toBe(false);
  });
});

describe("mesures", () => {
  it("calcule l'aire d'un cercle de 1 km de rayon (π km²)", () => {
    expect(areaKm2(circlePolygon({ lat: 45.76, lng: 4.83 }, 1, 256))).toBeCloseTo(Math.PI, 2);
  });
  it("retranche les trous", () => {
    const full = areaKm2({ type: "Polygon", coordinates: [square.coordinates[0]] });
    const hole = areaKm2({ type: "Polygon", coordinates: [square.coordinates[1]] });
    expect(areaKm2(square)).toBeCloseTo(full - hole, 6);
    expect(full).toBeCloseTo(7.78 * 11.12, 0);
  });
  it("calcule l'emprise et un cercle englobant qui contient tous les sommets", () => {
    expect(bboxOf(square)).toEqual({ minLng: 4.8, minLat: 45.7, maxLng: 4.9, maxLat: 45.8 });
    const c = coveringCircle(square);
    for (const [lng, lat] of square.coordinates[0]) expect(distanceKm(c.center, { lat, lng })).toBeLessThanOrEqual(c.radiusKm + 1e-9);
  });
});

describe("enveloppe convexe", () => {
  it("ne garde que les sommets extérieurs", () => {
    const hull = convexHull([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 0, y: 2 }, { x: 1, y: 0 }]);
    expect(hull).toHaveLength(4);
    expect(hull).not.toContainEqual({ x: 1, y: 1 });
  });
});
