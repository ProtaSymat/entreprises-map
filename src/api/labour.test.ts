import { afterEach, describe, expect, it, vi } from "vitest";
import { departmentOf, fetchSalaried, sectorLabel, unemploymentFrom } from "./labour";

const obs = (geo: string, status: string, year: string, value: number) => ({
  dimensions: { GEO: `2026-${geo}`, EMPSTA_ENQ: status, TIME_PERIOD: year },
  measures: { OBS_VALUE_NIVEAU: { value } },
});

describe("données emploi", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("calcule le taux de chômage du recensement pour chaque échelle et deux millésimes", () => {
    const u = unemploymentFrom(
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
    expect(unemploymentFrom([], [])).toBeNull();
  });

  it("nettoie les libellés de secteur et trouve le département", () => {
    expect(sectorLabel("IZ Hébergement et restauration")).toBe("Hébergement et restauration");
    expect(sectorLabel("RU autres activités de services")).toBe("Autres activités de services");
    expect(departmentOf("69381")).toBe("69");
    expect(departmentOf("2A004")).toBe("2A");
    expect(departmentOf("97411")).toBe("974");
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
    const s = await fetchSalaried("69381");
    expect(new URL(String(fn.mock.calls[1][0])).searchParams.get("select")).toContain("sum(effectifs_salaries_2025) as n,sum(effectifs_salaries_2024) as p");
    expect(s).toMatchObject({ year: 2025, total: 400, previous: 404, zone: { code: "8421", name: "Lyon" } });
    expect(s?.sectors.map((x) => x.label)).toEqual(["Hébergement et restauration", "Commerce"]);
  });
});
