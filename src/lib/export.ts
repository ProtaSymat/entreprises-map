import type { Company } from "../types";
import { CATEGORIES } from "./categories";
import type { AreaGeometry } from "./geometry";
import { inMetropole, toLambert93 } from "./projection";

function l93(c: Company): { x: number | null; y: number | null } {
  if (!inMetropole(c)) return { x: null, y: null };
  const p = toLambert93(c);
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

function properties(c: Company) {
  const { x, y } = l93(c);
  return {
    siret: c.id,
    siren: c.siren,
    nom: c.name,
    enseigne: c.tradeName || null,
    naf: c.naf,
    section_naf: c.section,
    categorie: CATEGORIES[c.category].label,
    adresse: c.address,
    commune: c.city,
    siege: c.isHeadOffice,
    entrepreneur_individuel: c.isSoleTrader,
    fermee: c.isClosed,
    date_creation: c.createdAt,
    date_fermeture: c.closedAt,
    x_l93: x,
    y_l93: y,
  };
}

export interface Feature<G = unknown, P = Record<string, unknown>> {
  type: "Feature";
  geometry: G;
  properties: P;
}
export interface FeatureCollection<G = unknown, P = Record<string, unknown>> {
  type: "FeatureCollection";
  features: Feature<G, P>[];
}

export function companiesToGeoJSON(companies: Company[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: companies.map((c) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [round(c.lng, 7), round(c.lat, 7)] },
      properties: properties(c),
    })),
  };
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export function areasToGeoJSON(items: { geometry: AreaGeometry; properties: Record<string, unknown> }[]): FeatureCollection {
  return { type: "FeatureCollection", features: items.map((i) => ({ type: "Feature", geometry: i.geometry, properties: i.properties })) };
}

const CSV_COLUMNS = [
  "siret", "siren", "nom", "enseigne", "naf", "section_naf", "categorie", "adresse", "commune", "siege",
  "entrepreneur_individuel", "fermee", "date_creation", "date_fermeture", "latitude", "longitude", "x_l93", "y_l93",
];

export const csvCell = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  const s = typeof v === "boolean" ? (v ? "oui" : "non") : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function companiesToCSV(companies: Company[]): string {
  const rows: Record<string, unknown>[] = companies.map((c) => ({ ...properties(c), latitude: round(c.lat, 7), longitude: round(c.lng, 7) }));
  const lines = [CSV_COLUMNS.join(";"), ...rows.map((r) => CSV_COLUMNS.map((h) => csvCell(r[h])).join(";"))];
  return "\uFEFF" + lines.join("\r\n");
}

export function download(filename: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "zone";
