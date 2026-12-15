import type { LatLng } from "../types";

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

const A = 6378137;
const F = 1 / 298.257222101;
const E = Math.sqrt(2 * F - F * F);
const LON0 = rad(3);
const X0 = 700000;
const Y0 = 6600000;

const mFn = (phi: number) => Math.cos(phi) / Math.sqrt(1 - E * E * Math.sin(phi) ** 2);
const tFn = (phi: number) => Math.tan(Math.PI / 4 - phi / 2) / ((1 - E * Math.sin(phi)) / (1 + E * Math.sin(phi))) ** (E / 2);

const PHI1 = rad(49);
const PHI2 = rad(44);
const N = (Math.log(mFn(PHI1)) - Math.log(mFn(PHI2))) / (Math.log(tFn(PHI1)) - Math.log(tFn(PHI2)));
const BIG_F = mFn(PHI1) / (N * tFn(PHI1) ** N);
const RHO0 = A * BIG_F * tFn(rad(46.5)) ** N;

export interface XY {
  x: number;
  y: number;
}

export const inMetropole = (p: LatLng) => p.lat >= 41 && p.lat <= 51.6 && p.lng >= -5.8 && p.lng <= 10;

export function toLambert93(p: LatLng): XY {
  const rho = A * BIG_F * tFn(rad(p.lat)) ** N;
  const theta = N * (rad(p.lng) - LON0);
  return { x: X0 + rho * Math.sin(theta), y: Y0 + RHO0 - rho * Math.cos(theta) };
}

export function fromLambert93({ x, y }: XY): LatLng {
  const dx = x - X0;
  const dy = RHO0 - (y - Y0);
  const rho = Math.sign(N) * Math.hypot(dx, dy);
  const t = (rho / (A * BIG_F)) ** (1 / N);
  const theta = Math.atan2(dx, dy);
  let phi = Math.PI / 2 - 2 * Math.atan(t);
  for (let i = 0; i < 15; i++) {
    const s = E * Math.sin(phi);
    const next = Math.PI / 2 - 2 * Math.atan(t * ((1 - s) / (1 + s)) ** (E / 2));
    if (Math.abs(next - phi) < 1e-12) {
      phi = next;
      break;
    }
    phi = next;
  }
  return { lat: deg(phi), lng: deg(theta / N + LON0) };
}

export interface LocalProjection {
  forward: (p: LatLng) => XY;
  inverse: (p: XY) => LatLng;
}

const EARTH_R = 6371008.8;

export function localProjection(origin: LatLng): LocalProjection {
  const k = Math.cos(rad(origin.lat));
  return {
    forward: (p) => ({ x: EARTH_R * rad(p.lng - origin.lng) * k, y: EARTH_R * rad(p.lat - origin.lat) }),
    inverse: ({ x, y }) => ({ lat: origin.lat + deg(y / EARTH_R), lng: origin.lng + deg(x / (EARTH_R * k)) }),
  };
}
