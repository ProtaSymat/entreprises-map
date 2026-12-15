import { describe, expect, it } from "vitest";
import { nearestDate, niceStep, timeOf, valueDomain } from "./timeScale";

describe("échelles de la frise", () => {
  it("place une fin de trimestre sur l'axe des années", () => {
    expect(timeOf("2026-06-30")).toBe(2026.5);
    expect(timeOf("2025-12-31")).toBe(2026);
  });

  it("choisit des pas ronds", () => {
    expect(niceStep(300000)).toBe(100000);
    expect(niceStep(0.07)).toBeCloseTo(0.025);
    expect(niceStep(0)).toBe(1);
  });

  it("encadre les valeurs sans descendre sous zéro pour des grandeurs positives", () => {
    const d = valueDomain([555816, 802839]);
    expect(d.min).toBeLessThanOrEqual(555816);
    expect(d.max).toBeGreaterThanOrEqual(802839);
    expect(d.ticks[0]).toBe(d.min);
    expect(d.ticks[d.ticks.length - 1]).toBe(d.max);
    expect(valueDomain([0.05, 0.12]).min).toBeGreaterThanOrEqual(0);
  });

  it("trouve le trimestre le plus proche du pointeur", () => {
    expect(nearestDate(["2026-03-31", "2026-06-30", "2026-09-30"], 2026.55)).toBe("2026-06-30");
    expect(nearestDate([], 2026)).toBeNull();
  });
});
