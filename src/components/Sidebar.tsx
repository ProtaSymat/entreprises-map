import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Company } from "../types";
import type { Place } from "../api/places";
import { CATEGORIES } from "../lib/categories";
import { SearchBox } from "./SearchBox";
import { CategoryBadge } from "./CategoryBadge";
import { useContacts } from "../hooks/useContacts";
import { STATUS_LABELS } from "../lib/contacts";

export type SidebarTab = "companies" | "analysis" | "employment";

interface Props {
  initialTab: SidebarTab;
  zonePanel: ReactNode;
  analysisPanel: ReactNode;
  employmentPanel: ReactNode;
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
  hasZone: boolean;
  onExample: (() => void) | null;
  idle: boolean;
}

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12" />
    <path d="m7 8 5-5 5 5" />
    <path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />
  </svg>
);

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

function StatusLine({ lines }: { lines: string[] }) {
  const [open, setOpen] = useState(false);
  const [first, ...rest] = lines;
  return (
    <div className="status">
      <div className="status-main">
        <span aria-live="polite">{first}</span>
        {rest.length > 0 && (
          <button type="button" className="link" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? "Masquer" : "Détails"}
          </button>
        )}
      </div>
      {open && rest.length > 0 && (
        <ul>
          {rest.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Filters(p: Props) {
  const active = [p.hideSoleTraders, p.hideClosed || p.timeFiltered, p.apiFilter].filter(Boolean).length;
  return (
    <details className="filters">
      <summary>
        Filtres <span className="filters-count">{active ? `${active} actif${active > 1 ? "s" : ""}` : "aucun"}</span>
      </summary>
      <div className="filters-body">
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
    </details>
  );
}

export function Sidebar(p: Props) {
  const tracked = Object.keys(useContacts().book).length;
  const [tab, setTab] = useState<SidebarTab>(p.initialTab);
  const [list, setList] = useState<"all" | "tracked">("all");
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!shareOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setShareOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shareOpen]);

  const tabButton = (key: SidebarTab, label: string, count?: number) => (
    <button type="button" role="tab" id={`tab-${key}`} aria-selected={tab === key} aria-controls={`panel-${key}`} className={tab === key ? "on" : undefined} onClick={() => setTab(key)}>
      {label}
      {count !== undefined && <span className="tab-count">{count.toLocaleString("fr-FR")}</span>}
    </button>
  );

  return (
    <aside>
      <div className="top">
        <SearchBox onPlace={p.onPlace} onCompany={p.onCompany} onLocate={p.onLocate} />
        {p.zonePanel}
      </div>

      <div className="tabs">
        <div role="tablist" aria-label="Volet">
          {tabButton("companies", "Entreprises", p.hasZone ? p.visible.length : undefined)}
          {tabButton("analysis", "Analyse")}
          {tabButton("employment", "Emploi")}
        </div>
        <button type="button" className={"tabs-share" + (shareOpen ? " on" : "")} aria-expanded={shareOpen} aria-label="Exporter, importer, partager" title="Exporter, importer, partager" onClick={() => setShareOpen((o) => !o)}>
          <ShareIcon />
        </button>
      </div>

      {shareOpen && (
        <section className="share" aria-label="Exporter, importer, partager">
          <div className="share-head">
            <b>Exporter, importer, partager</b>
            <button type="button" className="link" onClick={() => setShareOpen(false)}>Fermer</button>
          </div>
          {p.exchangePanel}
        </section>
      )}

      {tab === "companies" && (
        <div className="tab-panel" role="tabpanel" id="panel-companies" aria-labelledby="tab-companies">
          <div className="list-bar">
            <Filters {...p} />
            <div className="seg seg-small">
              <button type="button" className={list === "all" ? "on" : undefined} onClick={() => setList("all")}>Toutes</button>
              <button type="button" className={list === "tracked" ? "on" : undefined} onClick={() => setList("tracked")}>
                Suivies{tracked ? ` (${tracked})` : ""}
              </button>
            </div>
          </div>
          {list === "all" ? (
            <>
              {!(p.onExample && p.idle) && <StatusLine lines={p.status} />}
              {p.onExample && (
                <div className="example">
                  <button type="button" className="primary" onClick={p.onExample}>Voir un exemple : Bédarieux</button>
                  <p>Toutes les entreprises à 1 km autour du centre, comptées par hexagones de 100 m.</p>
                </div>
              )}
              <CompanyList items={p.visible} onSelect={p.onSelect} />
            </>
          ) : (
            <div className="tab-scroll">{p.contactsPanel}</div>
          )}
        </div>
      )}

      {tab === "analysis" && (
        <div className="tab-panel tab-scroll" role="tabpanel" id="panel-analysis" aria-labelledby="tab-analysis">
          <div className="tab-section">{p.analysisPanel}</div>
          <details className="details">
            <summary>Comparer des zones</summary>
            {p.comparePanel}
          </details>
        </div>
      )}

      {tab === "employment" && (
        <div className="tab-panel tab-scroll" role="tabpanel" id="panel-employment" aria-labelledby="tab-employment">
          {p.employmentPanel}
        </div>
      )}

      <details className="note">
        <summary>Sources et RGPD</summary>
        API Recherche d'entreprises (SIRENE), API Géo, Géoplateforme IGN (isochrones, IRIS, WMTS), BODACC, URSSAF, INSEE (recensement), France Travail (enquête BMO), OpenStreetMap. Pour du démarchage, respecte les règles de la CNIL.
      </details>
    </aside>
  );
}
