import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Company } from "../types";
import type { Place } from "../api/places";
import { CATEGORIES } from "../lib/categories";
import { SearchBox } from "./SearchBox";
import { CategoryBadge } from "./CategoryBadge";
import { useContacts } from "../hooks/useContacts";
import { STATUS_LABELS } from "../lib/contacts";

interface Props {
  zonePanel: ReactNode;
  analysisPanel: ReactNode;
  layersPanel: ReactNode;
  exchangePanel: ReactNode;
  contactsPanel: ReactNode;
  comparePanel: ReactNode;
  timeFiltered: boolean;
  onLocate: () => void;
  onPlace: (p: Place) => void;
  onCompany: (c: Company) => void;
  hideSoleTraders: boolean;
  onHideSoleTraders: (v: boolean) => void;
  hideClosed: boolean;
  onHideClosed: (v: boolean) => void;
  apiFilter: boolean;
  onApiFilter: (v: boolean) => void;
  visible: Company[];
  onSelect: (c: Company) => void;
  status: string[];
}

const ROW_HEIGHT = 56;
const OVERSCAN = 6;

function CompanyList({ items, onSelect }: { items: Company[]; onSelect: (c: Company) => void }) {
  const { book } = useContacts();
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
              <span className="item-sub">
                <span>{CATEGORIES[c.category].label}</span>
                <span className="item-city">{c.city}</span>
                {c.isClosed && <em className="item-closed">Fermée</em>}
                {book[c.id] && <em className="item-tracked">{STATUS_LABELS[book[c.id].status]}</em>}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Sidebar(p: Props) {
  const trackedCount = Object.keys(useContacts().book).length;
  return (
    <aside>
      <div className="top">
        <SearchBox onPlace={p.onPlace} onCompany={p.onCompany} onLocate={p.onLocate} />
        {p.zonePanel}
        <label className="small">
          <input type="checkbox" checked={p.hideSoleTraders} onChange={(e) => p.onHideSoleTraders(e.target.checked)} />
          Masquer les entrepreneurs individuels
        </label>
        <label className="small" title={p.timeFiltered ? "Une année est choisie dans la frise : seuls les établissements actifs à cette date sont affichés" : undefined}>
          <input type="checkbox" checked={p.hideClosed || p.timeFiltered} disabled={p.timeFiltered} onChange={(e) => p.onHideClosed(e.target.checked)} />
          Masquer les entreprises fermées{p.timeFiltered ? " (date choisie)" : ""}
        </label>
        <label className="small" title="L'API ne renvoie alors que les secteurs d'activité cochés dans le panneau Catégories : bien plus rapide dans une zone dense. Cocher une autre catégorie relance le chargement.">
          <input type="checkbox" checked={p.apiFilter} onChange={(e) => p.onApiFilter(e.target.checked)} />
          Ne charger que les catégories cochées
        </label>
      </div>

      <details className="details" open>
        <summary>Analyse spatiale</summary>
        {p.analysisPanel}
      </details>
      <details className="details">
        <summary>Fond de carte et couches</summary>
        {p.layersPanel}
      </details>
      <details className="details">
        <summary>Exporter, importer, partager</summary>
        {p.exchangePanel}
      </details>
      <details className="details">
        <summary>Comparer des zones</summary>
        {p.comparePanel}
      </details>
      <details className="details">
        <summary>Suivi des contacts{trackedCount ? ` (${trackedCount})` : ""}</summary>
        {p.contactsPanel}
      </details>

      <ul className="status" aria-live="polite">
        {p.status.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <CompanyList items={p.visible} onSelect={p.onSelect} />

      <div className="note">
        Sources : API Recherche d'entreprises (SIRENE), API Géo, Géoplateforme IGN (isochrones, IRIS, WMTS), OpenStreetMap. Respecte le RGPD/CNIL pour tout démarchage.
      </div>
    </aside>
  );
}
