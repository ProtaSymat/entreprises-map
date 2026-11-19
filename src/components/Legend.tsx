import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import type { CategoryKey } from "../types";
import { CATEGORIES, CATEGORY_KEYS } from "../lib/categories";
import { fmt } from "../lib/format";
import { CategoryBadge } from "./CategoryBadge";

interface Props {
  /** Nombre d'entreprises par catégorie (indépendant des filtres de catégorie, pour voir ce qu'on réactiverait). */
  counts: Record<CategoryKey, number>;
  /** Entreprises actuellement affichées sur la carte. */
  total: number;
  active: Set<CategoryKey>;
  onToggle: (k: CategoryKey) => void;
}

const smallScreen = () => {
  try {
    return window.matchMedia("(max-width: 760px)").matches;
  } catch {
    return false;
  }
};

/** Légende et filtres : une ligne par catégorie (icône, nom, nombre). Un clic affiche ou masque la catégorie. */
export function Legend({ counts, total, active, onToggle }: Props) {
  const [open, setOpen] = useState(() => !smallScreen());
  const ref = useRef<HTMLDivElement>(null);

  // Les clics et la molette sur la légende ne doivent pas déplacer ni zoomer la carte.
  useEffect(() => {
    if (!ref.current) return;
    L.DomEvent.disableClickPropagation(ref.current);
    L.DomEvent.disableScrollPropagation(ref.current);
  }, []);

  const allActive = active.size === CATEGORY_KEYS.length;

  return (
    <div className="legend" ref={ref} data-open={open}>
      <button type="button" className="legend-head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg className="legend-ico" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" /><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
          <path d="M10 6h4" /><path d="M10 10h4" /><path d="M10 14h4" /><path d="M10 18h4" />
        </svg>
        <span className="legend-title">Catégories d'entreprises</span>
        <span className="legend-pill">
          {CATEGORY_KEYS.length} catégories
          <svg className="legend-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>

      {open && (
        <>
          <ul className="legend-list">
            {CATEGORY_KEYS.map((k) => (
              <li key={k}>
                <button type="button" className={"legend-row" + (active.has(k) ? "" : " off")} aria-pressed={active.has(k)} onClick={() => onToggle(k)}>
                  <CategoryBadge category={k} size={30} />
                  <span className="legend-name">{CATEGORIES[k].label}</span>
                  <span className="legend-count">{fmt(counts[k] ?? 0)}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="legend-total">
            <span>{allActive ? "Total des entreprises" : "Total affiché"}</span>
            <b>{fmt(total)}</b>
          </div>
        </>
      )}
    </div>
  );
}
