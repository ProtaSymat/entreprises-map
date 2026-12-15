const URSSAF = "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last";
const MELODI = "https://api.insee.fr/melodi/data/DS_RP_EMPLOI_LR_PRINC";

export interface Sector {
  label: string;
  count: number;
  previous: number | null;
}

export interface SalariedEmployment {
  year: number;
  total: number;
  previous: number | null;
  zone: { code: string; name: string } | null;
  sectors: Sector[];
}

export interface UnemploymentRow {
  scope: "commune" | "zone" | "france";
  label: string;
  rate: number | null;
  previousRate: number | null;
}

export interface Unemployment {
  year: number;
  previousYear: number | null;
  rows: UnemploymentRow[];
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${new URL(url).host} : ${res.status}`);
  return (await res.json()) as T;
}

let latestYear: Promise<number> | null = null;

function urssafLatestYear(): Promise<number> {
  latestYear ??= getJson<{ fields: { name: string }[] }>(URSSAF)
    .then((d) => Math.max(...d.fields.map((f) => Number(/^effectifs_salaries_(\d{4})$/.exec(f.name)?.[1] ?? 0))))
    .catch((e) => {
      latestYear = null;
      throw e;
    });
  return latestYear;
}

export const sectorLabel = (raw: string) => {
  const s = raw.replace(/^[A-Z0-9]{2}\s+/, "").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export async function fetchSalaried(communeCode: string, signal?: AbortSignal): Promise<SalariedEmployment | null> {
  const year = await urssafLatestYear();
  const params = new URLSearchParams({
    select: `secteur_na17,code_zone_d_emploi,zone_d_emploi,sum(effectifs_salaries_${year}) as n,sum(effectifs_salaries_${year - 1}) as p`,
    where: `code_commune="${communeCode}"`,
    group_by: "secteur_na17,code_zone_d_emploi,zone_d_emploi",
    limit: "100",
  });
  const json = await getJson<{ results: { secteur_na17: string; code_zone_d_emploi: string; zone_d_emploi: string; n: number | null; p: number | null }[] }>(`${URSSAF}/records?${params}`, signal);
  if (!json.results.length) return null;
  const sectors = json.results
    .map((r) => ({ label: sectorLabel(r.secteur_na17), count: r.n ?? 0, previous: r.p }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count);
  const first = json.results[0];
  const hasPrevious = json.results.some((r) => r.p !== null);
  return {
    year,
    total: sectors.reduce((s, x) => s + x.count, 0),
    previous: hasPrevious ? json.results.reduce((s, r) => s + (r.p ?? 0), 0) : null,
    zone: first.code_zone_d_emploi ? { code: first.code_zone_d_emploi, name: first.zone_d_emploi } : null,
    sectors,
  };
}

const isMunicipalDistrict = (code: string) => /^(751\d\d|6938\d|132\d\d)$/.test(code);

interface Observation {
  dimensions: { GEO: string; EMPSTA_ENQ: string; TIME_PERIOD: string };
  measures: { OBS_VALUE_NIVEAU: { value: number } };
}

export function unemploymentFrom(observations: Observation[], scopes: { scope: UnemploymentRow["scope"]; geo: string; label: string }[]): Unemployment | null {
  const years = [...new Set(observations.map((o) => Number(o.dimensions.TIME_PERIOD)))].sort((a, b) => b - a);
  if (!years.length) return null;
  const [year, previousYear = null] = years;
  const value = (geo: string, status: string, y: number | null) =>
    y === null ? undefined : observations.find((o) => o.dimensions.GEO.endsWith(geo) && o.dimensions.EMPSTA_ENQ === status && Number(o.dimensions.TIME_PERIOD) === y)?.measures.OBS_VALUE_NIVEAU.value;
  const rate = (geo: string, y: number | null) => {
    const unemployed = value(geo, "2", y);
    const active = value(geo, "1T2", y);
    return unemployed !== undefined && active ? unemployed / active : null;
  };
  return {
    year,
    previousYear,
    rows: scopes.map((s) => ({ scope: s.scope, label: s.label, rate: rate(s.geo, year), previousRate: rate(s.geo, previousYear) })),
  };
}

export async function fetchUnemployment(commune: { code: string; name: string }, zone: { code: string; name: string } | null, signal?: AbortSignal): Promise<Unemployment | null> {
  const scopes = [
    { scope: "commune" as const, geo: `${isMunicipalDistrict(commune.code) ? "ARM" : "COM"}-${commune.code}`, label: commune.name },
    ...(zone ? [{ scope: "zone" as const, geo: `ZE2020-${zone.code}`, label: `Zone d'emploi de ${zone.name}` }] : []),
    { scope: "france" as const, geo: "FRANCE-F", label: "France" },
  ];
  const params = new URLSearchParams({ SEX: "_T", AGE: "Y15T64", EDUC: "_T", RP_MEASURE: "POP" });
  for (const s of scopes) params.append("GEO", s.geo);
  params.append("EMPSTA_ENQ", "2");
  params.append("EMPSTA_ENQ", "1T2");
  const json = await getJson<{ observations?: Observation[] }>(`${MELODI}?${params}`, signal);
  const all = json.observations ?? [];
  const years = [...new Set(all.map((o) => Number(o.dimensions.TIME_PERIOD)))].sort((a, b) => b - a).slice(0, 2);
  return unemploymentFrom(all.filter((o) => years.includes(Number(o.dimensions.TIME_PERIOD))), scopes);
}

export interface RecruitmentJob {
  label: string;
  projects: number;
  difficult: number;
  seasonal: number;
}

export interface Recruitment {
  year: number;
  department: { code: string; name: string };
  projects: number;
  difficult: number;
  seasonal: number;
  jobs: RecruitmentJob[];
}

interface BmoFile {
  year: number;
  departments: Record<string, { name: string; projects: number; difficult: number; seasonal: number; jobs: RecruitmentJob[] }>;
}

let bmo: Promise<BmoFile> | null = null;

export const departmentOf = (communeCode: string) => (/^97/.test(communeCode) ? communeCode.slice(0, 3) : communeCode.slice(0, 2));

export async function fetchRecruitment(communeCode: string): Promise<Recruitment | null> {
  bmo ??= getJson<BmoFile>(`${import.meta.env.BASE_URL}data/bmo-2026.json`).catch((e) => {
    bmo = null;
    throw e;
  });
  const file = await bmo;
  const code = departmentOf(communeCode);
  const d = file.departments[code];
  return d ? { year: file.year, department: { code, name: d.name }, projects: d.projects, difficult: d.difficult, seasonal: d.seasonal, jobs: d.jobs } : null;
}
