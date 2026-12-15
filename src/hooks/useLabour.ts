import { useEffect, useRef, useState } from "react";
import type { LatLng } from "../types";
import { fetchCommuneInfo, type CommuneInfo } from "../api/geo";
import { fetchRecruitment, fetchSalaried, fetchUnemployment, type Recruitment, type SalariedEmployment, type Unemployment } from "../api/labour";

export interface Part<T> {
  data: T | null;
  error: boolean;
}

export interface LabourData {
  commune: CommuneInfo;
  salaried: Part<SalariedEmployment>;
  unemployment: Part<Unemployment>;
  recruitment: Part<Recruitment>;
}

const byCommune = new Map<string, Promise<LabourData>>();

const part = async <T,>(p: Promise<T | null>): Promise<Part<T>> => {
  try {
    return { data: await p, error: false };
  } catch {
    return { data: null, error: true };
  }
};

function loadCommune(commune: CommuneInfo): Promise<LabourData> {
  let pending = byCommune.get(commune.code);
  if (!pending) {
    pending = (async () => {
      const [salaried, recruitment] = await Promise.all([part(fetchSalaried(commune.code)), part(fetchRecruitment(commune.code))]);
      const unemployment = await part(fetchUnemployment(commune, salaried.data?.zone ?? null));
      return { commune, salaried, unemployment, recruitment };
    })();
    byCommune.set(commune.code, pending);
    pending.then((d) => {
      if (d.salaried.error || d.unemployment.error || d.recruitment.error) byCommune.delete(commune.code);
    });
  }
  return pending;
}

export function useLabour(center: LatLng | null) {
  const [state, setState] = useState<{ key: string; data: LabourData | null; loading: boolean; error: string | null }>({ key: "", data: null, loading: false, error: null });
  const key = center ? `${center.lat.toFixed(5)},${center.lng.toFixed(5)}` : "";
  const centerRef = useRef(center);
  centerRef.current = center;

  useEffect(() => {
    const center = centerRef.current;
    if (!center) return;
    const ctrl = new AbortController();
    setState((s) => ({ key, data: s.key === key ? s.data : null, loading: true, error: null }));
    fetchCommuneInfo(center, ctrl.signal)
      .then((commune) => {
        if (!commune) throw new Error("Aucune commune française à cet endroit.");
        return loadCommune(commune);
      })
      .then((data) => !ctrl.signal.aborted && setState({ key, data, loading: false, error: null }))
      .catch((e) => !ctrl.signal.aborted && setState({ key, data: null, loading: false, error: e instanceof Error ? e.message : "Données indisponibles." }));
    return () => ctrl.abort();
  }, [key]);

  return state.key === key ? state : { key, data: null, loading: !!center, error: null };
}
