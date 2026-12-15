import type { CategoryKey } from "../types";
import { CATEGORIES } from "../lib/categories";

export function CategoryBadge({ category, size = 28 }: { category: CategoryKey; size?: number }) {
  const c = CATEGORIES[category];
  return (
    <span className="cat-badge" style={{ width: size, height: size, background: c.color }} aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        width={Math.round(size * 0.56)}
        height={Math.round(size * 0.56)}
        fill="none"
        stroke="#fff"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        dangerouslySetInnerHTML={{ __html: c.icon }}
      />
    </span>
  );
}
