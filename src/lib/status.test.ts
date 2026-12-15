import { describe, expect, it } from "vitest";
import { dataNote, statusLines, type LoadState } from "./status";

const idle: LoadState = { phase: null, probes: 0, progress: 0, error: null, tiled: false, coverage: 1, cellCount: 1, totalResults: 0, loadedResults: 0, hasMore: false, dropped: 0 };
const counts = { visible: 120, soleHidden: 0, timeHidden: 0, categoryHidden: 0 };

describe("statusLines", () => {
  it("affiche le message d'accueil sans zone", () => {
    expect(statusLines(idle, counts, null, false, "Cherche une ville")).toEqual(["Cherche une ville"]);
  });

  it("donne priorité à l'erreur puis au chargement", () => {
    expect(statusLines({ ...idle, error: "429" }, counts, null, true, "")).toEqual(["Erreur : 429"]);
    expect(statusLines({ ...idle, phase: "load", progress: 0.42 }, counts, null, true, "")).toEqual(["Chargement… 42 %"]);
    expect(statusLines({ ...idle, phase: "plan", probes: 3 }, counts, null, true, "")[0]).toContain("découpage en secteurs (3)");
  });

  it("n'affiche que les compteurs non nuls", () => {
    const lines = statusLines({ ...idle, totalResults: 300, loadedResults: 250 }, { ...counts, soleHidden: 1, timeHidden: 4 }, 2015, true, "");
    expect(lines[0]).toContain("au 31/12/2015");
    expect(lines).toHaveLength(4);
    expect(lines.join("\n")).toContain("inactifs à cette date");
  });
});

describe("dataNote", () => {
  it("signale un échantillon ou une zone partielle", () => {
    expect(dataNote(idle, false)).toBeNull();
    expect(dataNote({ ...idle, hasMore: true, loadedResults: 1000, totalResults: 4000 }, false)).toContain("Échantillon");
    expect(dataNote({ ...idle, tiled: true, coverage: 0.5 }, true)).toMatch(/Données partielles.*catégories cochées/);
  });
});
