import type { CategoryKey } from "../types";
import { CATEGORIES, CATEGORY_KEYS } from "../lib/categories";
import { fmt } from "../lib/format";
import { CategoryBadge } from "./CategoryBadge";
import { Drawer } from "./Drawer";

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
  return (
    <Drawer open={open} onClose={onClose} title="Catégories" subtitle={`${active.size} sur ${CATEGORY_KEYS.length} affichées`} label="Catégories d'entreprises">
      <div className="drawer-actions">
        <button type="button" disabled={active.size === CATEGORY_KEYS.length} onClick={() => onAll(true)}>Tout afficher</button>
        <button type="button" disabled={active.size === 0} onClick={() => onAll(false)}>Tout masquer</button>
      </div>
      <ul className="drawer-list">
        {CATEGORY_KEYS.map((k) => (
          <li key={k}>
            <button type="button" className={"cat-row" + (active.has(k) ? "" : " off")} aria-pressed={active.has(k)} onClick={() => onToggle(k)}>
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
    </Drawer>
  );
}
