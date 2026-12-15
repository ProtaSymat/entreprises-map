export type ClassMethod = "quantile" | "jenks" | "equal";

export const METHOD_LABELS: Record<ClassMethod, string> = {
  quantile: "Quantiles (effectifs égaux)",
  jenks: "Seuils naturels (Jenks)",
  equal: "Intervalles égaux",
};

export function classBreaks(values: number[], k: number, method: ClassMethod): number[] {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return [];
  const distinct = [...new Set(sorted)];
  if (distinct.length <= k) return [...distinct, distinct[distinct.length - 1]];
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  let inner: number[];
  if (method === "equal") inner = Array.from({ length: k - 1 }, (_, i) => min + ((i + 1) * (max - min)) / k);
  else if (method === "quantile") inner = Array.from({ length: k - 1 }, (_, i) => sorted[Math.floor(((i + 1) * sorted.length) / k)]);
  else inner = jenksInner(sorted, k);
  const b = [min, ...inner].filter((v, i, arr) => i === 0 || v > arr[i - 1]);
  return [...b, max];
}

function jenksInner(sorted: number[], k: number): number[] {
  const data = sorted.length > 1000 ? Array.from({ length: 1000 }, (_, i) => sorted[Math.floor((i * (sorted.length - 1)) / 999)]) : sorted;
  const n = data.length;
  const lower = Array.from({ length: n + 1 }, () => new Array<number>(k + 1).fill(0));
  const cost = Array.from({ length: n + 1 }, () => new Array<number>(k + 1).fill(Infinity));
  for (let j = 1; j <= k; j++) {
    lower[1][j] = 1;
    cost[1][j] = 0;
  }
  for (let l = 2; l <= n; l++) {
    let s1 = 0;
    let s2 = 0;
    let w = 0;
    let v = 0;
    for (let m = 1; m <= l; m++) {
      const i3 = l - m + 1;
      const val = data[i3 - 1];
      s2 += val * val;
      s1 += val;
      w++;
      v = s2 - (s1 * s1) / w;
      const i4 = i3 - 1;
      if (i4 !== 0)
        for (let j = 2; j <= k; j++)
          if (cost[l][j] >= v + cost[i4][j - 1]) {
            lower[l][j] = i3;
            cost[l][j] = v + cost[i4][j - 1];
          }
    }
    lower[l][1] = 1;
    cost[l][1] = v;
  }
  const inner: number[] = [];
  let kk = n;
  for (let j = k; j >= 2; j--) {
    const id = lower[kk][j] - 2;
    inner.unshift(data[id + 1]);
    kk = lower[kk][j] - 1;
  }
  return inner;
}

export function classOf(value: number, breaks: number[]): number {
  const classes = Math.max(1, breaks.length - 1);
  for (let i = 1; i < breaks.length - 1; i++) if (value < breaks[i]) return i - 1;
  return classes - 1;
}

export const SEQUENTIAL = ["#b6d5f8", "#6aabf1", "#257de0", "#1757ac", "#0e3d7e"];

export const DIVERGING = ["#1757ac", "#84b9f3", "#e4e4e4", "#f39a9a", "#c3292b"];

export const LQ_BREAKS = [0, 0.5, 0.8, 1.25, 2, Infinity];
