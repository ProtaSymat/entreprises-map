import { describe, expect, it } from "vitest";
import { fromLambert93, inMetropole, localProjection, toLambert93 } from "./projection";

const REFERENCES = [
  { name: "origine de la projection", ll: { lat: 46.5, lng: 3 }, xy: { x: 700000, y: 6600000 } },
  { name: "Paris", ll: { lat: 48.8566, lng: 2.3522 }, xy: { x: 652469.023, y: 6862035.259 } },
  { name: "Nantes", ll: { lat: 47.2184, lng: -1.5536 }, xy: { x: 355577.802, y: 6689723.103 } },
  { name: "Corse", ll: { lat: 42.7, lng: 9.45 }, xy: { x: 1228546.045, y: 6199420.644 } },
];

describe("Lambert-93", () => {
  for (const r of REFERENCES) {
    it(`projette ${r.name} au centimètre près`, () => {
      const p = toLambert93(r.ll);
      expect(Math.abs(p.x - r.xy.x)).toBeLessThan(0.01);
      expect(Math.abs(p.y - r.xy.y)).toBeLessThan(0.01);
    });
    it(`revient à ${r.name} par la projection inverse`, () => {
      const ll = fromLambert93(r.xy);
      expect(ll.lat).toBeCloseTo(r.ll.lat, 7);
      expect(ll.lng).toBeCloseTo(r.ll.lng, 7);
    });
  }
  it("reconnaît la métropole", () => {
    expect(inMetropole({ lat: 48.85, lng: 2.35 })).toBe(true);
    expect(inMetropole({ lat: 16.24, lng: -61.53 })).toBe(false);
  });
});

describe("projection locale", () => {
  it("donne des distances en mètres cohérentes avec haversine", () => {
    const proj = localProjection({ lat: 45.76, lng: 4.83 });
    const a = proj.forward({ lat: 45.76, lng: 4.83 });
    const b = proj.forward({ lat: 45.77, lng: 4.84 });
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(1356, -1);
  });
  it("est réversible", () => {
    const proj = localProjection({ lat: -21.1, lng: 55.5 });
    const ll = proj.inverse(proj.forward({ lat: -21.2, lng: 55.6 }));
    expect(ll.lat).toBeCloseTo(-21.2, 9);
    expect(ll.lng).toBeCloseTo(55.6, 9);
  });
});
