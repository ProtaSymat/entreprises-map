import { describe, expect, it } from "vitest";
import { areaKm2, circlePolygon, containsPoint, type AreaGeometry } from "./geometry";
import { distanceKm } from "./geo";
import { fmtPct } from "./format";
import { childrenOf, clipToRect, rectRelation, tileBBox, tileCircle, tilesCovering, zoomForWidth } from "./tiles";
import { API_CAP, planLoad, shouldSplit, splitCell, summarizePlan, type Circle } from "./loadPlan";

const paris = { lat: 48.8566, lng: 2.3522 };

describe("tuiles Web Mercator", () => {
  it("retrouve la tuile d'un point connu", () => {
    const [t] = tilesCovering({ minLng: paris.lng, maxLng: paris.lng, minLat: paris.lat, maxLat: paris.lat }, 10);
    expect(t).toEqual({ z: 10, x: 518, y: 352 });
    const b = tileBBox(t);
    expect(paris.lng).toBeGreaterThan(b.minLng);
    expect(paris.lng).toBeLessThan(b.maxLng);
    expect(paris.lat).toBeGreaterThan(b.minLat);
    expect(paris.lat).toBeLessThan(b.maxLat);
  });

  it("découpe une tuile en quatre tuiles qui la pavent", () => {
    const t = { z: 14, x: 8297, y: 5635 };
    const b = tileBBox(t);
    const kids = childrenOf(t).map(tileBBox);
    expect(Math.min(...kids.map((k) => k.minLng))).toBeCloseTo(b.minLng, 12);
    expect(Math.max(...kids.map((k) => k.maxLat))).toBeCloseTo(b.maxLat, 12);
    expect(kids[0].maxLng).toBeCloseTo(kids[1].minLng, 12);
  });

  it("couvre toute la tuile par son cercle", () => {
    const t = { z: 15, x: 16594, y: 11271 };
    const { center, radiusKm } = tileCircle(t);
    const b = tileBBox(t);
    for (const c of [{ lat: b.minLat, lng: b.minLng }, { lat: b.maxLat, lng: b.maxLng }, { lat: b.minLat, lng: b.maxLng }])
      expect(distanceKm(center, c)).toBeLessThan(radiusKm);
  });

  it("choisit un niveau dont les tuiles ont la largeur demandée", () => {
    const z = zoomForWidth(1, paris.lat);
    const b = tileBBox(tilesCovering({ minLng: 2.35, maxLng: 2.35, minLat: 48.85, maxLat: 48.85 }, z)[0]);
    const width = distanceKm({ lat: paris.lat, lng: b.minLng }, { lat: paris.lat, lng: b.maxLng });
    expect(width).toBeGreaterThan(1);
    expect(width).toBeLessThan(2);
  });
});

const square: AreaGeometry = { type: "Polygon", coordinates: [[[2, 48], [3, 48], [3, 49], [2, 49], [2, 48]]] };

describe("rectangle et zone", () => {
  it("distingue dedans, dehors et à cheval", () => {
    expect(rectRelation(square, { minLng: 2.2, maxLng: 2.4, minLat: 48.2, maxLat: 48.4 })).toBe("inside");
    expect(rectRelation(square, { minLng: 3.2, maxLng: 3.4, minLat: 48.2, maxLat: 48.4 })).toBe("outside");
    expect(rectRelation(square, { minLng: 2.9, maxLng: 3.1, minLat: 48.2, maxLat: 48.4 })).toBe("partial");
    expect(rectRelation(square, { minLng: 1, maxLng: 4, minLat: 47, maxLat: 50 })).toBe("partial");
  });

  it("voit un rectangle hors d'une zone concave mais dans son emprise", () => {
    const l: AreaGeometry = { type: "Polygon", coordinates: [[[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2], [0, 0]]] };
    expect(rectRelation(l, { minLng: 1.2, maxLng: 1.8, minLat: 1.2, maxLat: 1.8 })).toBe("outside");
  });

  it("découpe la zone par un rectangle", () => {
    const part = clipToRect(square, { minLng: 2.5, maxLng: 3.5, minLat: 48.5, maxLat: 49.5 })!;
    expect(areaKm2(part) / areaKm2(square)).toBeCloseTo(0.25, 2);
    expect(containsPoint(part, { lat: 48.75, lng: 2.75 })).toBe(true);
    expect(containsPoint(part, { lat: 48.25, lng: 2.25 })).toBe(false);
    expect(clipToRect(square, { minLng: 5, maxLng: 6, minLat: 48, maxLat: 49 })).toBeNull();
  });
});

describe("plan de chargement", () => {
  const dense = async (c: Circle) => {
    const n = Math.round(Math.PI * c.radiusKm ** 2 * 20000);
    const total = Math.min(n, API_CAP);
    return { totalResults: total, totalPages: Math.ceil(total / 25) };
  };

  it("garde une seule recherche quand l'API ne plafonne pas", async () => {
    const zone = circlePolygon(paris, 0.3);
    const plan = await planLoad(zone, { center: paris, radiusKm: 0.3 }, dense);
    expect(plan.tiled).toBe(false);
    expect(plan.cells).toHaveLength(1);
    expect(plan.cells[0].pages).toBe(Math.ceil(5655 / 25));
    expect(plan.cells[0].todo[0]).toBe(2);
  });

  it("découpe une zone dense en secteurs sous le plafond, qui couvrent toute la zone", async () => {
    const zone = circlePolygon(paris, 1);
    const plan = await planLoad(zone, { center: paris, radiusKm: 1 }, dense);
    expect(plan.tiled).toBe(true);
    expect(plan.cells.length).toBeGreaterThan(4);
    expect(plan.cells.every((c) => c.total < API_CAP && !c.capped)).toBe(true);
    const covered = plan.cells.reduce((s, c) => s + c.areaKm2, 0);
    expect(covered / areaKm2(zone)).toBeCloseTo(1, 2);
    const d = plan.cells.map((c) => distanceKm(paris, c.circle.center));
    expect(d).toEqual([...d].sort((a, b) => a - b));
  });

  it("signale une adresse qui dépasse le plafond même au plus fin découpage", async () => {
    const always = async () => ({ totalResults: API_CAP, totalPages: 400 });
    const zone = circlePolygon(paris, 0.05);
    const plan = await planLoad(zone, { center: paris, radiusKm: 0.05 }, always);
    expect(plan.cells.some((c) => c.capped)).toBe(true);
    expect(summarizePlan(plan).capped).toBe(true);
  });

  it("mesure la part de la zone chargée intégralement", async () => {
    const zone = circlePolygon(paris, 1);
    const plan = await planLoad(zone, { center: paris, radiusKm: 1 }, dense);
    expect(summarizePlan(plan).coverage).toBe(0);
    const first = plan.cells[0];
    first.done = first.pages;
    first.todo = [];
    const s = summarizePlan(plan);
    expect(s.coverage).toBeCloseTo(first.areaKm2 / areaKm2(zone), 6);
    expect(s.pending).toHaveLength(plan.cells.length - 1);
  });

  it("redécoupe un gros secteur pas encore entamé, sans perdre de surface", async () => {
    const zone = circlePolygon(paris, 1);
    const plan = await planLoad(zone, { center: paris, radiusKm: 1 }, dense);
    const before = plan.cells.length;
    const area = plan.cells.reduce((s, c) => s + c.areaKm2, 0);
    expect(shouldSplit(plan.cells[0], 40)).toBe(true);
    await splitCell(plan, 0, zone, paris, dense);
    expect(plan.cells.length).toBeGreaterThan(before);
    expect(plan.cells.reduce((s, c) => s + c.areaKm2, 0)).toBeCloseTo(area, 6);
    const c = plan.cells[0];
    c.todo.shift();
    c.done = 2;
    expect(shouldSplit(c, 1)).toBe(false);
  });
});

describe("pourcentage d'avancement", () => {
  it("montre une décimale sous 10 % et n'arrondit jamais vers le haut", () => {
    expect(fmtPct(0.0062)).toBe("0,6 %");
    expect(fmtPct(0.999)).toBe("99 %");
    expect(fmtPct(1)).toBe("100 %");
    expect(fmtPct(0)).toBe("0 %");
  });
});
