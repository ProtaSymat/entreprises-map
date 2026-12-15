const URSSAF = "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets";
const COMMUNE_APE = `${URSSAF}/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last`;
const ZONE_QUARTERLY = `${URSSAF}/effectifs-salaries-et-masse-salariale-du-secteur-prive-par-zone-demploi`;
const HIRES = `${URSSAF}/dpae-par-departement-x-grand-secteur`;
const MELODI = "https://api.insee.fr/melodi/data/DS_RP_EMPLOI_LR_PRINC";
const BDM = "https://api.insee.fr/series/BDM/data/TAUX-CHOMAGE";

export const SERIES_START = 2000;

export interface Point {
  date: string;
  value: number;
}

export interface Sector {
  label: string;
  count: number;
}

export interface CommuneSalaried {
  year: number;
  total: number;
  previous: number | null;
  zone: { code: string; name: string } | null;
  sectors: Sector[];
}

export interface CensusRow {
  scope: "commune" | "zone" | "france";
  label: string;
  rate: number | null;
  previousRate: number | null;
}

export interface Census {
  year: number;
  previousYear: number | null;
  rows: CensusRow[];
}

export interface UnemploymentRates {
  department: { code: string; name: string; points: Point[] };
  france: { name: string; points: Point[] };
}

export const CONTRACTS = ["CDI", "CDD de plus d'un mois", "CDD de moins d'un mois"] as const;
export type Contract = (typeof CONTRACTS)[number];

export interface Hires {
  department: string;
  byContract: Record<Contract, Point[]>;
  total: Point[];
  sectors: Sector[];
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${new URL(url).host} : ${res.status}`);
  return (await res.json()) as T;
}

async function getText(url: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${new URL(url).host} : ${res.status}`);
  return res.text();
}

const day = (d: string) => d.slice(0, 10);

export function quarterLabel(date: string): string {
  const m = Number(date.slice(5, 7));
  return `T${Math.ceil(m / 3)} ${date.slice(0, 4)}`;
}

export function quarterEnd(period: string): string | null {
  const m = /^(\d{4})-Q([1-4])$/.exec(period);
  if (!m) return null;
  const end = ["03-31", "06-30", "09-30", "12-31"][Number(m[2]) - 1];
  return `${m[1]}-${end}`;
}

export const latest = (points: Point[]) => points[points.length - 1] ?? null;

export function yearAgo(points: Point[], date: string): Point | null {
  const target = `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;
  return points.find((p) => p.date === target) ?? null;
}

export function yearOnYear(points: Point[]): number | null {
  const last = latest(points);
  const before = last && yearAgo(points, last.date);
  return last && before && before.value ? last.value / before.value - 1 : null;
}

export const sectorLabel = (raw: string) => {
  const s = raw.replace(/^(GSA\d|[A-Z0-9]{2})\s+/, "").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const departmentOf = (communeCode: string) => (/^97/.test(communeCode) ? communeCode.slice(0, 3) : communeCode.slice(0, 2));

const isMunicipalDistrict = (code: string) => /^(751\d\d|6938\d|132\d\d)$/.test(code);

let communeYear: Promise<number> | null = null;

function communeLatestYear(): Promise<number> {
  communeYear ??= getJson<{ fields: { name: string }[] }>(COMMUNE_APE)
    .then((d) => Math.max(...d.fields.map((f) => Number(/^effectifs_salaries_(\d{4})$/.exec(f.name)?.[1] ?? 0))))
    .catch((e) => {
      communeYear = null;
      throw e;
    });
  return communeYear;
}

export async function fetchCommuneSalaried(communeCode: string, signal?: AbortSignal): Promise<CommuneSalaried | null> {
  const year = await communeLatestYear();
  const params = new URLSearchParams({
    select: `secteur_na17,code_zone_d_emploi,zone_d_emploi,sum(effectifs_salaries_${year}) as n,sum(effectifs_salaries_${year - 1}) as p`,
    where: `code_commune="${communeCode}"`,
    group_by: "secteur_na17,code_zone_d_emploi,zone_d_emploi",
    limit: "100",
  });
  const json = await getJson<{ results: { secteur_na17: string; code_zone_d_emploi: string; zone_d_emploi: string; n: number | null; p: number | null }[] }>(`${COMMUNE_APE}/records?${params}`, signal);
  if (!json.results.length) return null;
  const sectors = json.results
    .map((r) => ({ label: sectorLabel(r.secteur_na17), count: r.n ?? 0 }))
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

export async function fetchZoneSalaried(zoneCode: string, signal?: AbortSignal): Promise<Point[]> {
  const params = new URLSearchParams({
    select: "dernier_jour_du_trimestre as d,sum(effectifs_salaries_cvs) as v",
    where: `code_zone_d_emploi="${zoneCode}" and dernier_jour_du_trimestre>=date'${SERIES_START}-01-01'`,
    group_by: "dernier_jour_du_trimestre",
    order_by: "dernier_jour_du_trimestre",
  });
  const rows = await getJson<{ d: string; v: number | null }[]>(`${ZONE_QUARTERLY}/exports/json?${params}`, signal);
  return rows.filter((r) => r.v !== null).map((r) => ({ date: day(r.d), value: r.v as number }));
}

export function hiresFrom(rows: { d: string; c: string; v: number | null }[], department: string, sectors: Sector[]): Hires {
  const byContract = Object.fromEntries(CONTRACTS.map((c) => [c, [] as Point[]])) as Record<Contract, Point[]>;
  const totals = new Map<string, number>();
  for (const r of rows) {
    if (r.v === null) continue;
    const date = day(r.d);
    const contract = CONTRACTS.find((c) => c === r.c);
    if (contract) byContract[contract].push({ date, value: Math.round(r.v) });
    totals.set(date, (totals.get(date) ?? 0) + r.v);
  }
  for (const c of CONTRACTS) byContract[c].sort((a, b) => a.date.localeCompare(b.date));
  const total = [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, value: Math.round(v) }));
  return { department, byContract, total, sectors };
}

export async function fetchHires(department: string, signal?: AbortSignal): Promise<Hires | null> {
  const where = `code_departement="${department}" and dernier_jour_du_trimestre>=date'${SERIES_START}-01-01'`;
  const params = new URLSearchParams({
    select: "dernier_jour_du_trimestre as d,nature_de_contrat as c,sum(dpae_cvs) as v",
    where,
    group_by: "dernier_jour_du_trimestre,nature_de_contrat",
    order_by: "dernier_jour_du_trimestre",
  });
  const rows = await getJson<{ d: string; c: string; v: number | null }[]>(`${HIRES}/exports/json?${params}`, signal);
  if (!rows.length) return null;
  const last = day(rows[rows.length - 1].d);
  const bySector = new URLSearchParams({
    select: "grand_secteur_d_activite_agrege as s,sum(dpae_cvs) as v",
    where: `code_departement="${department}" and dernier_jour_du_trimestre=date'${last}'`,
    group_by: "grand_secteur_d_activite_agrege",
  });
  const sectorRows = await getJson<{ s: string; v: number | null }[]>(`${HIRES}/exports/json?${bySector}`, signal);
  const sectors = sectorRows
    .map((r) => ({ label: sectorLabel(r.s), count: Math.round(r.v ?? 0) }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count);
  return hiresFrom(rows, department, sectors);
}

export function parseBdm(xml: string): Map<string, { title: string; points: Point[] }> {
  const out = new Map<string, { title: string; points: Point[] }>();
  for (const m of xml.matchAll(/<Series ([^>]*)>([\s\S]*?)<\/Series>/g)) {
    const area = /REF_AREA="([^"]+)"/.exec(m[1])?.[1];
    if (!area) continue;
    const title = /TITLE_FR="([^"]+)"/.exec(m[1])?.[1] ?? "";
    const points: Point[] = [];
    for (const o of m[2].matchAll(/<Obs ([^>]*)\/>/g)) {
      const period = /TIME_PERIOD="([^"]+)"/.exec(o[1])?.[1];
      const value = Number(/OBS_VALUE="([^"]+)"/.exec(o[1])?.[1]);
      const date = period && quarterEnd(period);
      if (date && Number.isFinite(value)) points.push({ date, value: Number((value / 100).toFixed(6)) });
    }
    points.sort((a, b) => a.date.localeCompare(b.date));
    out.set(area, { title: title.replace(/&apos;/g, "'").replace(/&amp;/g, "&"), points });
  }
  return out;
}

export async function fetchUnemploymentRates(department: string, signal?: AbortSignal): Promise<UnemploymentRates | null> {
  const xml = await getText(`${BDM}/T.TAUX_CHOMAGE_LOCALISE.PROPORTION.D${department}+FM.POURCENT.CVS?startPeriod=${SERIES_START}-Q1`, signal);
  const series = parseBdm(xml);
  const dept = series.get(`D${department}`);
  const france = series.get("FM");
  if (!dept?.points.length || !france) return null;
  return {
    department: { code: department, name: dept.title.split(" - ").pop() ?? department, points: dept.points },
    france: { name: "France métropolitaine", points: france.points },
  };
}

interface Observation {
  dimensions: { GEO: string; EMPSTA_ENQ: string; TIME_PERIOD: string };
  measures: { OBS_VALUE_NIVEAU: { value: number } };
}

export function censusFrom(observations: Observation[], scopes: { scope: CensusRow["scope"]; geo: string; label: string }[]): Census | null {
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

export async function fetchCensus(commune: { code: string; name: string }, zone: { code: string; name: string } | null, signal?: AbortSignal): Promise<Census | null> {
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
  return censusFrom(all.filter((o) => years.includes(Number(o.dimensions.TIME_PERIOD))), scopes);
}

export interface RecruitmentJob {
  label: string;
  projects: number;
  difficult: number;
  seasonal: number;
}

interface RecruitmentArea {
  name: string;
  projects: number;
  difficult: number;
  seasonal: number;
  masked: number;
  jobs: RecruitmentJob[];
}

export interface Recruitment extends RecruitmentArea {
  year: number;
  scope: "bassin" | "department";
}

interface BmoFile {
  year: number;
  department: RecruitmentArea & { code: string };
  bassins: Record<string, RecruitmentArea>;
  communes: Record<string, string>;
}

export const BMO_YEAR = 2026;
const bmoFiles = new Map<string, Promise<BmoFile | null>>();

export async function fetchRecruitment(communeCode: string): Promise<Recruitment | null> {
  const dept = departmentOf(communeCode);
  let file = bmoFiles.get(dept);
  if (!file) {
    file = fetch(`${import.meta.env.BASE_URL}data/bmo-${BMO_YEAR}/${dept}.json`).then((res) => {
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`BMO : ${res.status}`);
      return res.json() as Promise<BmoFile>;
    });
    bmoFiles.set(dept, file);
    file.catch(() => bmoFiles.delete(dept));
  }
  const data = await file;
  if (!data) return null;
  const bassin = data.communes[communeCode];
  const area = bassin ? data.bassins[bassin] : undefined;
  return area ? { year: data.year, scope: "bassin", ...area } : { year: data.year, scope: "department", ...data.department };
}
