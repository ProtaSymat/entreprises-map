export const timeOf = (date: string) => Number(date.slice(0, 4)) + Number(date.slice(5, 7)) / 12;

export function niceStep(span: number, count = 3): number {
  if (!(span > 0)) return 1;
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow);
}

export function valueDomain(values: number[], count = 3): { min: number; max: number; ticks: number[] } {
  if (!values.length) return { min: 0, max: 1, ticks: [0, 1] };
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.08;
  const step = niceStep(hi - lo + 2 * pad, count);
  const min = Math.max(lo >= 0 ? 0 : -Infinity, Math.floor((lo - pad) / step) * step);
  const max = Math.ceil((hi + pad) / step) * step;
  const ticks: number[] = [];
  for (let t = min; t <= max + step / 2; t += step) ticks.push(Number(t.toPrecision(12)));
  return { min, max, ticks };
}

export function nearestDate(dates: string[], t: number): string | null {
  let best: string | null = null;
  let gap = Infinity;
  for (const d of dates) {
    const g = Math.abs(timeOf(d) - t);
    if (g < gap) {
      gap = g;
      best = d;
    }
  }
  return best;
}
