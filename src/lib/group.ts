import type { CategoryKey, Company } from "../types";

export interface Group {
  key: string;
  lat: number;
  lng: number;
  companies: Company[];
  category: CategoryKey;
  closed: boolean;
}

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
  return [...byKey.entries()].map(([key, list]) => ({ key, lat: list[0].lat, lng: list[0].lng, companies: list, category: dominantCategory(list), closed: list.every((c) => c.isClosed) }));
}
