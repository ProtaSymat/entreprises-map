import { afterEach, describe, expect, it, vi } from "vitest";
import { censusFrom, departmentOf, fetchCommuneSalaried, fetchUnemploymentRates, hiresFrom, parseBdm, quarterEnd, quarterLabel, sectorLabel, yearOnYear } from "./labour";

const obs = (geo: string, status: string, year: string, value: number) => ({
  dimensions: { GEO: `2026-${geo}`, EMPSTA_ENQ: status, TIME_PERIOD: year },
  measures: { OBS_VALUE_NIVEAU: { value } },
});

const BDM_XML = `<?xml version='1.0'?><message:StructureSpecificData><message:DataSet>
<Series REF_AREA="FM" TITLE_FR="Taux de chômage localisé par région - France métropolitaine"><Obs TIME_PERIOD="2026-Q2" OBS_VALUE="8.1" OBS_STATUS="SD"/><Obs TIME_PERIOD="2025-Q2" OBS_VALUE="7.5"/></Series>
<Series REF_AREA="D69" TITLE_FR="Taux de chômage localisé par département - Rhône"><Obs TIME_PERIOD="2026-Q2" OBS_VALUE="7.7"/><Obs TIME_PERIOD="2026-Q1" OBS_VALUE="7.4"/></Series>
</message:DataSet></message:StructureSpecificData>`;

describe("données emploi", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("calcule le taux de chômage du recensement pour chaque échelle et deux millésimes", () => {
    const u = censusFrom(
      [obs("ARM-69381", "2", "2023", 2017), obs("ARM-69381", "1T2", "2023", 16741), obs("ARM-69381", "2", "2017", 2496), obs("ARM-69381", "1T2", "2017", 17209), obs("FRANCE-F", "2", "2023", 10), obs("FRANCE-F", "1T2", "2023", 100)],
      [
        { scope: "commune", geo: "ARM-69381", label: "Lyon 1er" },
        { scope: "france", geo: "FRANCE-F", label: "France" },
      ],
    );
    expect(u?.year).toBe(2023);
    expect(u?.previousYear).toBe(2017);
    expect(u?.rows[0].rate).toBeCloseTo(0.1205, 3);
    expect(u?.rows[0].previousRate).toBeCloseTo(0.145, 3);
    expect(u?.rows[1]).toMatchObject({ rate: 0.1, previousRate: null });
    expect(censusFrom([], [])).toBeNull();
  });

  it("nettoie les libellés, trouve le département et nomme les trimestres", () => {
    expect(sectorLabel("IZ Hébergement et restauration")).toBe("Hébergement et restauration");
    expect(sectorLabel("GSA4 Hôtellerie - Restauration")).toBe("Hôtellerie - Restauration");
    expect(departmentOf("69381")).toBe("69");
    expect(departmentOf("2A004")).toBe("2A");
    expect(departmentOf("97411")).toBe("974");
    expect(quarterEnd("2026-Q2")).toBe("2026-06-30");
    expect(quarterEnd("2026")).toBeNull();
    expect(quarterLabel("2026-09-30")).toBe("T3 2026");
  });

  it("mesure l'évolution sur un an par rapport au même trimestre", () => {
    expect(yearOnYear([{ date: "2025-06-30", value: 100 }, { date: "2026-03-31", value: 90 }, { date: "2026-06-30", value: 110 }])).toBeCloseTo(0.1);
    expect(yearOnYear([{ date: "2026-06-30", value: 110 }])).toBeNull();
  });

  it("lit les séries SDMX de la BDM en ordre chronologique", () => {
    const s = parseBdm(BDM_XML);
    expect(s.get("D69")?.points).toEqual([{ date: "2026-03-31", value: 0.074 }, { date: "2026-06-30", value: 0.077 }]);
    expect(s.get("FM")?.title).toBe("Taux de chômage localisé par région - France métropolitaine");
  });

  it("interroge la BDM pour le département et la France métropolitaine", async () => {
    const fn = vi.fn(async (_url: string) => ({ ok: true, status: 200, text: async () => BDM_XML }));
    vi.stubGlobal("fetch", fn);
    const r = await fetchUnemploymentRates("69");
    expect(String(fn.mock.calls[0][0])).toContain("T.TAUX_CHOMAGE_LOCALISE.PROPORTION.D69+FM.POURCENT.CVS");
    expect(r?.department).toMatchObject({ code: "69", name: "Rhône" });
    expect(r?.france.points[r.france.points.length - 1]).toEqual({ date: "2026-06-30", value: 0.081 });
  });

  it("répartit les embauches par contrat et en fait le total trimestriel", () => {
    const h = hiresFrom(
      [
        { d: "2026-06-30T00:00:00+00:00", c: "CDI", v: 40.4 },
        { d: "2026-06-30T00:00:00+00:00", c: "CDD de moins d'un mois", v: 100 },
        { d: "2026-09-30T00:00:00+00:00", c: "CDI", v: 50 },
        { d: "2026-09-30T00:00:00+00:00", c: "CDD de plus d'un mois", v: 20 },
        { d: "2026-09-30T00:00:00+00:00", c: "CDD de moins d'un mois", v: null },
      ],
      "69",
      [],
    );
    expect(h.byContract.CDI).toEqual([{ date: "2026-06-30", value: 40 }, { date: "2026-09-30", value: 50 }]);
    expect(h.total).toEqual([{ date: "2026-06-30", value: 140 }, { date: "2026-09-30", value: 70 }]);
  });

  it("agrège les salariés URSSAF de la commune sur la dernière année publiée", async () => {
    const fn = vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () =>
        url.includes("/records")
          ? {
              results: [
                { secteur_na17: "GZ Commerce", code_zone_d_emploi: "8421", zone_d_emploi: "Lyon", n: 100, p: 120 },
                { secteur_na17: "IZ Hébergement et restauration", code_zone_d_emploi: "8421", zone_d_emploi: "Lyon", n: 300, p: 280 },
                { secteur_na17: "AZ Agriculture", code_zone_d_emploi: "8421", zone_d_emploi: "Lyon", n: 0, p: 4 },
              ],
            }
          : { fields: [{ name: "effectifs_salaries_2024" }, { name: "effectifs_salaries_2025" }, { name: "code_commune" }] },
    }));
    vi.stubGlobal("fetch", fn);
    const s = await fetchCommuneSalaried("69381");
    expect(new URL(String(fn.mock.calls[1][0])).searchParams.get("select")).toContain("sum(effectifs_salaries_2025) as n,sum(effectifs_salaries_2024) as p");
    expect(s).toMatchObject({ year: 2025, total: 400, previous: 404, zone: { code: "8421", name: "Lyon" } });
    expect(s?.sectors.map((x) => x.label)).toEqual(["Hébergement et restauration", "Commerce"]);
  });
});
