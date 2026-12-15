import { useEffect, useState } from "react";
import { CATEGORIES } from "../lib/categories";
import { COMPARE_KEY, MAX_KEPT, RECENT_YEARS, densityKm2, parseKept, perThousand, sectorsToShow, type ZoneProfile } from "../lib/compare";
import { fmt } from "../lib/format";

const pct = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)} %`);
const dec1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const area = (v: number) => new Intl.NumberFormat("fr-FR", { maximumSignificantDigits: v < 10 ? 2 : 3 }).format(v);

const readKept = () => {
  try {
    return parseKept(localStorage.getItem(COMPARE_KEY));
  } catch {
    return [];
  }
};

interface Row {
  label: string;
  values: (number | null)[];
  format: (v: number | null) => string;
}

export function ComparePanel({ current }: { current: ZoneProfile | null }) {
  const [kept, setKept] = useState<ZoneProfile[]>(readKept);

  useEffect(() => {
    try {
      localStorage.setItem(COMPARE_KEY, JSON.stringify(kept));
    } catch {
      return;
    }
  }, [kept]);

  const keep = () => current && setKept((k) => [current, ...k.filter((p) => p.label !== current.label)].slice(0, MAX_KEPT));
  const drop = (id: string) => setKept((k) => k.filter((p) => p.id !== id));

  const columns = [...kept, ...(current && !kept.some((p) => p.label === current.label && p.count === current.count) ? [current] : [])];
  const isCurrent = (p: ZoneProfile) => p === current;

  const rows: Row[] = [
    { label: "Établissements", values: columns.map((p) => p.count), format: (v) => fmt(v ?? 0) },
    { label: "Surface (km²)", values: columns.map((p) => p.areaKm2), format: (v) => area(v ?? 0) },
    { label: "Densité (/km²)", values: columns.map(densityKm2), format: (v) => fmt(Math.round(v ?? 0)) },
    ...(columns.some((p) => p.population) ? [{ label: "Pour 1 000 hab.", values: columns.map(perThousand), format: (v: number | null) => (v === null ? "–" : dec1.format(v)) }] : []),
    { label: `Créés depuis ${RECENT_YEARS} ans`, values: columns.map((p) => p.recentShare), format: pct },
    ...sectorsToShow(columns).map((k) => ({ label: CATEGORIES[k].label, values: columns.map((p) => p.shares[k]), format: pct })),
  ];

  return (
    <div className="compare">
      <button type="button" disabled={!current || kept.length >= MAX_KEPT} onClick={keep}>
        Garder cette zone pour comparer
      </button>
      {!columns.length && <p className="a-note">Garde une zone, puis cherche-en une autre : leurs profils s'affichent côte à côte.</p>}
      {columns.length > 0 && (
        <div className="compare-scroll">
          <table className="compare-table">
            <thead>
              <tr>
                <th />
                {columns.map((p) => (
                  <th key={p.id} title={p.label}>
                    <span>{isCurrent(p) ? "Actuelle" : p.label}</span>
                    {!isCurrent(p) && (
                      <button type="button" className="compare-x" aria-label={`Retirer ${p.label}`} onClick={() => drop(p.id)}>×</button>
                    )}
                    {!p.complete && <em>partielle</em>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const max = Math.max(...r.values.map((v) => v ?? -Infinity));
                return (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th>
                    {r.values.map((v, i) => (
                      <td key={columns[i].id} className={columns.length > 1 && v === max && v !== null ? "best" : undefined}>{r.format(v)}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
