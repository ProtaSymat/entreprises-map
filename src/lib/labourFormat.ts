import type { Point } from "../api/labour";

const num = (v: number, digits: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const pct = (v: number | null | undefined, digits = 0) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : `${num(v * 100, digits)} %`);

export const signedPct = (v: number | null) => (v === null || !Number.isFinite(v) ? null : `${v > 0 ? "+" : ""}${num(v * 100, 1)} %`);

export function signedPoints(now: Point | null, before: Point | null): string | null {
  if (!now || !before) return null;
  const d = Math.round((now.value - before.value) * 1000) / 10;
  return `${d > 0 ? "+" : ""}${num(d, 1)} pt`;
}
