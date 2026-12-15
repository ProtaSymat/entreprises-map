import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Company } from "../types";
import { fetchCompaniesPage, PER_PAGE, REQUESTS_PER_SECOND, type Page } from "../api/entreprises";
import { pool } from "../lib/paging";
import { isComplete, planLoad, shouldSplit, splitCell, summarizePlan, type Cell, type Circle, type Plan } from "../lib/loadPlan";
import { circlePolygon } from "../lib/geometry";
import { zoneGeometry, zoneKey, zoneQuery, type Zone } from "../lib/zone";

export const PAGES_PER_LOAD = 40;
export const COMPANIES_PER_LOAD = PAGES_PER_LOAD * PER_PAGE;

const WORKERS = 6;
const FLUSH_MS = 700;

export type LoadPhase = "plan" | "load" | null;

export function useCompanies(zone: Zone | null, sections: string[] | null = null) {
  const key = zoneKey(zone) + "|" + (sections?.join(",") ?? "");
  const query = useMemo(() => (zone ? { ...zoneQuery(zone), sections: sections ?? undefined } : null), [key]);
  const searchArea = useMemo(() => (zone ? (zone.kind === "circle" ? circlePolygon(zone.center, query!.radiusKm) : zoneGeometry(zone)) : null), [key]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [phase, setPhase] = useState<LoadPhase>(null);
  const [loadingAll, setLoadingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dropped, setDropped] = useState(0);
  const [progress, setProgress] = useState(0);
  const [probes, setProbes] = useState(0);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [version, setVersion] = useState(0);

  const runRef = useRef(0);
  const busyRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const planRef = useRef<Plan | null>(null);
  const seenRef = useRef(new Set<string>());
  const bufferRef = useRef<Company[]>([]);
  const droppedRef = useRef(0);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (flushTimer.current) clearTimeout(flushTimer.current);
    flushTimer.current = null;
    const added = bufferRef.current;
    bufferRef.current = [];
    if (added.length) setCompanies((prev) => prev.concat(added));
    if (droppedRef.current) {
      const d = droppedRef.current;
      droppedRef.current = 0;
      setDropped((x) => x + d);
    }
    setVersion((v) => v + 1);
  }, []);

  const absorb = useCallback(
    (page: Page, countDropped: boolean) => {
      for (const c of page.companies) {
        if (seenRef.current.has(c.id)) continue;
        seenRef.current.add(c.id);
        bufferRef.current.push(c);
      }
      if (countDropped) droppedRef.current += page.dropped;
      if (!flushTimer.current) flushTimer.current = setTimeout(flush, FLUSH_MS);
    },
    [flush],
  );

  const reset = useCallback(() => {
    abortRef.current?.abort();
    runRef.current += 1;
    busyRef.current = false;
    planRef.current = null;
    seenRef.current = new Set();
    bufferRef.current = [];
    droppedRef.current = 0;
    if (flushTimer.current) clearTimeout(flushTimer.current);
    flushTimer.current = null;
    setCompanies([]);
    setPlan(null);
    setDropped(0);
    setProgress(0);
    setProbes(0);
    setError(null);
    setPhase(null);
    setLoadingAll(false);
  }, []);

  const load = useCallback(
    async (budget: number) => {
      if (!query || !searchArea || busyRef.current) return;
      const run = runRef.current;
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      busyRef.current = true;
      setError(null);
      setLoadingAll(budget === Infinity);
      const current = () => run === runRef.current && !ctrl.signal.aborted;

      try {
        let probed = 0;
        const probe = async (circle: Circle) => {
          const page = await fetchCompaniesPage({ ...circle, contains: query.contains }, 1, { signal: ctrl.signal, includeClosed: true, sections: query.sections });
          if (run !== runRef.current) throw new DOMException("obsolète", "AbortError");
          absorb(page, circle === query);
          setProbes(++probed);
          return page;
        };
        let p = planRef.current;
        if (!p) {
          setPhase("plan");
          p = await planLoad(searchArea, query, probe);
          if (!current()) return;
          planRef.current = p;
          setPlan(p);
        }

        setPhase("load");
        const plan = p;
        let left = budget;
        while (left > 0 && current()) {
          const round = Math.min(left, PAGES_PER_LOAD);
          for (let i = 0, need = round; i < plan.cells.length && need > 0; i++) {
            while (shouldSplit(plan.cells[i], PAGES_PER_LOAD)) {
              await splitCell(plan, i, searchArea, query.center, probe);
              if (!current()) return;
            }
            need -= plan.cells[i].todo.length;
          }
          const tasks: [Cell, number][] = [];
          for (const cell of plan.cells) {
            while (cell.todo.length && tasks.length < round) tasks.push([cell, cell.todo.shift()!]);
            if (tasks.length >= round) break;
          }
          if (!tasks.length) break;
          let fromNetwork = 0;
          setProgress(0);
          setVersion((v) => v + 1);
          let finished = 0;
          await pool(
            tasks,
            WORKERS,
            async ([cell, n]) => {
              try {
                const page = await fetchCompaniesPage({ ...cell.circle, contains: query.contains }, n, { signal: ctrl.signal, includeClosed: true, sections: query.sections });
                if (run !== runRef.current) return;
                cell.done += 1;
                if (!page.cached) fromNetwork++;
                absorb(page, !plan.tiled);
                if (isComplete(cell)) flush();
              } catch (e) {
                cell.todo.unshift(n);
                throw e;
              } finally {
                if (run === runRef.current) setProgress(++finished / tasks.length);
              }
            },
            () => !current(),
          );
          left -= fromNetwork;
        }
      } catch (e) {
        if (run === runRef.current && !ctrl.signal.aborted) {
          ctrl.abort();
          setError(e instanceof Error ? e.message : "Erreur inconnue");
        }
      } finally {
        if (run === runRef.current) {
          flush();
          busyRef.current = false;
          setPhase(null);
          setLoadingAll(false);
        }
      }
    },
    [query, searchArea, absorb, flush],
  );

  useEffect(() => {
    reset();
    if (query) void load(PAGES_PER_LOAD);
    return () => abortRef.current?.abort();
  }, [query, load, reset]);

  const summary = useMemo(() => (plan ? summarizePlan(plan) : null), [plan, version]);
  const root = plan && !plan.tiled ? plan.cells[0] : null;
  const remainingPages = summary?.remainingPages ?? 0;
  const loadedResults = root ? Math.min(root.done * PER_PAGE, root.total) : 0;

  return {
    companies,
    loading: phase !== null,
    phase,
    probes,
    loadingAll,
    error,
    hasMore: remainingPages > 0,
    tiled: plan?.tiled ?? false,
    cellCount: plan?.cells.length ?? 0,
    coverage: summary?.coverage ?? 0,
    pending: summary?.pending ?? [],
    totalResults: root?.total ?? 0,
    loadedResults,
    remaining: root ? Math.max(0, Math.min(remainingPages * PER_PAGE, root.total - loadedResults)) : remainingPages * PER_PAGE,
    etaSeconds: Math.ceil(remainingPages / REQUESTS_PER_SECOND),
    apiLimited: summary?.capped ?? false,
    dropped,
    progress,
    truncated: query?.truncated ?? false,
    loadMore: () => void load(PAGES_PER_LOAD),
    loadAll: () => void load(Infinity),
    stop: () => abortRef.current?.abort(),
  };
}
