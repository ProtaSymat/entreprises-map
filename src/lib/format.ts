const nf = new Intl.NumberFormat("fr-FR");

export const fmt = (n: number) => nf.format(n);

export function fmtPct(share: number): string {
  const pct = Math.max(0, Math.min(100, share * 100));
  const shown = pct < 10 ? Math.floor(pct * 10) / 10 : Math.floor(pct);
  return `${shown.toLocaleString("fr-FR")} %`;
}

export const plural = (n: number, one: string, many: string) => `${fmt(n)} ${n >= 2 ? many : one}`;
