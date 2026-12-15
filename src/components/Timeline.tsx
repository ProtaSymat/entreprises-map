import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import type { Company } from "../types";
import { buildTimeline, TIMELINE_START, type YearBin } from "../lib/timeline";
import { fmt } from "../lib/format";

interface Props {
  companies: Company[];
  year: number | null;
  onYear: (y: number | null) => void;
}

const CURRENT_YEAR = new Date().getFullYear();
const H = 110;
const PAD = { top: 8, bottom: 18, left: 34, right: 8 };

export function Timeline({ companies, year, onYear }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(year !== null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<YearBin | null>(null);
  const [playing, setPlaying] = useState(false);
  const [table, setTable] = useState(false);
  const t = useMemo(() => buildTimeline(companies, CURRENT_YEAR), [companies]);

  useEffect(() => {
    if (!ref.current) return;
    L.DomEvent.disableClickPropagation(ref.current);
    L.DomEvent.disableScrollPropagation(ref.current);
  }, []);

  useEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, [open, table]);

  const yearRef = useRef(year);
  yearRef.current = year;
  const onYearRef = useRef(onYear);
  onYearRef.current = onYear;

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const next = (yearRef.current ?? TIMELINE_START - 1) + 1;
      if (next >= CURRENT_YEAR) {
        setPlaying(false);
        onYearRef.current(null);
      } else onYearRef.current(next);
    }, 300);
    return () => clearInterval(id);
  }, [playing]);

  const maxUp = Math.max(1, ...t.bins.map((b) => b.created));
  const maxDown = Math.max(1, ...t.bins.map((b) => b.closed));
  const plotH = H - PAD.top - PAD.bottom;
  const zeroY = PAD.top + (plotH * maxUp) / (maxUp + maxDown);
  const scale = plotH / (maxUp + maxDown);
  const step = (width - PAD.left - PAD.right) / t.bins.length;
  const barW = Math.max(1, step - 2);
  const selected = year !== null ? t.bins.find((b) => b.year === year) : null;
  const latest = t.bins[t.bins.length - 1];

  return (
    <div className={"timeline" + (open ? " open" : "")} ref={ref}>
      <div className="tl-head">
        <button type="button" className="tl-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          Dynamique temporelle
        </button>
        <span className="tl-summary">
          {selected
            ? <>Au 31/12/{year} : <b>{fmt(selected.stock)}</b> établissements actifs</>
            : <>Aujourd'hui : <b>{fmt(latest?.stock ?? 0)}</b> actifs</>}
          {t.unknown > 0 && <span className="tl-muted">{fmt(t.unknown)} sans date</span>}
        </span>
        {open && (
          <span className="tl-controls">
            <button type="button" className="tl-play" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause" : "Lecture"}>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                {playing ? <path d="M7 5h3v14H7zM14 5h3v14h-3z" /> : <path d="M8 5.5v13l10.5-6.5z" />}
              </svg>
            </button>
            <input type="range" min={TIMELINE_START} max={CURRENT_YEAR} value={year ?? CURRENT_YEAR} aria-label="Année" onChange={(e) => onYear(Number(e.target.value) === CURRENT_YEAR ? null : Number(e.target.value))} />
            <b className="tl-year">{year ?? "Auj."}</b>
            <button type="button" disabled={year === null} onClick={() => { setPlaying(false); onYear(null); }}>Aujourd'hui</button>
            <button type="button" onClick={() => setTable((v) => !v)}>{table ? "Graphique" : "Tableau"}</button>
          </span>
        )}
      </div>

      {open && !table && (
        <div className="tl-plot" ref={plotRef}>
          <div className="tl-legend">
            <span><i style={{ background: "var(--tl-created)" }} />Créations</span>
            <span><i style={{ background: "var(--tl-closed)" }} />Fermetures</span>
            {t.before > 0 && <span className="tl-muted">{fmt(t.before)} créations avant {TIMELINE_START}</span>}
          </div>
          <svg width={width} height={H} role="img" aria-label={`Créations et fermetures d'établissements par année, de ${TIMELINE_START} à ${CURRENT_YEAR}`} onMouseLeave={() => setHover(null)}>
            <line x1={PAD.left} x2={width - PAD.right} y1={zeroY} y2={zeroY} className="tl-axis" />
            <text x={PAD.left - 4} y={PAD.top + 8} className="tl-tick" textAnchor="end">{fmt(maxUp)}</text>
            <text x={PAD.left - 4} y={H - PAD.bottom} className="tl-tick" textAnchor="end">{fmt(maxDown)}</text>
            {t.bins.map((b, i) => {
              const x = PAD.left + i * step + 1;
              const up = b.created * scale;
              const down = b.closed * scale;
              const dim = year !== null && b.year > year;
              return (
                <g key={b.year} className={dim ? "tl-dim" : undefined}>
                  {up > 0 && <rect x={x} y={zeroY - up - 1} width={barW} height={up} rx={Math.min(2, barW / 2)} className="tl-created" />}
                  {down > 0 && <rect x={x} y={zeroY + 1} width={barW} height={down} rx={Math.min(2, barW / 2)} className="tl-closed" />}
                  {b.year % 10 === 0 && <text x={x + barW / 2} y={H - 4} className="tl-tick" textAnchor="middle">{b.year}</text>}
                  <rect x={x - 1} y={0} width={step} height={H} fill="transparent" onMouseEnter={() => setHover(b)} onClick={() => onYear(b.year === CURRENT_YEAR ? null : b.year)} />
                </g>
              );
            })}
            {year !== null && <line x1={PAD.left + (year - TIMELINE_START + 1) * step} x2={PAD.left + (year - TIMELINE_START + 1) * step} y1={PAD.top} y2={H - PAD.bottom} className="tl-cursor" />}
          </svg>
          {hover && (
            <div className="tl-tip" style={{ left: Math.min(width - 150, Math.max(0, PAD.left + (hover.year - TIMELINE_START) * step - 60)) }}>
              <b>{hover.year}</b>
              <span>Créations : {fmt(hover.created)}</span>
              <span>Fermetures : {fmt(hover.closed)}</span>
              <span>Actifs au 31/12 : {fmt(hover.stock)}</span>
            </div>
          )}
        </div>
      )}

      {open && table && (
        <div className="tl-table" ref={plotRef}>
          <table>
            <thead><tr><th>Année</th><th>Créations</th><th>Fermetures</th><th>Actifs au 31/12</th></tr></thead>
            <tbody>
              {[...t.bins].reverse().map((b) => (
                <tr key={b.year}><td>{b.year}</td><td>{fmt(b.created)}</td><td>{fmt(b.closed)}</td><td>{fmt(b.stock)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
