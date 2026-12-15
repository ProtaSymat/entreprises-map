import type { Company } from "../types";
import type { Choropleth, AnalysisSettings } from "../hooks/useAnalysis";
import { CATEGORIES } from "./categories";
import type { PoleAnalysis } from "./dbscan";
import { areasToGeoJSON, companiesToCSV, companiesToGeoJSON, slug } from "./export";
import { densityOf } from "./units";
import { SOURCE_LABELS, zoneGeometry, type Zone } from "./zone";

export type ExportKind = "geojson" | "csv" | "zone" | "analysis";

export interface ExportContext {
  zone: Zone | null;
  companies: Company[];
  areaKm2: number;
  settings: AnalysisSettings;
  poles: PoleAnalysis | null;
  choropleth: Choropleth | null;
  date?: Date;
}

export interface ExportFile {
  name: string;
  content: string;
  mime: string;
}

const GEOJSON = "application/geo+json";
const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export function exportFile(what: ExportKind, ctx: ExportContext): ExportFile | null {
  const { zone, companies, settings } = ctx;
  const base = `${slug(zone?.label ?? "zone")}-${(ctx.date ?? new Date()).toISOString().slice(0, 10)}`;
  if (what === "csv") return { name: `${base}.csv`, content: companiesToCSV(companies), mime: "text/csv;charset=utf-8" };
  if (what === "geojson") return { name: `${base}.geojson`, content: JSON.stringify(companiesToGeoJSON(companies)), mime: GEOJSON };
  if (what === "zone") {
    if (!zone) return null;
    const properties = {
      nom: zone.label,
      type: zone.kind === "circle" ? "cercle" : SOURCE_LABELS[zone.source],
      surface_km2: round(ctx.areaKm2, 4),
      etablissements: companies.length,
      population: zone.kind === "area" ? (zone.population ?? null) : null,
    };
    return { name: `${base}-zone.geojson`, content: JSON.stringify(areasToGeoJSON([{ geometry: zoneGeometry(zone), properties }])), mime: GEOJSON };
  }
  if (ctx.poles) {
    const items = ctx.poles.poles.map((p) => ({
      geometry: p.hull,
      properties: {
        pole: `P${p.id}`,
        etablissements: p.companies.length,
        surface_km2: round(p.areaKm2, 4),
        secteur_dominant: CATEGORIES[p.dominant.category].label,
        part_secteur_dominant: round(p.dominant.share, 3),
        eps_m: settings.poles.eps,
        min_pts: settings.poles.minPts,
      },
    }));
    return { name: `${base}-poles.geojson`, content: JSON.stringify(areasToGeoJSON(items)), mime: GEOJSON };
  }
  const c = ctx.choropleth;
  if (!c) return null;
  const items = c.units.map((u) => {
    const value = c.values.get(u.id);
    return {
      geometry: u.geometry,
      properties: {
        id: u.id,
        nom: u.label,
        etablissements: u.companies.length,
        surface_km2: round(u.areaKm2, 4),
        part_dans_zone: round(u.coverage, 3),
        densite_km2: round(densityOf(u), 2),
        indicateur: settings.metric,
        valeur: value === null || value === undefined ? null : round(value, 3),
        ...(settings.metric === "lq" ? { secteur: CATEGORIES[settings.lqCategory].label } : {}),
      },
    };
  });
  const suffix = settings.mode === "hex" ? `hexagones-${c.hexSize}m` : "iris";
  return { name: `${base}-${suffix}.geojson`, content: JSON.stringify(areasToGeoJSON(items)), mime: GEOJSON };
}
