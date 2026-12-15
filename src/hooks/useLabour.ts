import { useEffect, useRef, useState } from "react";
import type { LatLng } from "../types";
import { fetchCommuneInfo, type CommuneInfo } from "../api/geo";
import {
  departmentOf,
  fetchCensus,
  fetchCommuneSalaried,
  fetchHires,
  fetchRecruitment,
  fetchUnemploymentRates,
  fetchZoneSalaried,
  type Census,
  type CommuneSalaried,
  type Hires,
  type Point,
  type Recruitment,
  type UnemploymentRates,
} from "../api/labour";

export interface Part<T> {
  data: T | null;
  error: boolean;
}

export interface LabourData {
  commune: CommuneInfo;
  department: string;
  zone: { code: string; name: string } | null;
  recruitment: Part<Recruitment>;
  hires: Part<Hires>;
  rates: Part<UnemploymentRates>;
  census: Part<Census>;
  communeSalaried: Part<CommuneSalaried>;
  zoneSalaried: Part<Point[]>;
}

const byCommune = new Map<string, Promise<LabourData>>();
const communeAt = new Map<string, Promise<CommuneInfo | null>>();

const part = async <T,>(p: Promise<T | null>): Promise<Part<T>> => {
  try {
    return { data: await p, error: false };
  } catch {
    return { data: null, error: true };
  }
};

const hasError = (d: LabourData) => [d.recruitment, d.hires, d.rates, d.census, d.communeSalaried, d.zoneSalaried].some((p) => p.error);

function loadCommune(commune: CommuneInfo): Promise<LabourData> {
  let pending = byCommune.get(commune.code);
  if (!pending) {
    const department = departmentOf(commune.code);
    pending = (async () => {
      const [communeSalaried, recruitment, hires, rates] = await Promise.all([
        part(fetchCommuneSalaried(commune.code)),
        part(fetchRecruitment(commune.code)),
        part(fetchHires(department)),
        part(fetchUnemploymentRates(department)),
      ]);
      const zone = communeSalaried.data?.zone ?? null;
      const [census, zoneSalaried] = await Promise.all([
        part(fetchCensus(commune, zone)),
        zone ? part(fetchZoneSalaried(zone.code)) : Promise.resolve({ data: null, error: false }),
      ]);
      return { commune, department, zone, recruitment, hires, rates, census, communeSalaried, zoneSalaried };
    })();
    byCommune.set(commune.code, pending);
    pending.then((d) => hasError(d) && byCommune.delete(commune.code));
  }
  return pending;
}

function communeFor(center: LatLng, key: string): Promise<CommuneInfo | null> {
  let pending = communeAt.get(key);
  if (!pending) {
    pending = fetchCommuneInfo(center);
    communeAt.set(key, pending);
    pending.catch(() => communeAt.delete(key));
  }
  return pending;
}

export interface LabourState {
  data: LabourData | null;
  loading: boolean;
  error: string | null;
}

export function useLabour(center: LatLng | null): LabourState {
  const [state, setState] = useState<LabourState & { key: string }>({ key: "", data: null, loading: false, error: null });
  const key = center ? `${center.lat.toFixed(5)},${center.lng.toFixed(5)}` : "";
  const centerRef = useRef(center);
  centerRef.current = center;

  useEffect(() => {
    const center = centerRef.current;
    if (!center) return;
    let live = true;
    setState((s) => ({ key, data: s.key === key ? s.data : null, loading: true, error: null }));
    communeFor(center, key)
      .then((commune) => {
        if (!commune) throw new Error("Aucune commune française à cet endroit.");
        return loadCommune(commune);
      })
      .then((data) => live && setState({ key, data, loading: false, error: null }))
      .catch((e) => live && setState({ key, data: null, loading: false, error: e instanceof Error ? e.message : "Données indisponibles." }));
    return () => {
      live = false;
    };
  }, [key]);

  return state.key === key ? state : { data: null, loading: !!center, error: null };
}
