import { describe, expect, it } from "vitest";
import { groupByLocation } from "./group";
import type { Company } from "../types";

const co = (id: string, lat: number, lng: number, category: Company["category"] = "pro"): Company => ({
  id, siren: id, name: id, tradeName: "", naf: "", section: "", category, address: "", city: "", isHeadOffice: true,
  headOfficeCity: "", isSoleTrader: false, isClosed: false, createdAt: null, closedAt: null, lat, lng, directors: [], employer: null, staffBand: null,
});

describe("groupByLocation", () => {
  it("regroupe les entreprises qui partagent la même adresse", () => {
    const g = groupByLocation([co("a", 44.2, 0.3), co("b", 44.2, 0.3), co("c", 44.3, 0.3)]);
    expect(g).toHaveLength(2);
    expect(g[0].companies.map((c) => c.id)).toEqual(["a", "b"]);
    expect(g[1].companies).toHaveLength(1);
  });
  it("tolère un écart d'arrondi de quelques centimètres", () => {
    expect(groupByLocation([co("a", 44.200001, 0.3), co("b", 44.200002, 0.3)])).toHaveLength(1);
  });
  it("garde séparées deux entreprises à plusieurs dizaines de mètres", () => {
    expect(groupByLocation([co("a", 44.2, 0.3), co("b", 44.2003, 0.3)])).toHaveLength(2);
  });
  it("affiche la catégorie la plus fréquente du groupe", () => {
    const g = groupByLocation([co("a", 1, 1, "immo"), co("b", 1, 1, "pro"), co("c", 1, 1, "pro")]);
    expect(g[0].category).toBe("pro");
  });
});
