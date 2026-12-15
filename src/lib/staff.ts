import type { Company } from "../types";

const BANDS: Record<string, [number, number | null]> = {
  "00": [0, 0],
  "01": [1, 2],
  "02": [3, 5],
  "03": [6, 9],
  "11": [10, 19],
  "12": [20, 49],
  "21": [50, 99],
  "22": [100, 199],
  "31": [200, 249],
  "32": [250, 499],
  "41": [500, 999],
  "42": [1000, 1999],
  "51": [2000, 4999],
  "52": [5000, 9999],
  "53": [10000, null],
};

export const SIZE_CLASSES = ["1 à 9", "10 à 49", "50 à 249", "250 et plus"] as const;
export type SizeClass = (typeof SIZE_CLASSES)[number];

const nf = new Intl.NumberFormat("fr-FR");

export function bandLabel(code: string | null): string | null {
  const b = code ? BANDS[code] : undefined;
  if (!b) return null;
  const [min, max] = b;
  if (max === null) return `${nf.format(min)} salariés ou plus`;
  if (max === 0) return "aucun salarié";
  return `${nf.format(min)} à ${nf.format(max)} salariés`;
}

export function sizeClass(code: string | null): SizeClass | null {
  const b = code ? BANDS[code] : undefined;
  if (!b || b[0] === 0) return null;
  const min = b[0];
  return min < 10 ? "1 à 9" : min < 50 ? "10 à 49" : min < 250 ? "50 à 249" : "250 et plus";
}

const bandMin = (c: Company) => (c.staffBand ? (BANDS[c.staffBand]?.[0] ?? -1) : -1);

export interface EmploymentSummary {
  total: number;
  employers: number;
  known: number;
  classes: Record<SizeClass, number>;
  largest: Company[];
}

export function employmentSummary(companies: Company[], top = 5): EmploymentSummary {
  const classes = Object.fromEntries(SIZE_CLASSES.map((k) => [k, 0])) as Record<SizeClass, number>;
  let employers = 0;
  let known = 0;
  const sized: Company[] = [];
  for (const c of companies) {
    if (c.employer) employers++;
    const cls = sizeClass(c.staffBand);
    if (!cls) continue;
    known++;
    classes[cls]++;
    sized.push(c);
  }
  sized.sort((a, b) => bandMin(b) - bandMin(a) || a.name.localeCompare(b.name, "fr"));
  return { total: companies.length, employers, known, classes, largest: sized.slice(0, top) };
}
