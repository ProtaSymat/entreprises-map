import type { Company } from "../types";

const UNKNOWN_DATE_YEAR = 1900;

export const yearOf = (date: string | null): number | null => {
  const y = date ? parseInt(date.slice(0, 4), 10) : NaN;
  return Number.isNaN(y) || y <= UNKNOWN_DATE_YEAR ? null : y;
};

export const TIMELINE_START = 2000;

export function aliveAt(c: Company, year: number): boolean | null {
  const created = yearOf(c.createdAt);
  if (created === null) return null;
  if (created > year) return false;
  if (!c.isClosed) return true;
  const closed = yearOf(c.closedAt);
  if (closed === null) return null;
  return closed > year;
}

export interface YearBin {
  year: number;
  created: number;
  closed: number;
  stock: number;
}

export interface Timeline {
  bins: YearBin[];
  before: number;
  unknown: number;
}

export function buildTimeline(companies: Company[], toYear: number, fromYear = TIMELINE_START): Timeline {
  const bins: YearBin[] = [];
  for (let y = fromYear; y <= toYear; y++) bins.push({ year: y, created: 0, closed: 0, stock: 0 });
  let before = 0;
  let unknown = 0;
  const stockDelta = new Array<number>(bins.length + 1).fill(0);
  for (const c of companies) {
    const created = yearOf(c.createdAt);
    const closed = c.isClosed ? yearOf(c.closedAt) : null;
    if (created === null || (c.isClosed && closed === null)) {
      unknown++;
      continue;
    }
    if (created < fromYear) before++;
    else if (created <= toYear) bins[created - fromYear].created++;
    if (closed !== null && closed >= fromYear && closed <= toYear) bins[closed - fromYear].closed++;
    const start = Math.max(created, fromYear) - fromYear;
    const end = closed === null ? bins.length : Math.min(closed, toYear + 1) - fromYear;
    if (start < end && start < bins.length) {
      stockDelta[start]++;
      stockDelta[end]--;
    }
  }
  let running = 0;
  bins.forEach((b, i) => {
    running += stockDelta[i];
    b.stock = running;
  });
  return { bins, before, unknown };
}
