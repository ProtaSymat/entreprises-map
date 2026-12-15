import { describe, expect, it } from "vitest";
import { formatArea, formatLength, pathLengthKm, polygonAreaKm2 } from "./measure";

describe("mesures", () => {
  const a = { lat: 45, lng: 4.8 };
  const b = { lat: 45.01, lng: 4.8 };
  const c = { lat: 45.01, lng: 4.81 };

  it("additionne les segments et ferme le contour d'une surface", () => {
    expect(pathLengthKm([a, b])).toBeCloseTo(1.112, 2);
    expect(pathLengthKm([a, b, c], true)).toBeGreaterThan(pathLengthKm([a, b, c]));
  });

  it("calcule la surface d'un triangle", () => {
    expect(polygonAreaKm2([a, b, c])).toBeCloseTo((1.112 * 0.786) / 2, 1);
    expect(polygonAreaKm2([a, b])).toBe(0);
  });

  it("choisit une unité lisible", () => {
    expect(formatLength(0.0042)).toBe("4,2 m");
    expect(formatLength(0.836)).toBe("836 m");
    expect(formatLength(12.345)).toBe("12,35 km");
    expect(formatArea(0.0005)).toBe("500 m²");
    expect(formatArea(0.2493)).toBe("24,93 ha");
    expect(formatArea(3.14159)).toBe("3,14 km²");
  });
});
