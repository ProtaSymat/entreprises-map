import { describe, expect, it } from "vitest";
import type { Company } from "../types";
import { bandLabel, employmentSummary, sizeClass } from "./staff";

const co = (name: string, staffBand: string | null, employer: boolean | null = true): Company => ({
  id: name, siren: "1", name, tradeName: "", naf: "", section: "", category: "commerce", address: "", city: "",
  isHeadOffice: true, headOfficeCity: "", isSoleTrader: false, isClosed: false, createdAt: null, closedAt: null, lat: 0, lng: 0, directors: [],
  employer, staffBand,
});

describe("tranches d'effectif", () => {
  it("donne un libellé lisible", () => {
    expect(bandLabel("12")).toBe("20 à 49 salariés");
    expect(bandLabel("53")).toBe("10\u202f000 salariés ou plus");
    expect(bandLabel("00")).toBe("aucun salarié");
    expect(bandLabel(null)).toBeNull();
  });

  it("range chaque tranche dans une classe de taille", () => {
    expect(sizeClass("03")).toBe("1 à 9");
    expect(sizeClass("12")).toBe("10 à 49");
    expect(sizeClass("31")).toBe("50 à 249");
    expect(sizeClass("32")).toBe("250 et plus");
    expect(sizeClass("00")).toBeNull();
    expect(sizeClass("NN")).toBeNull();
  });

  it("résume les employeurs de la zone sans inventer les tailles inconnues", () => {
    const s = employmentSummary([co("A", "01"), co("B", "22"), co("C", null), co("D", null, false), co("E", "11"), co("F", "00")], 2);
    expect(s).toMatchObject({ total: 6, employers: 5, known: 3 });
    expect(s.classes).toEqual({ "1 à 9": 1, "10 à 49": 1, "50 à 249": 1, "250 et plus": 0 });
    expect(s.largest.map((c) => c.name)).toEqual(["B", "E"]);
  });
});
