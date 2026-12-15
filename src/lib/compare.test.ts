import { describe, expect, it } from "vitest";
import type { CategoryKey, Company } from "../types";
import { densityKm2, parseKept, perThousand, sectorsToShow, zoneProfile } from "./compare";

const co = (category: CategoryKey, createdAt: string | null): Company => ({
  id: Math.random().toString(), siren: "1", name: "X", tradeName: "", naf: "", section: "", category, address: "", city: "",
  isHeadOffice: true, headOfficeCity: "", isSoleTrader: false, isClosed: false, createdAt, closedAt: null, lat: 0, lng: 0, directors: [], employer: null, staffBand: null,
});

describe("profil de zone", () => {
  const now = new Date("2026-06-01");
  const list = [co("resto", "2024-01-01"), co("resto", "1999-01-01"), co("commerce", "2022-05-01"), co("it", null)];
  const p = zoneProfile(list, { label: "Croix-Rousse", areaKm2: 2, population: 8000, complete: true }, now);

  it("calcule parts sectorielles, densité et taux pour 1 000 habitants", () => {
    expect(p.count).toBe(4);
    expect(p.shares.resto).toBe(0.5);
    expect(densityKm2(p)).toBe(2);
    expect(perThousand(p)).toBe(0.5);
  });

  it("calcule la part des créations récentes parmi les établissements datés", () => {
    expect(p.recentShare).toBeCloseTo(2 / 3);
  });

  it("n'affiche que les secteurs présents, du plus au moins représenté", () => {
    expect(sectorsToShow([p])).toEqual(["resto", "commerce", "it"]);
  });

  it("relit les zones gardées en écartant le reste", () => {
    expect(parseKept(JSON.stringify([p, { label: 1 }, p, p, p]))).toHaveLength(3);
    expect(parseKept("{")).toEqual([]);
  });
});
