import { describe, expect, it } from "vitest";
import type { Company } from "../types";
import { aliveAt, buildTimeline } from "./timeline";
import { companiesToCSV, companiesToGeoJSON, slug } from "./export";
import { ImportError, parseGeoJSON } from "./importGeo";
import { toLambert93 } from "./projection";
import { decodeShare, DEFAULT_SHARE, encodeShare } from "./urlState";

const base: Company = {
  id: "12345678900011", siren: "123456789", name: "CAFÉ \"LE ZINC\"; BAR", tradeName: "", naf: "56.30Z", section: "I", category: "resto",
  address: "1 RUE X 69002 LYON", city: "LYON", isHeadOffice: true, headOfficeCity: "LYON", isSoleTrader: false, isClosed: false,
  createdAt: "2010-05-01", closedAt: null, lat: 45.76, lng: 4.83, directors: [], employer: null, staffBand: null,
};

describe("analyse temporelle", () => {
  const closed = { ...base, isClosed: true, createdAt: "2012-01-01", closedAt: "2015-06-30" };
  it("indique si un établissement existait à une date", () => {
    expect(aliveAt(base, 2009)).toBe(false);
    expect(aliveAt(base, 2010)).toBe(true);
    expect(aliveAt(closed, 2014)).toBe(true);
    expect(aliveAt(closed, 2015)).toBe(false);
    expect(aliveAt({ ...closed, closedAt: null }, 2014)).toBeNull();
  });
  it("compte créations, fermetures et stock par année", () => {
    const old = { ...base, createdAt: "1975-01-01" };
    const placeholder = { ...base, createdAt: "1900-01-01" };
    const t = buildTimeline([base, closed, old, placeholder, { ...base, createdAt: null }], 2016, 2010);
    const at = (y: number) => t.bins.find((b) => b.year === y)!;
    expect(t.before).toBe(1);
    expect(t.unknown).toBe(2);
    expect(at(2010)).toMatchObject({ created: 1, closed: 0, stock: 2 });
    expect(at(2012)).toMatchObject({ created: 1, stock: 3 });
    expect(at(2015)).toMatchObject({ closed: 1, stock: 2 });
  });
});

describe("export", () => {
  it("écrit un GeoJSON en WGS84 avec les coordonnées Lambert-93 en attributs", () => {
    const fc = companiesToGeoJSON([base]);
    const f = fc.features[0] as { geometry: { coordinates: number[] }; properties: Record<string, unknown> };
    expect(f.geometry.coordinates).toEqual([4.83, 45.76]);
    const l93 = toLambert93(base);
    expect(f.properties.x_l93).toBe(Math.round(l93.x));
    expect(f.properties.categorie).toBe("Restauration & hôtellerie");
  });
  it("laisse Lambert-93 vide outre-mer", () => {
    const fc = companiesToGeoJSON([{ ...base, lat: 16.24, lng: -61.53 }]);
    expect((fc.features[0].properties as Record<string, unknown>).x_l93).toBeNull();
  });
  it("écrit un CSV pour Excel : BOM, point-virgule, guillemets échappés", () => {
    const csv = companiesToCSV([base]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const [header, row] = csv.slice(1).split("\r\n");
    expect(header.split(";")).toContain("x_l93");
    expect(row).toContain('"CAFÉ ""LE ZINC""; BAR"');
    expect(row.split(";").length).toBeGreaterThan(header.split(";").length - 1);
  });
  it("fabrique des noms de fichiers sûrs", () => {
    expect(slug("Lyon 2e Arrondissement (69)")).toBe("lyon-2e-arrondissement-69");
  });
});

describe("import GeoJSON", () => {
  it("lit une FeatureCollection WGS84 et en extrait la surface", () => {
    const layer = parseGeoJSON(JSON.stringify({
      type: "FeatureCollection",
      features: [
        { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[4.8, 45.7], [4.9, 45.7], [4.9, 45.8], [4.8, 45.7]]] } },
        { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [4.85, 45.75] } },
      ],
    }), "zone.geojson");
    expect(layer.crs).toBe("EPSG:4326");
    expect(layer.counts).toEqual({ points: 1, lines: 0, polygons: 1 });
    expect(layer.area?.type).toBe("Polygon");
  });
  it("reprojette un fichier Lambert-93 (déclaré ou reconnu)", () => {
    const p = toLambert93({ lat: 45.76, lng: 4.83 });
    for (const crs of [{ type: "name", properties: { name: "urn:ogc:def:crs:EPSG::2154" } }, undefined]) {
      const layer = parseGeoJSON(JSON.stringify({ type: "Feature", crs, properties: {}, geometry: { type: "Point", coordinates: [p.x, p.y] } }), "pt.geojson");
      expect(layer.crs).toBe("EPSG:2154");
      const [lng, lat] = (layer.data.features[0].geometry as { coordinates: number[] }).coordinates;
      expect(lat).toBeCloseTo(45.76, 6);
      expect(lng).toBeCloseTo(4.83, 6);
    }
  });
  it("refuse les fichiers invalides ou dans un autre système", () => {
    expect(() => parseGeoJSON("pas du json", "x")).toThrow(ImportError);
    expect(() => parseGeoJSON('{"type":"Truc"}', "x")).toThrow(ImportError);
    expect(() => parseGeoJSON(JSON.stringify({ type: "Feature", crs: { properties: { name: "EPSG:3857" } }, geometry: { type: "Point", coordinates: [1, 1] } }), "x")).toThrow(/3857/);
  });
});

describe("lien partageable", () => {
  it("restitue l'état encodé", () => {
    const s = {
      ...DEFAULT_SHARE,
      anchor: { pos: { lat: 45.76, lng: 4.83 }, label: "Lyon 2e (69)" },
      zoneMode: "isochrone" as const,
      iso: { profile: "pedestrian" as const, minutes: 15 },
      analysis: "hex" as const,
      metric: "lq" as const,
      lqCategory: "resto" as const,
      hexSize: 300,
      basemap: "ortho" as const,
      cadastre: true,
      year: 2015,
      hidden: ["btp" as const],
      apiFilter: true,
    };
    expect(decodeShare("#" + encodeShare(s))).toEqual(s);
  });
  it("partage une zone dessinée", () => {
    const drawn: [number, number][] = [[4.8, 45.7], [4.9, 45.7], [4.85, 45.8]];
    const back = decodeShare(encodeShare({ ...DEFAULT_SHARE, zoneMode: "draw", drawn }));
    expect(back.zoneMode).toBe("draw");
    expect(back.drawn).toEqual(drawn);
  });
  it("ignore les valeurs invalides", () => {
    const s = decodeShare("#p=999,1&r=-3&a=nope&b=x&off=zzz,it");
    expect(s.anchor).toBeNull();
    expect(s.radiusKm).toBe(DEFAULT_SHARE.radiusKm);
    expect(s.analysis).toBe("points");
    expect(s.hidden).toEqual(["it"]);
  });
});
