import type { LatLng } from "../types";
import { containsPoint, type AreaGeometry, type BBox } from "../lib/geometry";

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${new URL(url).host} : ${res.status}`);
  return (await res.json()) as T;
}

const isArea = (g: { type?: string } | null | undefined): g is AreaGeometry => g?.type === "Polygon" || g?.type === "MultiPolygon";

export type TravelProfile = "car" | "pedestrian";

export async function fetchIsochrone(origin: LatLng, profile: TravelProfile, minutes: number, signal?: AbortSignal): Promise<AreaGeometry> {
  const params = new URLSearchParams({
    resource: "bdtopo-valhalla",
    point: `${origin.lng},${origin.lat}`,
    costType: "time",
    costValue: String(minutes * 60),
    profile,
    direction: "departure",
    geometryFormat: "geojson",
  });
  const json = await getJson<{ geometry?: { type?: string } }>(`https://data.geopf.fr/navigation/isochrone?${params}`, signal);
  if (!isArea(json.geometry)) throw new Error("Isochrone indisponible pour ce point");
  return json.geometry;
}

export interface AdminUnit {
  code: string;
  name: string;
  population?: number;
  geometry: AreaGeometry;
}

interface CommuneFeature {
  properties: { nom: string; code: string; population?: number };
  geometry: { type?: string };
}

export async function fetchCommuneAt(p: LatLng, signal?: AbortSignal): Promise<AdminUnit> {
  const base = `https://geo.api.gouv.fr/communes?lat=${p.lat}&lon=${p.lng}&fields=nom,code,population&format=geojson&geometry=contour`;
  for (const type of ["arrondissement-municipal", "commune-actuelle"]) {
    const fc = await getJson<{ features?: CommuneFeature[] }>(`${base}&type=${type}`, signal);
    const f = fc.features?.find((x) => isArea(x.geometry));
    if (f && isArea(f.geometry)) return { code: f.properties.code, name: f.properties.nom, population: f.properties.population, geometry: f.geometry };
  }
  throw new Error("Aucune commune à cet endroit");
}

interface IrisFeature {
  properties: { code_iris: string; nom_iris: string; nom_commune: string; type_iris?: string };
  geometry: { type?: string };
}

export interface IrisUnit {
  code: string;
  name: string;
  commune: string;
  type: string;
  geometry: AreaGeometry;
}

const IRIS_LAYER = "STATISTICALUNITS.IRIS:contours_iris";
const IRIS_PAGE = 1000;

export async function fetchIrisInBBox(b: BBox, signal?: AbortSignal, maxFeatures = 3000): Promise<IrisUnit[]> {
  const out: IrisUnit[] = [];
  for (let start = 0; start < maxFeatures; start += IRIS_PAGE) {
    const params = new URLSearchParams({
      SERVICE: "WFS",
      VERSION: "2.0.0",
      REQUEST: "GetFeature",
      TYPENAMES: IRIS_LAYER,
      OUTPUTFORMAT: "application/json",
      SRSNAME: "EPSG:4326",
      COUNT: String(IRIS_PAGE),
      STARTINDEX: String(start),
      BBOX: `${b.minLat},${b.minLng},${b.maxLat},${b.maxLng},urn:ogc:def:crs:EPSG::4326`,
    });
    const fc = await getJson<{ features?: IrisFeature[] }>(`https://data.geopf.fr/wfs/ows?${params}`, signal);
    const features = fc.features ?? [];
    for (const f of features) {
      if (!isArea(f.geometry)) continue;
      const p = f.properties;
      out.push({ code: p.code_iris, name: p.nom_iris, commune: p.nom_commune, type: p.type_iris ?? "", geometry: f.geometry });
    }
    if (features.length < IRIS_PAGE) break;
  }
  return out;
}

export async function fetchIrisAt(p: LatLng, signal?: AbortSignal): Promise<IrisUnit> {
  const d = 0.0005;
  const list = await fetchIrisInBBox({ minLat: p.lat - d, minLng: p.lng - d, maxLat: p.lat + d, maxLng: p.lng + d }, signal);
  const hit = list.find((u) => containsPoint(u.geometry, p));
  if (!hit) throw new Error("Aucun IRIS à cet endroit");
  return hit;
}

export interface CommuneInfo {
  name: string;
  code: string;
  postcode: string | null;
}

export async function fetchCommuneInfo(p: LatLng, signal?: AbortSignal): Promise<CommuneInfo | null> {
  for (const type of ["arrondissement-municipal", "commune-actuelle"]) {
    const list = await getJson<{ nom: string; code: string; codesPostaux?: string[] }[]>(
      `https://geo.api.gouv.fr/communes?lat=${p.lat}&lon=${p.lng}&fields=nom,code,codesPostaux&type=${type}`,
      signal,
    );
    if (list[0]) return { name: list[0].nom, code: list[0].code, postcode: list[0].codesPostaux?.length === 1 ? list[0].codesPostaux[0] : null };
  }
  return null;
}
