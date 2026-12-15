import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { highlightSegments, normalizeText, type Place } from "../api/places";
import { useSearch } from "../hooks/useSearch";
import { classifyQuery } from "../lib/query";
import type { Company } from "../types";
import { CategoryBadge } from "./CategoryBadge";
import { clearRecent, loadRecent, saveRecent } from "../lib/recent";

function Highlight({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightSegments(text, query).map((s, i) =>
        s.match ? <mark key={i}>{s.text}</mark> : <span key={i}>{s.text}</span>,
      )}
    </>
  );
}

const svgProps = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const SearchIcon = () => (
  <svg {...svgProps} aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);
const CityIcon = () => (
  <svg {...svgProps} aria-hidden="true"><path d="M3 21V9l6-3v15" /><path d="M9 21V4l6 3v14" /><path d="M15 21V11l6 2v8" /><path d="M2 21h20" /></svg>
);
const PinIcon = () => (
  <svg {...svgProps} aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>
);

const LocateIcon = () => (
  <svg {...svgProps} aria-hidden="true"><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="8" /><path d="M12 1v3M12 20v3M1 12h3M20 12h3" /></svg>
);

type Item = { kind: "place"; place: Place; id: string } | { kind: "company"; company: Company; id: string };
const groupOf = (it: Item) => (it.kind === "company" ? "company" : it.place.kind);
const GROUP_LABEL = { company: "Entreprises", commune: "Villes", address: "Adresses" } as const;

interface Props {
  onPlace: (place: Place) => void;
  onCompany: (company: Company) => void;
  onLocate: () => void;
}

export function SearchBox({ onPlace, onCompany, onLocate }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [nudge, setNudge] = useState(false);
  const [pending, setPending] = useState(false);
  const [recent, setRecent] = useState<Place[]>(() => loadRecent());
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const { places: results, companies, unlocated, loading, error, settledFor } = useSearch(query);

  const trimmed = query.trim();
  const showRecent = trimmed.length < 2;
  const items: Item[] = useMemo(
    () =>
      showRecent
        ? recent.map((place) => ({ kind: "place" as const, place, id: place.id }))
        : [
            ...results.map((place) => ({ kind: "place" as const, place, id: place.id })),
            ...companies.map((company) => ({ kind: "company" as const, company, id: `company:${company.id}` })),
          ],
    [showRecent, recent, results, companies],
  );
  const isId = classifyQuery(trimmed).id !== null;

  const q = normalizeText(trimmed);
  const ambiguous = !showRecent && results.some((p) => p.kind === "commune" && p.homonyms > 1 && normalizeText(p.name) === q);

  useEffect(() => {
    setActive(-1);
    setNudge(false);
  }, [query]);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  function choose(it: Item) {
    setQuery(it.kind === "company" ? it.company.name : it.place.label);
    setOpen(false);
    setNudge(false);
    setActive(-1);
    setPending(false);
    inputRef.current?.blur();
    if (it.kind === "company") return onCompany(it.company);
    setRecent(saveRecent(it.place));
    onPlace(it.place);
  }

  function submit() {
    if (active >= 0 && items[active]) return choose(items[active]);
    if (showRecent) return;
    if (loading) { setPending(true); return; }
    if (items.length === 0) return;
    if (ambiguous) { setNudge(true); setActive(0); setOpen(true); return; }
    choose(items[0]);
  }

  useEffect(() => {
    if (pending && !loading) {
      setPending(false);
      submit();
    }
  });

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (items.length ? (i + 1) % items.length : -1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (items.length ? (i <= 0 ? items.length - 1 : i - 1) : -1));
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      submit();
    }
  }

  const noResult = !showRecent && !loading && !error && settledFor === trimmed && items.length === 0;

  let prevGroup: string | null = null;

  return (
    <div className="sb" ref={rootRef}>
      <div className={"sb-field" + (open ? " open" : "")}>
        <SearchIcon />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Ville, adresse, entreprise ou SIRET…"
          autoComplete="off"
          spellCheck={false}
        />
        {loading && <span className="sb-spin" aria-label="Recherche en cours" />}
        <button type="button" className="sb-locate" title="Autour de ma position" aria-label="Autour de ma position" onClick={onLocate}>
          <LocateIcon />
        </button>
        {!loading && query && (
          <button type="button" className="sb-clear" aria-label="Effacer" onClick={() => { setQuery(""); setOpen(true); inputRef.current?.focus(); }}>
            ×
          </button>
        )}
      </div>

      {open && (
        <div className="sb-pop">
          {ambiguous && (
            <div className={"sb-note" + (nudge ? " nudge" : "")} key={String(nudge)}>
              Plusieurs villes s'appellent « {trimmed} ». Choisis la bonne grâce au département.
            </div>
          )}
          {error && <div className="sb-note error">Service de recherche indisponible, réessaie dans un instant.</div>}
          {noResult && (
            <div className="sb-empty">
              {unlocated > 0
                ? "Cette entreprise existe, mais l'API ne donne pas d'adresse géolocalisée : impossible de la placer sur la carte."
                : isId
                  ? `Aucune entreprise trouvée pour le numéro « ${trimmed} ».`
                  : `Aucun résultat pour « ${trimmed} ».`}
            </div>
          )}
          {showRecent && recent.length === 0 && (
            <div className="sb-empty">Cherche une ville, une adresse, un nom d'entreprise ou un numéro SIRET / SIREN.</div>
          )}

          <ul className="sb-list" id={listId} role="listbox">
            {items.map((it, i) => {
              const group = groupOf(it);
              const header = showRecent ? (i === 0 ? "Récents" : null) : group !== prevGroup ? GROUP_LABEL[group] : null;
              prevGroup = group;
              const hl = showRecent ? "" : trimmed;
              return (
                <li key={it.id} role="presentation">
                  {header && (
                    <div className="sb-group">
                      <span>{header}</span>
                      {showRecent && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setRecent(clearRecent())}>Effacer</button>}
                    </div>
                  )}
                  <div
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    className={"sb-item" + (i === active ? " active" : "")}
                    style={{ animationDelay: `${Math.min(i, 8) * 25}ms` }}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(it)}
                  >
                    {it.kind === "company" ? (
                      <span className="sb-co"><CategoryBadge category={it.company.category} size={34} /></span>
                    ) : (
                      <span className={"sb-ico " + it.place.kind}>{it.place.kind === "commune" ? <CityIcon /> : <PinIcon />}</span>
                    )}
                    <span className="sb-txt">
                      <span className="sb-name">
                        <span className="sb-nm"><Highlight text={it.kind === "company" ? it.company.name : it.place.name} query={hl} /></span>
                        {it.kind === "place" && it.place.homonyms > 1 && it.place.deptCode && <em className="sb-badge">{it.place.deptCode}</em>}
                      </span>
                      <span className="sb-ctx">
                        {it.kind === "company" ? (
                          <>
                            <span>{it.company.address || it.company.city}</span>
                            <span>SIRET {it.company.id}</span>
                            {it.company.isHeadOffice && <span>Siège</span>}
                          </>
                        ) : (
                          <>
                            <span>{it.place.context}</span>
                            {it.place.detail && <span>{it.place.detail}</span>}
                          </>
                        )}
                      </span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          {items.length > 0 && (
            <div className="sb-foot">
              <span><kbd>↑</kbd><kbd>↓</kbd> naviguer</span>
              <span><kbd>↵</kbd> choisir</span>
              <span><kbd>échap</kbd> fermer</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
