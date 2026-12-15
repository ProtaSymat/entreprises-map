import { useEffect, useMemo, useState } from "react";
import type { CategoryKey, Company } from "../types";
import { fetchIrisInBBox, type IrisUnit } from "../api/geo";
import { areaKm2, bboxOf, containsFn, coverageOf } from "../lib/geometry";
import { autoHexSize, hexbin } from "../lib/hexbin";
import type { PoleAnalysis } from "../lib/dbscan";
import { classBreaks, LQ_BREAKS, type ClassMethod } from "../lib/classify";
import type { NearestNeighbourResult } from "../lib/stats";
import { packCategories, packCoords, type NniTask, type PolesTask } from "../lib/analysisTasks";
import { useJob, type Job } from "./useJob";
import { metricValue, shareOf, type SpatialUnit, type UnitMetric } from "../lib/units";
import { zoneAreaKm2, zoneGeometry, zoneKey, zoneQuery, type Zone } from "../lib/zone";
import type { AnalysisMode } from "../lib/urlState";

export interface AnalysisSettings {
  mode: AnalysisMode;
  metric: UnitMetric;
  method: ClassMethod;
  lqCategory: CategoryKey;
  hexSize: number | null;
  poles: { eps: number; minPts: number };
}

export interface Choropleth {
  units: SpatialUnit[];
  values: Map<string, number | null>;
  breaks: number[];
  zoneShare: number;
  hexSize: number | null;
}

function useIrisUnits(zone: Zone | null, enabled: boolean) {
  const [state, setState] = useState<{ key: string; units: IrisUnit[]; coverage: Map<string, number> } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = zoneKey(zone);

  useEffect(() => {
    if (!enabled || !zone || state?.key === key) return;
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    const geometry = zoneGeometry(zone);
    const inZone = zoneQuery(zone).contains;
    fetchIrisInBBox(bboxOf(geometry), ctrl.signal)
      .then((list) => {
        const coverage = new Map<string, number>();
        const kept = list.filter((u) => {
          const c = coverageOf(u.geometry, inZone);
          coverage.set(u.code, c);
          return c > 0;
        });
        setState({ key, units: kept, coverage });
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : "IRIS indisponibles");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [enabled, key]);

  return { iris: state?.key === key ? state : null, loading, error };
}

export function useAnalysis(companies: Company[], zone: Zone | null, s: AnalysisSettings, loading = false) {
  const { iris, loading: irisLoading, error: irisError } = useIrisUnits(zone, s.mode === "iris");

  const areaKm2Zone = useMemo(() => (zone ? zoneAreaKm2(zone) : 0), [zone]);

  const nniJob = useMemo<Job<NniTask, NearestNeighbourResult | null> | null>(
    () => (zone && !loading ? { task: { kind: "nni", coords: packCoords(companies), areaKm2: areaKm2Zone }, finish: (r) => r } : null),
    [companies, zone, areaKm2Zone, loading],
  );
  const nni = useJob(nniJob).result;

  const units = useMemo<{ units: SpatialUnit[]; hexSize: number | null } | null>(() => {
    if (!zone) return null;
    if (s.mode === "hex") {
      const size = s.hexSize ?? autoHexSize(areaKm2Zone);
      return { units: hexbin(companies, zoneQuery(zone).center, size, zoneQuery(zone).contains), hexSize: size };
    }
    if (s.mode === "iris" && iris) {
      const list = iris.units.map((u) => {
        const inside = containsFn(u.geometry);
        return {
          id: `iris:${u.code}`,
          label: `${u.name} (${u.commune})`,
          geometry: u.geometry,
          areaKm2: areaKm2(u.geometry),
          coverage: iris.coverage.get(u.code) ?? 1,
          companies: companies.filter(inside),
        };
      });
      return { units: list, hexSize: null };
    }
    return null;
  }, [zone, s.mode, s.hexSize, companies, iris, areaKm2Zone]);

  const choropleth = useMemo<Choropleth | null>(() => {
    if (!units) return null;
    const zoneShare = shareOf(companies, s.lqCategory);
    const values = new Map<string, number | null>();
    for (const u of units.units) values.set(u.id, metricValue(u, s.metric, s.lqCategory, zoneShare));
    const breaks = s.metric === "lq" ? LQ_BREAKS : classBreaks([...values.values()].filter((v): v is number => v !== null), 5, s.method);
    return { units: units.units, values, breaks, zoneShare, hexSize: units.hexSize };
  }, [units, companies, s.metric, s.method, s.lqCategory]);

  const poleJob = useMemo<Job<PolesTask, PoleAnalysis> | null>(() => {
    if (!zone || s.mode !== "poles") return null;
    const task: PolesTask = { kind: "poles", coords: packCoords(companies), categories: packCategories(companies), origin: zoneQuery(zone).center, eps: s.poles.eps, minPts: s.poles.minPts };
    return {
      task,
      finish: (r) => ({ noise: r.noise, poles: r.poles.map(({ members, ...rest }) => ({ ...rest, companies: Array.from(members, (i) => companies[i]) })) }),
    };
  }, [zone, s.mode, companies, s.poles.eps, s.poles.minPts]);
  const poles = useJob(poleJob).result;

  return { areaKm2: areaKm2Zone, nni, choropleth, poles, irisLoading, irisError };
}
