import type { AreaGeometry, Position } from "./geometry";
import { fromLambert93 } from "./projection";

type Coords = number | Coords[];
interface RawGeometry {
  type: string;
  coordinates?: Coords;
  geometries?: RawGeometry[];
}
interface RawFeature {
  type: "Feature";
  geometry: RawGeometry | null;
  properties?: Record<string, unknown> | null;
}

export interface ImportedLayer {
  name: string;
  data: { type: "FeatureCollection"; features: RawFeature[] };
  area: AreaGeometry | null;
  crs: "EPSG:4326" | "EPSG:2154";
  counts: { points: number; lines: number; polygons: number };
}

export class ImportError extends Error {}

function declaredEpsg(json: { crs?: { properties?: { name?: string } } }): number | null {
  const name = json.crs?.properties?.name ?? "";
  if (/CRS84/i.test(name)) return 4326;
  const m = name.match(/EPSG:{1,2}(\d+)/i);
  return m ? parseInt(m[1], 10) : null;
}

function firstPosition(c: Coords | undefined): number[] | null {
  if (!Array.isArray(c)) return null;
  if (typeof c[0] === "number") return c as number[];
  for (const x of c) {
    const p = firstPosition(x);
    if (p) return p;
  }
  return null;
}

function mapCoords(c: Coords, fn: (p: number[]) => Position): Coords {
  if (!Array.isArray(c)) return c;
  if (typeof c[0] === "number") return fn(c as number[]);
  return c.map((x) => mapCoords(x, fn));
}

function mapGeometry(g: RawGeometry, fn: (p: number[]) => Position): RawGeometry {
  if (g.type === "GeometryCollection") return { ...g, geometries: (g.geometries ?? []).map((x) => mapGeometry(x, fn)) };
  return { ...g, coordinates: g.coordinates === undefined ? undefined : mapCoords(g.coordinates, fn) };
}

function flatten(g: RawGeometry | null): RawGeometry[] {
  if (!g) return [];
  return g.type === "GeometryCollection" ? (g.geometries ?? []).flatMap(flatten) : [g];
}

export function parseGeoJSON(text: string, name: string): ImportedLayer {
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ImportError("Fichier illisible : ce n'est pas du JSON valide.");
  }
  let features: RawFeature[];
  if (json.type === "FeatureCollection" && Array.isArray(json.features)) features = json.features as RawFeature[];
  else if (json.type === "Feature") features = [json as unknown as RawFeature];
  else if (typeof json.type === "string" && ("coordinates" in json || "geometries" in json)) features = [{ type: "Feature", geometry: json as unknown as RawGeometry, properties: {} }];
  else throw new ImportError("Ce JSON n'est pas du GeoJSON (Feature ou FeatureCollection attendu).");

  const epsg = declaredEpsg(json as { crs?: { properties?: { name?: string } } });
  const sample = features.map((f) => firstPosition(f.geometry?.coordinates ?? f.geometry?.geometries?.[0]?.coordinates)).find(Boolean);
  const looksProjected = !!sample && (Math.abs(sample[0]) > 180 || Math.abs(sample[1]) > 90);
  let crs: ImportedLayer["crs"] = "EPSG:4326";
  if (epsg === 2154 || (epsg === null && looksProjected)) crs = "EPSG:2154";
  else if (epsg !== null && epsg !== 4326) throw new ImportError(`Système de coordonnées EPSG:${epsg} non pris en charge : exporte la couche en EPSG:4326 ou EPSG:2154.`);

  if (crs === "EPSG:2154") {
    if (sample && (sample[0] < 0 || sample[0] > 1.3e6 || sample[1] < 6e6 || sample[1] > 7.2e6))
      throw new ImportError("Coordonnées en mètres hors de la métropole : seul Lambert-93 (EPSG:2154) est reconnu.");
    const toWgs = (p: number[]): Position => {
      const ll = fromLambert93({ x: p[0], y: p[1] });
      return [Math.round(ll.lng * 1e7) / 1e7, Math.round(ll.lat * 1e7) / 1e7];
    };
    features = features.map((f) => ({ ...f, geometry: f.geometry ? mapGeometry(f.geometry, toWgs) : null }));
  }

  const counts = { points: 0, lines: 0, polygons: 0 };
  const polygons: Position[][][] = [];
  for (const f of features)
    for (const g of flatten(f.geometry)) {
      if (/Point/.test(g.type)) counts.points++;
      else if (/LineString/.test(g.type)) counts.lines++;
      else if (g.type === "Polygon") {
        counts.polygons++;
        polygons.push(g.coordinates as Position[][]);
      } else if (g.type === "MultiPolygon") {
        counts.polygons++;
        polygons.push(...(g.coordinates as Position[][][]));
      }
    }
  if (features.length === 0) throw new ImportError("Le fichier ne contient aucun objet.");

  const area: AreaGeometry | null = polygons.length === 0 ? null : polygons.length === 1 ? { type: "Polygon", coordinates: polygons[0] } : { type: "MultiPolygon", coordinates: polygons };
  return { name, data: { type: "FeatureCollection", features }, area, crs, counts };
}

export function describeLayer(l: ImportedLayer): string {
  const parts = [
    l.counts.polygons ? `${l.counts.polygons} surface(s)` : null,
    l.counts.lines ? `${l.counts.lines} ligne(s)` : null,
    l.counts.points ? `${l.counts.points} point(s)` : null,
  ].filter(Boolean);
  return parts.join(", ") || "aucune géométrie";
}
