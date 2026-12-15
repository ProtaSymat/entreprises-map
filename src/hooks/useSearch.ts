import { useEffect, useState } from "react";
import { searchPlaces, type Place } from "../api/places";
import { searchCompanies } from "../api/entreprises";
import { classifyQuery } from "../lib/query";
import type { Company } from "../types";

interface State {
  places: Place[];
  companies: Company[];
  unlocated: number;
  loading: boolean;
  error: boolean;
  settledFor: string;
}

const DEBOUNCE_MS = 250;
const EMPTY: State = { places: [], companies: [], unlocated: 0, loading: false, error: false, settledFor: "" };

export function useSearch(query: string): State {
  const [state, setState] = useState<State>(EMPTY);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setState({ ...EMPTY, settledFor: q });
      return;
    }
    const kind = classifyQuery(q);
    setState((s) => ({ ...s, loading: true, error: false }));
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      const placesP = kind.places ? searchPlaces(q, ctrl.signal) : Promise.resolve([] as Place[]);
      const companiesP = kind.companies
        ? searchCompanies(q, ctrl.signal).then((r) => ({ ...r, failed: false }))
            .catch((e) => {
              if (ctrl.signal.aborted) throw e;
              return { hits: [] as Company[], unlocated: 0, failed: true };
            })
        : Promise.resolve({ hits: [] as Company[], unlocated: 0, failed: false });
      try {
        const [places, c] = await Promise.all([placesP, companiesP]);
        if (ctrl.signal.aborted) return;
        const error = c.failed && places.length === 0;
        setState({ places, companies: c.hits, unlocated: c.unlocated, loading: false, error, settledFor: q });
      } catch {
        if (!ctrl.signal.aborted) setState({ ...EMPTY, error: true, settledFor: q });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  return state;
}
