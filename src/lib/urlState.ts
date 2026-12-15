import type { CategoryKey, LatLng } from "../types";
import type { TravelProfile } from "../api/geo";
import type { ClassMethod } from "./classify";
import type { Position } from "./geometry";
import type { UnitMetric } from "./units";
import { CATEGORY_KEYS } from "./categories";

export type ZoneMode = "radius" | "isochrone" | "commune" | "iris" | "draw" | "import";
export type AnalysisMode = "points" | "heat" | "hex" | "iris" | "poles";
export type Basemap = "plan" | "planign" | "ortho";

export interface ShareState {
  anchor: { pos: LatLng; label: string } | null;
  zoneMode: ZoneMode;
  radiusKm: number;
  iso: { profile: TravelProfile; minutes: number };
  drawn: Position[] | null;
  analysis: AnalysisMode;
  metric: UnitMetric;
  method: ClassMethod;
  lqCategory: CategoryKey;
  hexSize: number | null;
  bandwidthM: number;
  poles: { eps: number; minPts: number };
  basemap: Basemap;
  cadastre: boolean;
  year: number | null;
  hidden: CategoryKey[];
  apiFilter: boolean;
}

export const DEFAULT_SHARE: ShareState = {
  anchor: null,
  zoneMode: "radius",
  radiusKm: 1,
  iso: { profile: "car", minutes: 10 },
  drawn: null,
  analysis: "points",
  metric: "count",
  method: "quantile",
  lqCategory: "commerce",
  hexSize: null,
  bandwidthM: 250,
  poles: { eps: 80, minPts: 8 },
  basemap: "plan",
  cadastre: false,
  year: null,
  hidden: [],
  apiFilter: false,
};

const ZONE_MODES: ZoneMode[] = ["radius", "isochrone", "commune", "iris", "draw"];
const ANALYSES: AnalysisMode[] = ["points", "heat", "hex", "iris", "poles"];
const METRICS: UnitMetric[] = ["count", "density", "lq"];
const METHODS: ClassMethod[] = ["quantile", "jenks", "equal"];
const BASEMAPS: Basemap[] = ["plan", "planign", "ortho"];

const num = (v: string | null, min: number, max: number): number | null => {
  const n = v === null ? NaN : parseFloat(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
const oneOf = <T extends string>(v: string | null, list: readonly T[]): T | null => (v !== null && (list as readonly string[]).includes(v) ? (v as T) : null);
const r6 = (v: number) => String(Math.round(v * 1e6) / 1e6);

export function encodeShare(s: ShareState): string {
  const p = new URLSearchParams();
  if (s.anchor) {
    p.set("p", `${r6(s.anchor.pos.lat)},${r6(s.anchor.pos.lng)}`);
    p.set("l", s.anchor.label);
  }
  const mode = s.zoneMode === "import" || (s.zoneMode === "draw" && !s.drawn) ? "radius" : s.zoneMode;
  if (mode !== "radius") p.set("z", mode);
  if (mode === "radius") p.set("r", String(s.radiusKm));
  if (mode === "isochrone") p.set("iso", `${s.iso.profile},${s.iso.minutes}`);
  if (mode === "draw" && s.drawn) p.set("poly", s.drawn.map(([lng, lat]) => `${lng.toFixed(5)},${lat.toFixed(5)}`).join(";"));
  if (s.analysis !== "points") p.set("a", s.analysis);
  if (s.analysis === "hex" || s.analysis === "iris") {
    p.set("m", s.metric);
    if (s.metric === "lq") p.set("cat", s.lqCategory);
    else p.set("cl", s.method);
  }
  if (s.analysis === "hex" && s.hexSize) p.set("hex", String(s.hexSize));
  if (s.analysis === "heat") p.set("bw", String(s.bandwidthM));
  if (s.analysis === "poles") p.set("db", `${s.poles.eps},${s.poles.minPts}`);
  if (s.basemap !== "plan") p.set("b", s.basemap);
  if (s.cadastre) p.set("cad", "1");
  if (s.year !== null) p.set("y", String(s.year));
  if (s.hidden.length) p.set("off", s.hidden.join(","));
  if (s.apiFilter) p.set("af", "1");
  return p.toString();
}

export function decodeShare(hash: string): ShareState {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const s: ShareState = { ...DEFAULT_SHARE, iso: { ...DEFAULT_SHARE.iso }, poles: { ...DEFAULT_SHARE.poles } };
  const pos = p.get("p")?.split(",").map(Number);
  if (pos && pos.length === 2 && Math.abs(pos[0]) <= 90 && Math.abs(pos[1]) <= 180 && pos.every(Number.isFinite))
    s.anchor = { pos: { lat: pos[0], lng: pos[1] }, label: p.get("l") ?? "Point partagé" };
  s.zoneMode = oneOf(p.get("z"), ZONE_MODES) ?? "radius";
  s.radiusKm = num(p.get("r"), 0.2, 50) ?? s.radiusKm;
  const [profile, minutes] = (p.get("iso") ?? "").split(",");
  s.iso = { profile: profile === "pedestrian" ? "pedestrian" : "car", minutes: num(minutes ?? null, 1, 60) ?? s.iso.minutes };
  const ring = (p.get("poly") ?? "")
    .split(";")
    .map((pt) => pt.split(",").map(Number))
    .filter((c) => c.length === 2 && c.every(Number.isFinite)) as Position[];
  s.drawn = ring.length >= 3 ? ring : null;
  if (s.zoneMode === "draw" && !s.drawn) s.zoneMode = "radius";
  s.analysis = oneOf(p.get("a"), ANALYSES) ?? "points";
  s.metric = oneOf(p.get("m"), METRICS) ?? s.metric;
  s.method = oneOf(p.get("cl"), METHODS) ?? s.method;
  s.lqCategory = oneOf(p.get("cat"), CATEGORY_KEYS) ?? s.lqCategory;
  s.hexSize = num(p.get("hex"), 20, 20000);
  s.bandwidthM = num(p.get("bw"), 20, 5000) ?? s.bandwidthM;
  const [eps, minPts] = (p.get("db") ?? "").split(",");
  s.poles = { eps: num(eps ?? null, 10, 2000) ?? s.poles.eps, minPts: num(minPts ?? null, 2, 500) ?? s.poles.minPts };
  s.basemap = oneOf(p.get("b"), BASEMAPS) ?? "plan";
  s.cadastre = p.get("cad") === "1";
  s.year = num(p.get("y"), 1800, 2100);
  s.hidden = (p.get("off") ?? "").split(",").filter((k): k is CategoryKey => (CATEGORY_KEYS as string[]).includes(k));
  s.apiFilter = p.get("af") === "1";
  return s;
}
