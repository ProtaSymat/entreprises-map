import type { Company, LatLng } from "../types";
import type { Position } from "./geometry";
import { localProjection, type XY } from "./projection";
import type { SpatialUnit } from "./units";

const SQRT3 = Math.sqrt(3);

export const HEX_SIZES = [100, 200, 300, 500, 1000, 2000] as const;

export const hexAreaKm2 = (cellM: number) => ((SQRT3 / 2) * cellM * cellM) / 1e6;

export function autoHexSize(zoneAreaKm2: number): number {
  const target = zoneAreaKm2 / 150;
  return HEX_SIZES.reduce((best, s) => (Math.abs(Math.log(hexAreaKm2(s) / target)) < Math.abs(Math.log(hexAreaKm2(best) / target)) ? s : best), HEX_SIZES[0] as number);
}

export function hexAt(p: XY, size: number): { q: number; r: number } {
  const qf = ((SQRT3 / 3) * p.x - p.y / 3) / size;
  const rf = ((2 / 3) * p.y) / size;
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);
  const dq = Math.abs(q - qf);
  const dr = Math.abs(r - rf);
  const ds = Math.abs(s - sf);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q, r };
}

export const hexCenter = (q: number, r: number, size: number): XY => ({ x: size * SQRT3 * (q + r / 2), y: size * 1.5 * r });

function hexVertices(c: XY, size: number, scale = 1): XY[] {
  const out: XY[] = [];
  for (let i = 0; i < 6; i++) {
    const a = ((60 * i - 30) * Math.PI) / 180;
    out.push({ x: c.x + size * scale * Math.cos(a), y: c.y + size * scale * Math.sin(a) });
  }
  return out;
}

function samplePoints(c: XY, size: number): XY[] {
  const pts: XY[] = [c, ...hexVertices(c, size, 0.45), ...hexVertices(c, size, 0.85)];
  for (let i = 0; i < 6; i++) {
    const a = (60 * i * Math.PI) / 180;
    pts.push({ x: c.x + size * 0.7 * Math.cos(a), y: c.y + size * 0.7 * Math.sin(a) });
  }
  return pts;
}

export function hexbin(companies: Company[], origin: LatLng, cellM: number, inZone: (p: LatLng) => boolean): SpatialUnit[] {
  const proj = localProjection(origin);
  const size = cellM / SQRT3;
  const cells = new Map<string, { q: number; r: number; companies: Company[] }>();
  for (const c of companies) {
    const { q, r } = hexAt(proj.forward(c), size);
    const k = `${q},${r}`;
    const cell = cells.get(k);
    if (cell) cell.companies.push(c);
    else cells.set(k, { q, r, companies: [c] });
  }
  const area = hexAreaKm2(cellM);
  return [...cells.values()].map(({ q, r, companies: list }) => {
    const center = hexCenter(q, r, size);
    const samples = samplePoints(center, size);
    const coverage = samples.filter((s) => inZone(proj.inverse(s))).length / samples.length;
    const ring: Position[] = hexVertices(center, size).map((v) => {
      const ll = proj.inverse(v);
      return [ll.lng, ll.lat];
    });
    ring.push(ring[0]);
    return {
      id: `hex:${cellM}:${q},${r}`,
      label: `Maille ${q},${r}`,
      geometry: { type: "Polygon", coordinates: [ring] },
      areaKm2: area,
      coverage: Math.max(coverage, 1 / samples.length),
      companies: list,
    };
  });
}
