import type { CategoryKey, Company } from "../types";

/** Plusieurs entreprises à la même adresse : un seul marqueur sur la carte, avec leur nombre. */
export interface Group {
  key: string;
  lat: number;
  lng: number;
  companies: Company[];
  /** Catégorie affichée : la plus fréquente du groupe (à égalité, la première rencontrée). */
  category: CategoryKey;
}

/** Deux points à moins d'environ 1 m l'un de l'autre (5 décimales) sont considérés à la même adresse. */
export const locationKey = (c: { lat: number; lng: number }) => `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;

function dominantCategory(list: Company[]): CategoryKey {
  const counts = new Map<CategoryKey, number>();
  let best = list[0].category;
  for (const c of list) {
    const n = (counts.get(c.category) ?? 0) + 1;
    counts.set(c.category, n);
    if (n > (counts.get(best) ?? 0)) best = c.category;
  }
  return best;
}

export function groupByLocation(companies: Company[]): Group[] {
  const byKey = new Map<string, Company[]>();
  for (const c of companies) {
    const k = locationKey(c);
    const list = byKey.get(k);
    if (list) list.push(c);
    else byKey.set(k, [c]);
  }
  return [...byKey.entries()].map(([key, list]) => ({ key, lat: list[0].lat, lng: list[0].lng, companies: list, category: dominantCategory(list) }));
}
