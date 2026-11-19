import { describe, expect, it } from "vitest";
import { CATEGORIES, CATEGORY_KEYS, categoryForSection } from "./categories";
import { iconSvg, pinCss } from "./pinStyles";

describe("categoryForSection", () => {
  it("regroupe les sections NAF en grandes catégories", () => {
    expect(categoryForSection("G")).toBe("commerce");
    expect(categoryForSection("I")).toBe("resto");
    expect(categoryForSection("C")).toBe("industrie");
    expect(categoryForSection("M")).toBe("pro");
    expect(categoryForSection("N")).toBe("pro");
  });
  it("retombe sur 'loisirs' pour une section inconnue", () => {
    expect(categoryForSection("")).toBe("loisirs");
    expect(categoryForSection("Z")).toBe("loisirs");
  });
  it("couvre les 21 sections NAF (A à U) sans doublon", () => {
    const sections = CATEGORY_KEYS.flatMap((k) => CATEGORIES[k].sections);
    expect(new Set(sections).size).toBe(sections.length);
    expect([...sections].sort().join("")).toBe("ABCDEFGHIJKLMNOPQRSTU");
  });
});

// --- Distance perceptuelle entre couleurs (CIEDE2000) -----------------------------------------------------------
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex: string) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
function lab(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const rad = (d: number) => (d * Math.PI) / 180;
function deltaE2000(a: [number, number, number], b: [number, number, number]): number {
  const [L1, a1, b1] = a, [L2, a2, b2] = b;
  const Cb = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  const C1 = Math.hypot(a1p, b1), C2 = Math.hypot(a2p, b2);
  const h1 = ((Math.atan2(b1, a1p) * 180) / Math.PI + 360) % 360, h2 = ((Math.atan2(b2, a2p) * 180) / Math.PI + 360) % 360;
  let dh = h2 - h1;
  if (C1 * C2 === 0) dh = 0; else if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(C1 * C2) * Math.sin(rad(dh / 2));
  const Lb = (L1 + L2) / 2, Cbp = (C1 + C2) / 2;
  let hb = h1 + h2;
  if (C1 * C2 !== 0) hb = Math.abs(h1 - h2) <= 180 ? (h1 + h2) / 2 : h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2;
  const T = 1 - 0.17 * Math.cos(rad(hb - 30)) + 0.24 * Math.cos(rad(2 * hb)) + 0.32 * Math.cos(rad(3 * hb + 6)) - 0.2 * Math.cos(rad(4 * hb - 63));
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Rt = -Math.sin(rad(2 * 30 * Math.exp(-(((hb - 275) / 25) ** 2)))) * Rc;
  const Sl = 1 + (0.015 * (Lb - 50) ** 2) / Math.sqrt(20 + (Lb - 50) ** 2), Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T;
  const dL = (L2 - L1) / Sl, dC = (C2 - C1) / Sc, dHs = dH / Sh;
  return Math.sqrt(dL ** 2 + dC ** 2 + dHs ** 2 + Rt * dC * dHs);
}
const contrastWithWhite = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
};

describe("palette des catégories", () => {
  it("compte 13 catégories avec des noms et des couleurs uniques", () => {
    expect(CATEGORY_KEYS).toHaveLength(13);
    expect(new Set(CATEGORY_KEYS.map((k) => CATEGORIES[k].label)).size).toBe(13);
    expect(new Set(CATEGORY_KEYS.map((k) => CATEGORIES[k].color.toLowerCase())).size).toBe(13);
  });
  it("garde deux catégories quelconques nettement distinguables (ΔE2000 ≥ 15)", () => {
    for (let i = 0; i < CATEGORY_KEYS.length; i++) {
      for (let j = i + 1; j < CATEGORY_KEYS.length; j++) {
        const d = deltaE2000(lab(CATEGORIES[CATEGORY_KEYS[i]].color), lab(CATEGORIES[CATEGORY_KEYS[j]].color));
        expect(d, `${CATEGORY_KEYS[i]} / ${CATEGORY_KEYS[j]}`).toBeGreaterThanOrEqual(15);
      }
    }
  });
  it("garde l'icône blanche lisible sur chaque couleur (contraste ≥ 3:1)", () => {
    for (const k of CATEGORY_KEYS) expect(contrastWithWhite(CATEGORIES[k].color), k).toBeGreaterThanOrEqual(3);
  });
});

describe("icônes et marqueurs", () => {
  it("donne une icône distincte à chaque catégorie", () => {
    expect(new Set(CATEGORY_KEYS.map((k) => CATEGORIES[k].icon)).size).toBe(13);
  });
  it("génère pour chaque catégorie une classe de marqueur avec sa couleur et sa propre icône (même source que la légende)", () => {
    const css = pinCss();
    for (const k of CATEGORY_KEYS) {
      expect(css).toContain(`.pin-${k}{--c:${CATEGORIES[k].color}}`);
      expect(css).toContain(encodeURIComponent(iconSvg(CATEGORIES[k].icon)));
    }
  });
});
