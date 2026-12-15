import { fmt, fmtPct, plural } from "./format";

export interface LoadState {
  phase: "plan" | "load" | null;
  probes: number;
  progress: number;
  error: string | null;
  tiled: boolean;
  coverage: number;
  cellCount: number;
  totalResults: number;
  loadedResults: number;
  hasMore: boolean;
  dropped: number;
}

export interface Counts {
  visible: number;
  soleHidden: number;
  timeHidden: number;
  categoryHidden: number;
}

export function loadingLabel(load: LoadState): string | undefined {
  if (load.phase !== "plan") return undefined;
  return load.probes > 1 ? `Zone dense : découpage en secteurs (${load.probes})…` : "Interrogation de l'API…";
}

export function statusLines(load: LoadState, counts: Counts, year: number | null, hasZone: boolean, idleMessage: string): string[] {
  if (load.error) return [`Erreur : ${load.error}`];
  if (load.phase !== null) return [loadingLabel(load) ?? `Chargement… ${Math.round(load.progress * 100)} %`];
  if (!hasZone) return [idleMessage];
  const lines = [
    `${plural(counts.visible, "établissement affiché", "établissements affichés")}${year !== null ? ` au 31/12/${year}` : ""}`,
    counts.soleHidden ? plural(counts.soleHidden, "entrepreneur individuel masqué", "entrepreneurs individuels masqués") : null,
    counts.timeHidden
      ? year !== null
        ? plural(counts.timeHidden, "inactif à cette date", "inactifs à cette date")
        : plural(counts.timeHidden, "fermé masqué", "fermés masqués")
      : null,
    counts.categoryHidden ? plural(counts.categoryHidden, "masqué par les catégories", "masqués par les catégories") : null,
    load.tiled
      ? `Zone chargée à ${fmtPct(load.coverage)} (${fmt(load.cellCount)} secteurs)`
      : load.totalResults
        ? `${fmt(load.loadedResults)} chargés sur ${fmt(load.totalResults)}`
        : null,
    load.dropped ? plural(load.dropped, "point hors zone écarté", "points hors zone écartés") : null,
  ];
  return lines.filter((l): l is string => !!l);
}

export function dataNote(load: LoadState, sectionFilter: boolean): string | null {
  const notes = [
    load.tiled && load.coverage < 1
      ? `Données partielles : ${fmtPct(load.coverage)} de la zone chargée intégralement. Densités et indicateurs sont sous-estimés.`
      : !load.tiled && load.hasMore
        ? `Échantillon : ${fmt(load.loadedResults)} entreprises chargées sur ${fmt(load.totalResults)}.`
        : null,
    sectionFilter ? "Seules les catégories cochées sont chargées : le quotient de localisation ne compare qu'entre elles." : null,
  ];
  return notes.filter(Boolean).join(" ") || null;
}
