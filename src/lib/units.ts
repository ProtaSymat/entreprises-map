import type { CategoryKey, Company } from "../types";
import type { AreaGeometry } from "./geometry";

export interface SpatialUnit {
  id: string;
  label: string;
  geometry: AreaGeometry;
  areaKm2: number;
  coverage: number;
  companies: Company[];
}

export type UnitMetric = "count" | "density" | "lq";

export const METRIC_LABELS: Record<UnitMetric, string> = {
  count: "Nombre d'établissements",
  density: "Densité (établissements / km²)",
  lq: "Spécialisation (quotient de localisation)",
};

export const LQ_MIN_COUNT = 5;

export function densityOf(u: SpatialUnit): number {
  const area = u.areaKm2 * u.coverage;
  return area > 0 ? u.companies.length / area : 0;
}

export function locationQuotient(u: SpatialUnit, category: CategoryKey, zoneShare: number): number | null {
  if (u.companies.length < LQ_MIN_COUNT || zoneShare <= 0) return null;
  const n = u.companies.filter((c) => c.category === category).length;
  return n / u.companies.length / zoneShare;
}

export function shareOf(companies: Company[], category: CategoryKey): number {
  if (companies.length === 0) return 0;
  return companies.filter((c) => c.category === category).length / companies.length;
}

export function metricValue(u: SpatialUnit, metric: UnitMetric, category: CategoryKey, zoneShare: number): number | null {
  if (metric === "count") return u.companies.length;
  if (metric === "density") return densityOf(u);
  return locationQuotient(u, category, zoneShare);
}
