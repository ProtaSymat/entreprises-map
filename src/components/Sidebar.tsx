import { useEffect, useRef, useState } from "react";
import type { Company } from "../types";
import type { Place } from "../api/places";
import { CATEGORIES } from "../lib/categories";
import { DETAILS, DETAIL_KEYS, type DetailKey, type DetailsState } from "../lib/mapDetails";
import { SearchBox } from "./SearchBox";
import { CategoryBadge } from "./CategoryBadge";

interface Props {
  details: DetailsState;
  onDetail: (k: DetailKey, v: boolean) => void;
  radiusKm: number;
  onRadius: (v: number) => void;
  onLocate: () => void;
  onPlace: (p: Place) => void;
  onCompany: (c: Company) => void;
  hideSoleTraders: boolean;
  onHideSoleTraders: (v: boolean) => void;
  visible: Company[];
  onSelect: (c: Company) => void;
  status: string;
}

const ROW_HEIGHT = 56; // doit correspondre à .item { height } dans styles.css
const OVERSCAN = 6;

/** Liste « virtuelle » : seules les lignes visibles sont dans le DOM, donc 10 000 entreprises ne coûtent pas plus que 20. */
function CompanyList({ items, onSelect }: { items: Company[]; onSelect: (c: Company) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [first, setFirst] = useState(0);
  const [height, setHeight] = useState(600);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setHeight(el.clientHeight);
    const ro = new ResizeObserver(() => setHeight(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // La liste change (filtre, nouveau lieu) : on revient en haut plutôt que de rester dans le vide.
  useEffect(() => {
    if (ref.current && ref.current.scrollTop > items.length * ROW_HEIGHT) ref.current.scrollTop = 0;
  }, [items.length]);

  const start = Math.max(0, first - OVERSCAN);
  const end = Math.min(items.length, first + Math.ceil(height / ROW_HEIGHT) + OVERSCAN);
  return (
    <div className="list" ref={ref} onScroll={(e) => setFirst(Math.floor(e.currentTarget.scrollTop / ROW_HEIGHT))}>
      <div style={{ height: items.length * ROW_HEIGHT }}>
        {items.slice(start, end).map((c, i) => (
          <div key={c.id} className="item" style={{ position: "absolute", top: (start + i) * ROW_HEIGHT, left: 0, right: 0 }} onClick={() => onSelect(c)}>
            <CategoryBadge category={c.category} size={26} />
            <div className="item-txt">
              <b>{c.name}</b>
              <span>{CATEGORIES[c.category].label} · {c.city}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Sidebar(p: Props) {
  return (
    <aside>
      <div className="top">
        <SearchBox onPlace={p.onPlace} onCompany={p.onCompany} onLocate={p.onLocate} />
        <label className="small">
          Rayon
          <input type="range" min={0.2} max={5} step={0.1} value={p.radiusKm} onChange={(e) => p.onRadius(parseFloat(e.target.value))} />
          <span>{p.radiusKm} km</span>
        </label>
        <label className="small">
          <input type="checkbox" checked={p.hideSoleTraders} onChange={(e) => p.onHideSoleTraders(e.target.checked)} />
          Masquer les entrepreneurs individuels
        </label>
      </div>

      <details className="details">
        <summary>Détails de la carte</summary>
        <div className="details-grid">
          {DETAIL_KEYS.map((k) => (
            <label key={k} className="small">
              <input type="checkbox" checked={p.details[k]} onChange={(e) => p.onDetail(k, e.target.checked)} />
              {DETAILS[k].label}
            </label>
          ))}
        </div>
      </details>

      <div className="status">{p.status}</div>

      <CompanyList items={p.visible} onSelect={p.onSelect} />

      <div className="note">
        Sources : API Recherche d'entreprises, API Géo (data.gouv.fr), Géoplateforme IGN, OpenStreetMap. Respecte le RGPD/CNIL pour tout démarchage.
      </div>
    </aside>
  );
}
