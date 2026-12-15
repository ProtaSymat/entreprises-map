import { afterEach, describe, expect, it, vi } from "vitest";
import { clearPageCache, fetchCompaniesPage, normalizeCompanies, withinRadius } from "./entreprises";
import { namesMatch, normalizeName } from "./overpass";
import { distanceKm } from "../lib/geo";
import { createPacer, pool } from "../lib/paging";

const SIEGE_PARIS = { siret: "35600000000048", latitude: "48.86", longitude: "2.35", adresse: "SIEGE PARIS", libelle_commune: "PARIS" };

describe("normalizeCompanies", () => {
  it("convertit un résultat de l'API (siège seul)", () => {
    const [c] = normalizeCompanies({
      siren: "123456789",
      nom_complet: "BOULANGERIE DUPONT",
      activite_principale: "10.71C",
      section_activite_principale: "C",
      nature_juridique: "5710",
      siege: { siret: "12345678900011", latitude: "43.61", longitude: "3.87", adresse: "1 RUE X", libelle_commune: "MONTPELLIER" },
      dirigeants: [{ nom: "DUPONT", prenoms: "Jean", qualite: "Président" }],
    });
    expect(c.category).toBe("industrie");
    expect(c.lat).toBeCloseTo(43.61);
    expect(c.isHeadOffice).toBe(true);
    expect(c.isSoleTrader).toBe(false);
    expect(c.directors[0]).toBe("Jean DUPONT (Président)");
  });

  it("place l'entreprise à son établissement local, pas à son siège (bug La Poste à Paris)", () => {
    const list = normalizeCompanies({
      siren: "356000000",
      nom_complet: "LA POSTE",
      siege: SIEGE_PARIS,
      matching_etablissements: [
        { siret: "35600000012345", latitude: "48.9", longitude: "1.2", adresse: "BUREAU DE POSTE", libelle_commune: "TILLIERES-SUR-AVRE", est_siege: false },
      ],
    });
    expect(list).toHaveLength(1);
    expect(list[0].city).toBe("TILLIERES-SUR-AVRE");
    expect(list[0].lat).toBeCloseTo(48.9);
    expect(list[0].isHeadOffice).toBe(false);
    expect(list[0].headOfficeCity).toBe("PARIS");
  });

  it("crée un point par établissement trouvé dans la zone", () => {
    const list = normalizeCompanies({
      siren: "1",
      siege: SIEGE_PARIS,
      matching_etablissements: [
        { siret: "a", latitude: 1, longitude: 2 },
        { siret: "b", latitude: 1.001, longitude: 2.001 },
      ],
    });
    expect(list.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("retombe sur le siège si matching_etablissements est vide ou sans coordonnées", () => {
    expect(normalizeCompanies({ siren: "1", siege: SIEGE_PARIS, matching_etablissements: [] })[0].city).toBe("PARIS");
    expect(normalizeCompanies({ siren: "1", siege: SIEGE_PARIS, matching_etablissements: [{ siret: "x" }] })[0].city).toBe("PARIS");
  });

  it("ignore une entreprise sans aucune coordonnée", () => {
    expect(normalizeCompanies({ siren: "1", siege: {} })).toEqual([]);
    expect(normalizeCompanies({ siren: "1" })).toEqual([]);
  });

  it("détecte un entrepreneur individuel", () => {
    const [c] = normalizeCompanies({ siren: "1", nature_juridique: "1000", siege: { latitude: 1, longitude: 2 } });
    expect(c.isSoleTrader).toBe(true);
  });
});

describe("filtre de distance", () => {
  const tillieres = { lat: 48.7666, lng: 1.0833 };
  const paris = { lat: 48.8566, lng: 2.3522 };
  it("calcule une distance réaliste (Tillières → Paris ≈ 94 km)", () => {
    expect(distanceKm(tillieres, paris)).toBeGreaterThan(90);
    expect(distanceKm(tillieres, paris)).toBeLessThan(98);
  });
  it("écarte un point hors du rayon et garde un point dedans", () => {
    expect(withinRadius(tillieres, 3.9, paris)).toBe(false);
    expect(withinRadius(tillieres, 3.9, { lat: 48.768, lng: 1.085 })).toBe(true);
  });
});

describe("rapprochement de noms OSM", () => {
  it("normalise accents, ponctuation et formes juridiques", () => {
    expect(normalizeName("Café de l'Étoile SARL")).toBe("cafe de l etoile");
  });
  it("rapproche un nom commercial d'une raison sociale", () => {
    expect(namesMatch("SARL Boulangerie Dupont", "Boulangerie Dupont")).toBe(true);
    expect(namesMatch("Pharmacie Centrale", "Boulangerie Dupont")).toBe(false);
    expect(namesMatch("", "Boulangerie Dupont")).toBe(false);
  });
});

describe("fetchCompaniesPage", () => {
  const center = { lat: 48.7666, lng: 1.0833 };
  afterEach(async () => {
    vi.unstubAllGlobals();
    await clearPageCache();
  });

  const stubApi = (body: unknown, status = 200) => {
    const fn = vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });
    vi.stubGlobal("fetch", fn);
    return fn;
  };

  it("renvoie les totaux de l'API et compte les points écartés hors zone", async () => {
    stubApi({
      total_results: 2300,
      total_pages: 92,
      results: [
        { siren: "1", siege: SIEGE_PARIS, matching_etablissements: [{ siret: "a", latitude: "48.768", longitude: "1.085" }] },
        { siren: "2", siege: SIEGE_PARIS },
      ],
    });
    const page = await fetchCompaniesPage({ center, radiusKm: 3.9 }, 1);
    expect(page.totalResults).toBe(2300);
    expect(page.totalPages).toBe(92);
    expect(page.companies.map((c) => c.id)).toEqual(["a"]);
    expect(page.dropped).toBe(1);
  });

  it("sert une page déjà reçue depuis le cache, sans requête ni attente", async () => {
    const fn = stubApi({ total_results: 1, total_pages: 1, results: [{ siren: "1", siege: { ...SIEGE_PARIS, latitude: "48.767", longitude: "1.084" } }] });
    const first = await fetchCompaniesPage({ center, radiusKm: 1.5 }, 1);
    const second = await fetchCompaniesPage({ center, radiusKm: 1.5 }, 1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(second.companies.map((c) => c.id)).toEqual(first.companies.map((c) => c.id));
    await fetchCompaniesPage({ center, radiusKm: 1.5 }, 2);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("ne met pas en cache une réponse en erreur", async () => {
    const fn = stubApi({}, 500);
    await expect(fetchCompaniesPage({ center, radiusKm: 1.7 }, 1)).rejects.toThrow("500");
    await expect(fetchCompaniesPage({ center, radiusKm: 1.7 }, 1)).rejects.toThrow("500");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("transmet le signal d'annulation et les paramètres de zone", async () => {
    const fn = stubApi({ results: [] });
    const ctrl = new AbortController();
    await fetchCompaniesPage({ center, radiusKm: 2 }, 7, { signal: ctrl.signal });
    const [url, init] = fn.mock.calls[0];
    expect(String(url)).toContain("page=7");
    expect(String(url)).toContain("radius=2");
    expect(String(url)).toContain("limite_matching_etablissements=100");
    expect(String(url)).not.toContain("section_activite_principale");
    expect((init as RequestInit).signal).toBe(ctrl.signal);
  });

  it("demande seulement les sections NAF voulues", async () => {
    const fn = stubApi({ results: [] });
    await fetchCompaniesPage({ center, radiusKm: 2 }, 1, { sections: ["G", "I"] });
    expect(String(fn.mock.calls[0][0])).toContain("section_activite_principale=G%2CI");
  });

  it("dédoublonne les établissements d'une même page", async () => {
    stubApi({ results: [
      { siren: "1", siege: SIEGE_PARIS, matching_etablissements: [{ siret: "a", latitude: 48.77, longitude: 1.09 }] },
      { siren: "1", siege: SIEGE_PARIS, matching_etablissements: [{ siret: "a", latitude: 48.77, longitude: 1.09 }] },
    ] });
    expect((await fetchCompaniesPage({ center, radiusKm: 3 }, 1)).companies).toHaveLength(1);
  });

  it("filtre par la zone d'étude quand elle n'est pas un cercle", async () => {
    stubApi({ results: [
      { siren: "1", siege: SIEGE_PARIS, matching_etablissements: [{ siret: "a", latitude: 48.77, longitude: 1.09 }] },
      { siren: "2", siege: SIEGE_PARIS, matching_etablissements: [{ siret: "b", latitude: 48.76, longitude: 1.07 }] },
    ] });
    const page = await fetchCompaniesPage({ center, radiusKm: 3, contains: (p) => p.lng > 1.08 }, 1);
    expect(page.companies.map((c) => c.id)).toEqual(["a"]);
    expect(page.dropped).toBe(1);
  });

  it("lève une erreur lisible si l'API répond mal", async () => {
    stubApi({}, 500);
    await expect(fetchCompaniesPage({ center, radiusKm: 3 }, 1)).rejects.toThrow("500");
  });
});

describe("cadenceur", () => {
  afterEach(() => vi.useRealTimers());

  it("espace les départs, quel que soit le nombre d'appelants", async () => {
    vi.useFakeTimers({ now: 0 });
    const pace = createPacer(100);
    const starts: number[] = [];
    const all = Promise.all([0, 1, 2].map(() => pace().then(() => starts.push(Date.now()))));
    await vi.advanceTimersByTimeAsync(500);
    await all;
    expect(starts).toEqual([0, 100, 200]);
  });

  it("libère aussitôt les demandes annulées", async () => {
    vi.useFakeTimers({ now: 0 });
    const pace = createPacer(100);
    const ctrl = new AbortController();
    await pace();
    const stale = [pace(ctrl.signal), pace(ctrl.signal), pace(ctrl.signal)];
    ctrl.abort();
    let at = -1;
    const fresh = pace().then(() => (at = Date.now()));
    await vi.advanceTimersByTimeAsync(300);
    await Promise.all([...stale, fresh]);
    expect(at).toBe(100);
  });

  it("suspend tous les départs après une réponse 429", async () => {
    vi.useFakeTimers({ now: 0 });
    const pace = createPacer(100);
    await pace();
    pace.hold(1500);
    let at = -1;
    const next = pace().then(() => (at = Date.now()));
    await vi.advanceTimersByTimeAsync(2000);
    await next;
    expect(at).toBe(1500);
  });
});

describe("pool", () => {
  it("limite le nombre de tâches simultanées et les traite toutes", async () => {
    let running = 0;
    let peak = 0;
    const seen: number[] = [];
    await pool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      peak = Math.max(peak, ++running);
      await new Promise((r) => setTimeout(r, 1));
      seen.push(n);
      running--;
    });
    expect(peak).toBe(3);
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("s'arrête à la demande", async () => {
    const seen: number[] = [];
    await pool([1, 2, 3, 4], 1, async (n) => void seen.push(n), () => seen.length >= 2);
    expect(seen).toEqual([1, 2]);
  });
});

import { searchCompanies } from "./entreprises";

describe("searchCompanies", () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (results: unknown[]) => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ results }) }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };

  it("cherche par SIRET, sans filtrer les entreprises fermées, et choisit l'établissement du numéro", async () => {
    const fetchMock = stub([
      {
        siren: "356000000", nom_complet: "LA POSTE", section_activite_principale: "H",
        siege: SIEGE_PARIS,
        matching_etablissements: [{ siret: "35600000012345", latitude: "44.2", longitude: "0.3", adresse: "1 RUE DE LA POSTE", libelle_commune: "LAVARDAC" }],
      },
    ]);
    const { hits } = await searchCompanies("356 000 000 12345");
    const url = String((fetchMock.mock.calls[0] as unknown[])[0]);
    expect(url).toContain("q=35600000012345");
    expect(url).not.toContain("etat_administratif");
    expect(hits).toHaveLength(1);
    expect(hits[0].id).toBe("35600000012345");
    expect(hits[0].city).toBe("LAVARDAC");
  });

  it("cherche par nom parmi les entreprises actives et compte celles sans adresse géolocalisée", async () => {
    const fetchMock = stub([
      { siren: "111111111", nom_complet: "BOULANGERIE A", section_activite_principale: "C", siege: { siret: "11111111100011", latitude: "43.6", longitude: "3.8", adresse: "X", libelle_commune: "MONTPELLIER" } },
      { siren: "222222222", nom_complet: "BOULANGERIE B", section_activite_principale: "C", siege: { siret: "22222222200011", adresse: "Y", libelle_commune: "NULLE PART" } },
    ]);
    const { hits, unlocated } = await searchCompanies("boulangerie");
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain("etat_administratif=A");
    expect(hits.map((c) => c.name)).toEqual(["BOULANGERIE A"]);
    expect(unlocated).toBe(1);
  });
});

describe("entreprises fermées", () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    await clearPageCache();
  });
  const raw = {
    siren: "111111111", nom_complet: "ANCIENNE BOULANGERIE", section_activite_principale: "C", etat_administratif: "C",
    siege: { siret: "11111111100011", latitude: "44.2", longitude: "0.3", adresse: "X", libelle_commune: "LAVARDAC", etat_administratif: "F" },
  };
  const stub = () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ results: [raw], total_results: 1, total_pages: 1 }) }));
    vi.stubGlobal("fetch", f);
    return f;
  };
  const center = { lat: 44.2, lng: 0.3 };

  it("garde les dates de création et de fermeture (établissement d'abord, sinon entreprise)", () => {
    const [c] = normalizeCompanies({ ...raw, date_creation: "1990-01-01", date_fermeture: "2019-12-31", siege: { ...raw.siege, date_creation: "1995-03-01" } });
    expect(c.createdAt).toBe("1995-03-01");
    expect(c.closedAt).toBe("2019-12-31");
    const [open] = normalizeCompanies({ ...raw, etat_administratif: "A", date_fermeture: "2019-12-31", siege: { ...raw.siege, etat_administratif: "A" } });
    expect(open.closedAt).toBeNull();
  });

  it("marque comme fermée une entreprise cessée ou un établissement fermé", () => {
    expect(normalizeCompanies(raw)[0].isClosed).toBe(true);
    expect(normalizeCompanies({ ...raw, etat_administratif: "A", siege: { ...raw.siege, etat_administratif: "A" } })[0].isClosed).toBe(false);
  });
  it("par défaut écarte les fermées (l'API ignore le filtre d'état sur la recherche par rayon)", async () => {
    const f = stub();
    const page = await fetchCompaniesPage({ center, radiusKm: 1 }, 1);
    expect(String((f.mock.calls[0] as unknown[])[0])).not.toContain("etat_administratif");
    expect(page.companies).toHaveLength(0);
  });
  it("avec includeClosed, garde les fermées (marquées)", async () => {
    stub();
    const page = await fetchCompaniesPage({ center, radiusKm: 1 }, 1, { includeClosed: true });
    expect(page.companies).toHaveLength(1);
    expect(page.companies[0].isClosed).toBe(true);
  });
});
