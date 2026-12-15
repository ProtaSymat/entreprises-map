import type { Company, LatLng } from "../types";
import { categoryForSection } from "../lib/categories";
import { withinRadius } from "../lib/zone";
import { createPacer } from "../lib/paging";
import { createStore } from "../lib/cache";

export { withinRadius };

const ENDPOINT = "https://recherche-entreprises.api.gouv.fr/near_point";
export const PER_PAGE = 25;
export const REQUESTS_PER_SECOND = 6.25;
export const CACHE_HOURS = 24;
const CACHE_SCHEMA = "v2";
const pace = createPacer(1000 / REQUESTS_PER_SECOND);

interface CachedPage {
  all: Company[];
  totalPages: number;
  totalResults: number;
}
const pageCache = createStore<CachedPage>("pages", CACHE_HOURS * 3600_000);
export const clearPageCache = () => pageCache.clear();

interface RawDirigeant { nom?: string; prenoms?: string; qualite?: string }
interface RawEtablissement {
  siret?: string;
  latitude?: string | number | null;
  longitude?: string | number | null;
  adresse?: string;
  libelle_commune?: string;
  nom_commercial?: string;
  liste_enseignes?: string[] | null;
  est_siege?: boolean;
  etat_administratif?: string;
  date_creation?: string | null;
  date_fermeture?: string | null;
  caractere_employeur?: string | null;
  tranche_effectif_salarie?: string | null;
}
export interface RawResult {
  siren: string;
  nom_complet?: string;
  nom_raison_sociale?: string;
  activite_principale?: string;
  section_activite_principale?: string;
  nature_juridique?: string;
  etat_administratif?: string;
  date_creation?: string | null;
  date_fermeture?: string | null;
  siege?: RawEtablissement;
  matching_etablissements?: RawEtablissement[] | null;
  dirigeants?: RawDirigeant[];
}
interface ApiResponse {
  results: RawResult[];
  total_pages?: number;
  total_results?: number;
}

const coordsOf = (e: RawEtablissement): LatLng | null => {
  const lat = parseFloat(String(e.latitude));
  const lng = parseFloat(String(e.longitude));
  return Number.isNaN(lat) || Number.isNaN(lng) ? null : { lat, lng };
};

export function normalizeCompanies(r: RawResult): Company[] {
  const section = r.section_activite_principale ?? "";
  const withCoords = (r.matching_etablissements ?? []).filter((e) => coordsOf(e));
  const etabs = withCoords.length > 0 ? withCoords : r.siege ? [r.siege] : [];
  const directors = (r.dirigeants ?? [])
    .filter((d) => d.nom)
    .slice(0, 3)
    .map((d) => `${d.prenoms ? d.prenoms + " " : ""}${d.nom}${d.qualite ? " (" + d.qualite + ")" : ""}`);

  const out: Company[] = [];
  for (const e of etabs) {
    const pos = coordsOf(e);
    if (!pos) continue;
    const isHeadOffice = e.est_siege ?? (!!e.siret && e.siret === r.siege?.siret);
    const isClosed = r.etat_administratif === "C" || e.etat_administratif === "F";
    out.push({
      id: e.siret ?? r.siren,
      siren: r.siren,
      name: r.nom_complet ?? r.nom_raison_sociale ?? "(sans nom)",
      tradeName: e.nom_commercial ?? e.liste_enseignes?.[0] ?? "",
      naf: r.activite_principale ?? "",
      section,
      category: categoryForSection(section),
      address: e.adresse ?? "",
      city: e.libelle_commune ?? "",
      isHeadOffice,
      headOfficeCity: r.siege?.libelle_commune ?? "",
      isSoleTrader: r.nature_juridique === "1000",
      isClosed,
      createdAt: e.date_creation || r.date_creation || null,
      closedAt: isClosed ? e.date_fermeture || r.date_fermeture || null : null,
      lat: pos.lat,
      lng: pos.lng,
      directors,
      employer: e.caractere_employeur === "O" ? true : e.caractere_employeur === "N" ? false : null,
      staffBand: e.tranche_effectif_salarie && e.tranche_effectif_salarie !== "NN" ? e.tranche_effectif_salarie : null,
    });
  }
  return out;
}

export interface Page {
  cached: boolean;
  companies: Company[];
  totalPages: number;
  totalResults: number;
  dropped: number;
}

export interface SearchArea {
  center: LatLng;
  radiusKm: number;
  contains?: (p: LatLng) => boolean;
}

export interface FetchOptions {
  signal?: AbortSignal;
  includeClosed?: boolean;
  sections?: string[];
  retries?: number;
}

export async function fetchCompaniesPage(area: SearchArea, page: number, { signal, includeClosed = false, sections, retries = 3 }: FetchOptions = {}): Promise<Page> {
  const params = new URLSearchParams({
    lat: String(area.center.lat),
    long: String(area.center.lng),
    radius: String(Math.round(area.radiusKm * 1000) / 1000),
    per_page: String(PER_PAGE),
    page: String(page),
    limite_matching_etablissements: "100",
  });
  if (sections?.length) params.set("section_activite_principale", sections.join(","));
  const key = `${CACHE_SCHEMA}|${params}`;
  const cached = await pageCache.get(key);
  if (signal?.aborted) throw new DOMException("Abandon", "AbortError");
  const fetched = cached ?? (await fetchPage(params, signal, retries));
  if (!cached) void pageCache.set(key, fetched);
  const all = fetched.all.filter((c) => includeClosed || !c.isClosed);
  const keep = area.contains ?? ((p: LatLng) => withinRadius(area.center, area.radiusKm, p));
  const inside = all.filter(keep);
  const seen = new Set<string>();
  const companies = inside.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
  return {
    cached: !!cached,
    companies,
    totalPages: fetched.totalPages,
    totalResults: fetched.totalResults,
    dropped: all.length - inside.length,
  };
}

async function fetchPage(params: URLSearchParams, signal: AbortSignal | undefined, retries: number): Promise<CachedPage> {
  await pace(signal);
  const res = await fetch(`${ENDPOINT}?${params}`, { signal });
  if (res.status === 429 && retries > 0) {
    pace.hold(1500);
    return fetchPage(params, signal, retries - 1);
  }
  if (!res.ok) throw new Error(`API Recherche d'entreprises : ${res.status}`);
  const json = (await res.json()) as ApiResponse;
  return {
    all: json.results.flatMap(normalizeCompanies),
    totalPages: json.total_pages ?? 1,
    totalResults: json.total_results ?? json.results.length,
  };
}

export interface CompanySearchResult {
  hits: Company[];
  unlocated: number;
}

export async function searchCompanies(query: string, signal?: AbortSignal): Promise<CompanySearchResult> {
  const id = /^\d+$/.test(query.replace(/[\s.]/g, "")) ? query.replace(/[\s.]/g, "") : null;
  const params = new URLSearchParams({ q: id ?? query.trim(), per_page: "6", page: "1" });
  if (!id) params.set("etat_administratif", "A");
  await pace(signal);
  const res = await fetch(`https://recherche-entreprises.api.gouv.fr/search?${params}`, { signal });
  if (!res.ok) throw new Error(`API Recherche d'entreprises : ${res.status}`);
  const json = (await res.json()) as ApiResponse;

  const hits: Company[] = [];
  let unlocated = 0;
  for (const r of json.results ?? []) {
    const list = normalizeCompanies(r);
    const hit = (id && list.find((c) => c.id === id)) || list[0];
    if (hit) hits.push(hit);
    else unlocated++;
  }
  return { hits, unlocated };
}
