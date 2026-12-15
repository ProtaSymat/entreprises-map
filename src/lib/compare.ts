import type { CategoryKey, Company } from "../types";
import { CATEGORY_KEYS } from "./categories";
import { yearOf } from "./timeline";

export interface ZoneProfile {
  id: string;
  label: string;
  areaKm2: number;
  count: number;
  population: number | null;
  recentShare: number | null;
  shares: Record<CategoryKey, number>;
  complete: boolean;
  savedAt: string;
}

export const RECENT_YEARS = 5;
export const MAX_KEPT = 3;
export const COMPARE_KEY = "entreprises-map:compare:v1";

export function zoneProfile(
  companies: Company[],
  zone: { label: string; areaKm2: number; population?: number | null; complete: boolean },
  now = new Date(),
): ZoneProfile {
  const counts = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0])) as Record<CategoryKey, number>;
  let dated = 0;
  let recent = 0;
  const since = now.getFullYear() - RECENT_YEARS;
  for (const c of companies) {
    counts[c.category]++;
    const y = yearOf(c.createdAt);
    if (y === null) continue;
    dated++;
    if (y >= since) recent++;
  }
  const n = companies.length;
  const shares = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, n ? counts[k] / n : 0])) as Record<CategoryKey, number>;
  return {
    id: `${zone.label}|${now.getTime()}`,
    label: zone.label,
    areaKm2: zone.areaKm2,
    count: n,
    population: zone.population ?? null,
    recentShare: dated ? recent / dated : null,
    shares,
    complete: zone.complete,
    savedAt: now.toISOString(),
  };
}

export const densityKm2 = (p: ZoneProfile) => (p.areaKm2 > 0 ? p.count / p.areaKm2 : 0);
export const perThousand = (p: ZoneProfile) => (p.population ? (p.count / p.population) * 1000 : null);

export function sectorsToShow(profiles: ZoneProfile[], min = 0.02): CategoryKey[] {
  return CATEGORY_KEYS.filter((k) => profiles.some((p) => p.shares[k] >= min)).sort(
    (a, b) => Math.max(...profiles.map((p) => p.shares[b])) - Math.max(...profiles.map((p) => p.shares[a])),
  );
}

export function parseKept(raw: string | null): ZoneProfile[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as ZoneProfile[];
    return Array.isArray(list) ? list.filter((p) => p && typeof p.label === "string" && typeof p.count === "number" && p.shares).slice(0, MAX_KEPT) : [];
  } catch {
    return [];
  }
}
