import { describe, expect, it } from "vitest";
import { pinSize } from "./pinSize";

describe("pinSize", () => {
  it("grandit avec le zoom", () => {
    const sizes = [10, 13, 14, 15, 17].map((z) => pinSize(z, false));
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(new Set(sizes).size).toBe(4);
  });
  it("rapetisse les marqueurs quand il y en a beaucoup, sauf de très près", () => {
    for (const z of [10, 14, 15]) expect(pinSize(z, true)).toBeLessThan(pinSize(z, false));
    expect(pinSize(18, true)).toBe(pinSize(18, false));
  });
});
