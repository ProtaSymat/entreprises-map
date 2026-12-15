export interface QueryKind {
  id: string | null;
  places: boolean;
  companies: boolean;
}

export function classifyQuery(raw: string): QueryKind {
  const q = raw.trim();
  const compact = q.replace(/[\s.]/g, "");
  if (/^\d+$/.test(compact) && (compact.length === 9 || compact.length === 14)) {
    return { id: compact, places: false, companies: true };
  }
  if (/^\d{1,5}$/.test(compact)) return { id: null, places: true, companies: false };
  return { id: null, places: q.length >= 2, companies: q.length >= 3 };
}
