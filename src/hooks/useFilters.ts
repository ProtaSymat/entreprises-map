import { useMemo, useState } from "react";
import type { CategoryKey, Company } from "../types";
import { CATEGORIES, CATEGORY_KEYS } from "../lib/categories";
import { aliveAt } from "../lib/timeline";
import type { ShareState } from "../lib/urlState";
import { useDebounced } from "./useDebounced";

export function useFilters(initial: ShareState) {
  const [active, setActive] = useState<Set<CategoryKey>>(() => new Set(CATEGORY_KEYS.filter((k) => !initial.hidden.includes(k))));
  const [hideSoleTraders, setHideSoleTraders] = useState(true);
  const [hideClosed, setHideClosed] = useState(true);
  const [apiFilter, setApiFilter] = useState(initial.apiFilter);
  const [year, setYear] = useState<number | null>(initial.year);

  const settledActive = useDebounced(active, 700);
  const sections = useMemo(
    () => (apiFilter && settledActive.size < CATEGORY_KEYS.length ? CATEGORY_KEYS.filter((k) => settledActive.has(k)).flatMap((k) => CATEGORIES[k].sections).sort() : null),
    [apiFilter, settledActive],
  );

  const toggle = (k: CategoryKey) =>
    setActive((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  return {
    active,
    hideSoleTraders,
    hideClosed,
    apiFilter,
    year,
    sections,
    hidden: CATEGORY_KEYS.filter((k) => !active.has(k)),
    toggle,
    setAll: (on: boolean) => setActive(new Set(on ? CATEGORY_KEYS : [])),
    setHideSoleTraders,
    setHideClosed,
    setApiFilter,
    setYear,
  };
}

export type Filters = ReturnType<typeof useFilters>;

export function useFilteredCompanies(companies: Company[], f: Filters) {
  const { active, hideSoleTraders, hideClosed, year } = f;
  const filtered = useMemo(() => companies.filter((c) => active.has(c.category) && !(hideSoleTraders && c.isSoleTrader)), [companies, active, hideSoleTraders]);
  const visible = useMemo(
    () => (year !== null ? filtered.filter((c) => aliveAt(c, year) === true) : filtered.filter((c) => !(hideClosed && c.isClosed))),
    [filtered, year, hideClosed],
  );
  const { counts, soleHidden } = useMemo(() => {
    const c = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0])) as Record<CategoryKey, number>;
    let sole = 0;
    for (const co of companies) {
      if (hideSoleTraders && co.isSoleTrader) {
        if (active.has(co.category)) sole++;
        continue;
      }
      if (year !== null ? aliveAt(co, year) !== true : hideClosed && co.isClosed) continue;
      c[co.category]++;
    }
    return { counts: c, soleHidden: sole };
  }, [companies, hideSoleTraders, hideClosed, year, active]);

  return {
    filtered,
    visible,
    counts,
    soleHidden,
    timeHidden: filtered.length - visible.length,
    categoryHidden: companies.length - filtered.length - soleHidden,
  };
}
