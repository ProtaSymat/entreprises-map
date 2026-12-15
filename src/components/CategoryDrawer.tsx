import { useEffect, useRef } from "react";
import L from "leaflet";
import type { CategoryKey } from "../types";
import { CATEGORIES, CATEGORY_KEYS } from "../lib/categories";
import { fmt } from "../lib/format";
import { CategoryBadge } from "./CategoryBadge";

interface Props {
  open: boolean;
  onClose: () => void;
  counts: Record<CategoryKey, number>;
  total: number;
  active: Set<CategoryKey>;
  onToggle: (k: CategoryKey) => void;
  onAll: (on: boolean) => void;
}

export function CategoryDrawer({ open, onClose, counts, total, active, onToggle, onAll }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!ref.current) return;
    L.DomEvent.disableClickPropagation(ref.current);
    L.DomEvent.disableScrollPropagation(ref.current);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className={"drawer" + (open ? " open" : "")} ref={ref} aria-hidden={!open} role="dialog" aria-label="Catégories d'entreprises">
      <div className="drawer-head">
        <div>
          <div className="drawer-title">Catégories</div>
          <div className="drawer-sub">{active.size} sur {CATEGORY_KEYS.length} affichées</div>
        </div>
        <button type="button" className="drawer-x" aria-label="Fermer" tabIndex={open ? 0 : -1} onClick={onClose}>×</button>
      </div>
      <div className="drawer-actions">
        <button type="button" tabIndex={open ? 0 : -1} disabled={active.size === CATEGORY_KEYS.length} onClick={() => onAll(true)}>Tout afficher</button>
        <button type="button" tabIndex={open ? 0 : -1} disabled={active.size === 0} onClick={() => onAll(false)}>Tout masquer</button>
      </div>
      <ul className="drawer-list">
        {CATEGORY_KEYS.map((k) => (
          <li key={k}>
            <button type="button" tabIndex={open ? 0 : -1} className={"cat-row" + (active.has(k) ? "" : " off")} aria-pressed={active.has(k)} onClick={() => onToggle(k)}>
              <CategoryBadge category={k} size={22} />
              <span className="cat-name">{CATEGORIES[k].label}</span>
              <span className="cat-count">{fmt(counts[k] ?? 0)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="drawer-foot">
        <span>Établissements affichés</span>
        <b>{fmt(total)}</b>
      </div>
    </div>
  );
}
