import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import L from "leaflet";
import type { Company, LatLng } from "../types";
import { buildTimeline, TIMELINE_START, type YearBin } from "../lib/timeline";
import { nearestDate, timeOf, valueDomain } from "../lib/timeScale";
import { pct, signedPct, signedPoints } from "../lib/labourFormat";
import { fmt } from "../lib/format";
import { useLabour, type LabourData } from "../hooks/useLabour";
import { latest, quarterLabel, yearAgo, yearOnYear, type Point } from "../api/labour";

type View = "companies" | "salaried" | "hires" | "unemployment";

const VIEWS: { key: View; label: string }[] = [
  { key: "companies", label: "Établissements" },
  { key: "salaried", label: "Salariés" },
  { key: "hires", label: "Embauches" },
  { key: "unemployment", label: "Chômage" },
];

interface Props {
  companies: Company[];
  center: LatLng | null;
  year: number | null;
  onYear: (y: number | null) => void;
}

interface Line {
  label: string;
  color: string;
  dashed?: boolean;
  points: Point[];
}

interface LineView {
  lines: Line[];
  format: (v: number) => string;
  tick: (v: number) => string;
  summary: ReactNode;
  note: string;
}

const TODAY = new Date();
const CURRENT_YEAR = TODAY.getFullYear();
const END = CURRENT_YEAR + 1;
const H = 118;
const PAD = { top: 10, bottom: 18, left: 44, right: 10 };
const compact = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });
const today = TODAY.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

const since = (points: Point[]) => points.filter((p) => timeOf(p.date) > TIMELINE_START);

function lineView(view: View, d: LabourData): LineView | string {
  if (view === "salaried") {
    const points = d.zoneSalaried.data;
    if (!points?.length || !d.zone) return d.zoneSalaried.error ? "URSSAF indisponible pour le moment." : "Pas de série trimestrielle pour cette zone d'emploi.";
    const last = latest(points)!;
    const change = signedPct(yearOnYear(points));
    return {
      lines: [{ label: `Zone d'emploi de ${d.zone.name}`, color: "#2563eb", points: since(points) }],
      format: fmt,
      tick: (v) => compact.format(v),
      summary: (
        <>
          {quarterLabel(last.date)} : <b>{fmt(last.value)}</b> salariés{change && <span className="tl-muted">{change} sur un an</span>}
        </>
      ),
      note: `URSSAF, salariés du privé de la zone d'emploi de ${d.zone.name} en fin de trimestre, intérim compris, corrigés des variations saisonnières.`,
    };
  }
  if (view === "hires") {
    const h = d.hires.data;
    if (!h?.total.length) return d.hires.error ? "URSSAF indisponible pour le moment." : "Pas de déclarations d'embauche pour ce département.";
    const long = h.byContract.CDI.map((p) => ({ date: p.date, value: p.value + (h.byContract["CDD de plus d'un mois"].find((q) => q.date === p.date)?.value ?? 0) }));
    const last = latest(h.total)!;
    const change = signedPct(yearOnYear(h.total));
    return {
      lines: [
        { label: "Toutes", color: "#2563eb", points: since(h.total) },
        { label: "Plus d'un mois", color: "#0d9488", points: since(long) },
        { label: "CDI", color: "#7c3aed", points: since(h.byContract.CDI) },
      ],
      format: fmt,
      tick: (v) => compact.format(v),
      summary: (
        <>
          {quarterLabel(last.date)} : <b>{fmt(last.value)}</b> embauches{change && <span className="tl-muted">{change} sur un an</span>}
        </>
      ),
      note: `URSSAF, déclarations préalables à l'embauche par trimestre dans le département ${h.department}, secteur privé hors intérim, corrigées des variations saisonnières.`,
    };
  }
  const r = d.rates.data;
  if (!r?.department.points.length) return d.rates.error ? "INSEE indisponible pour le moment." : "Pas de taux de chômage localisé pour ce département.";
  const last = latest(r.department.points)!;
  const france = latest(r.france.points);
  const change = signedPoints(last, yearAgo(r.department.points, last.date));
  return {
    lines: [
      { label: r.department.name, color: "#2563eb", points: since(r.department.points) },
      { label: r.france.name, color: "#9ca3af", dashed: true, points: since(r.france.points) },
    ],
    format: (v) => pct(v, 1),
    tick: (v) => pct(v, 0),
    summary: (
      <>
        {quarterLabel(last.date)} : <b>{pct(last.value, 1)}</b> dans le département{france && <span className="tl-muted">France métropolitaine {pct(france.value, 1)}</span>}
        {change && <span className="tl-muted">{change} sur un an</span>}
      </>
    ),
    note: "INSEE, taux de chômage localisés au sens du BIT, par trimestre, corrigés des variations saisonnières.",
  };
}

export function Timeline({ companies, center, year, onYear }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(year !== null);
  const [view, setView] = useState<View>("companies");
  const [width, setWidth] = useState(600);
  const [hoverYear, setHoverYear] = useState<YearBin | null>(null);
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [table, setTable] = useState(false);
  const t = useMemo(() => buildTimeline(companies, CURRENT_YEAR), [companies]);
  const labour = useLabour(open && view !== "companies" ? center : null);
  const lines = view !== "companies" && labour.data ? lineView(view, labour.data) : null;
  const hasLines = lines !== null;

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
  }, [open, table, view, hasLines]);

  const yearRef = useRef(year);
  yearRef.current = year;
  const onYearRef = useRef(onYear);
  onYearRef.current = onYear;

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const next = Math.max(TIMELINE_START - 1, yearRef.current ?? TIMELINE_START - 1) + 1;
      if (next >= CURRENT_YEAR) {
        setPlaying(false);
        onYearRef.current(null);
      } else onYearRef.current(next);
    }, 400);
    return () => clearInterval(id);
  }, [playing]);

  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const x = (time: number) => PAD.left + ((time - TIMELINE_START) / (END - TIMELINE_START)) * plotW;
  const yearTicks: number[] = [];
  for (let y = TIMELINE_START; y <= CURRENT_YEAR; y += 5) yearTicks.push(y);
  const cursor = year !== null && year >= TIMELINE_START ? x(year + 1) : null;
  const selected = year !== null ? t.bins.find((b) => b.year === year) : null;
  const latestBin = t.bins[t.bins.length - 1];

  const axis = (
    <>
      {yearTicks.map((y) => (
        <text key={y} x={x(y)} y={H - 4} className="tl-tick" textAnchor="middle">{y}</text>
      ))}
      {cursor !== null && <line x1={cursor} x2={cursor} y1={PAD.top} y2={H - PAD.bottom} className="tl-cursor" />}
    </>
  );

  let plot: ReactNode = null;
  let tableBody: ReactNode = null;
  let summary: ReactNode = null;
  let legend: ReactNode = null;
  let note: string | null = null;

  if (view === "companies") {
    const maxUp = Math.max(1, ...t.bins.map((b) => b.created));
    const maxDown = Math.max(1, ...t.bins.map((b) => b.closed));
    const zeroY = PAD.top + (plotH * maxUp) / (maxUp + maxDown);
    const scale = plotH / (maxUp + maxDown);
    summary = (
      <>
        {selected ? <>Au 31/12/{year} : <b>{fmt(selected.stock)}</b> établissements actifs</> : <>Aujourd'hui : <b>{fmt(latestBin?.stock ?? 0)}</b> actifs</>}
        {t.unknown > 0 && <span className="tl-muted">{fmt(t.unknown)} sans date</span>}
      </>
    );
    legend = (
      <>
        <span><i style={{ background: "var(--tl-created)" }} />Créations</span>
        <span><i style={{ background: "var(--tl-closed)" }} />Fermetures</span>
        <span className="tl-muted">{CURRENT_YEAR} jusqu'au {today}</span>
        {t.before > 0 && <span className="tl-muted">{fmt(t.before)} créations avant {TIMELINE_START}</span>}
      </>
    );
    note = "Reconstitué à partir du répertoire SIRENE actuel, qui garde mal la trace des établissements fermés depuis longtemps : les premières années sous-estiment les fermetures.";
    plot = (
      <svg width={width} height={H} role="img" aria-label={`Créations et fermetures d'établissements par année, de ${TIMELINE_START} à ${CURRENT_YEAR}`} onMouseLeave={() => setHoverYear(null)}>
        <line x1={PAD.left} x2={width - PAD.right} y1={zeroY} y2={zeroY} className="tl-axis" />
        <text x={PAD.left - 6} y={PAD.top + 8} className="tl-tick" textAnchor="end">{fmt(maxUp)}</text>
        <text x={PAD.left - 6} y={zeroY + 3} className="tl-tick" textAnchor="end">0</text>
        <text x={PAD.left - 6} y={H - PAD.bottom} className="tl-tick" textAnchor="end">{fmt(maxDown)}</text>
        {t.bins.map((b) => {
          const x0 = x(b.year) + 1;
          const w = Math.max(1, x(b.year + 1) - x(b.year) - 2);
          const up = b.created * scale;
          const down = b.closed * scale;
          const cls = [year !== null && b.year > year ? "tl-dim" : "", b.year === CURRENT_YEAR ? "tl-partial" : ""].filter(Boolean).join(" ");
          return (
            <g key={b.year} className={cls || undefined}>
              {up > 0 && <rect x={x0} y={zeroY - up - 1} width={w} height={up} rx={Math.min(2, w / 2)} className="tl-created" />}
              {down > 0 && <rect x={x0} y={zeroY + 1} width={w} height={down} rx={Math.min(2, w / 2)} className="tl-closed" />}
              <rect x={x0 - 1} y={0} width={w + 2} height={H} fill="transparent" onMouseEnter={() => setHoverYear(b)} onClick={() => onYear(b.year === CURRENT_YEAR ? null : b.year)} />
            </g>
          );
        })}
        {axis}
      </svg>
    );
    if (hoverYear) {
      plot = (
        <>
          {plot}
          <div className="tl-tip" style={{ left: Math.min(width - 160, Math.max(0, x(hoverYear.year) - 60)) }}>
            <b>{hoverYear.year === CURRENT_YEAR ? `${hoverYear.year}, jusqu'au ${today}` : hoverYear.year}</b>
            <span>Créations : {fmt(hoverYear.created)}</span>
            <span>Fermetures : {fmt(hoverYear.closed)}</span>
            <span>{hoverYear.year === CURRENT_YEAR ? "Actifs aujourd'hui" : "Actifs au 31/12"} : {fmt(hoverYear.stock)}</span>
          </div>
        </>
      );
    }
    tableBody = (
      <table>
        <thead><tr><th>Année</th><th>Créations</th><th>Fermetures</th><th>Actifs au 31/12</th></tr></thead>
        <tbody>
          {[...t.bins].reverse().map((b) => (
            <tr key={b.year}><td>{b.year === CURRENT_YEAR ? `${b.year} (en cours)` : b.year}</td><td>{fmt(b.created)}</td><td>{fmt(b.closed)}</td><td>{fmt(b.stock)}</td></tr>
          ))}
        </tbody>
      </table>
    );
  } else if (!center) {
    summary = <span className="tl-muted">Choisis une zone</span>;
  } else if (labour.error) {
    summary = <span className="tl-muted">{labour.error}</span>;
  } else if (!lines) {
    summary = <span className="tl-muted">Chargement…</span>;
  } else if (typeof lines === "string") {
    summary = <span className="tl-muted">{lines}</span>;
  } else {
    const all = lines.lines.flatMap((l) => l.points.map((p) => p.value));
    const dom = valueDomain(all);
    const y = (v: number) => PAD.top + (1 - (v - dom.min) / (dom.max - dom.min)) * plotH;
    const dates = lines.lines[0].points.map((p) => p.date);
    const at = (l: Line, d: string) => l.points.find((p) => p.date === d)?.value;
    summary = lines.summary;
    note = lines.note;
    legend = lines.lines.map((l) => (
      <span key={l.label}>
        <i className={"tl-swatch" + (l.dashed ? " dashed" : "")} style={{ borderColor: l.color }} />
        {l.label}
      </span>
    ));
    const onMove = (e: MouseEvent<SVGSVGElement>) => {
      const box = e.currentTarget.getBoundingClientRect();
      const time = TIMELINE_START + ((e.clientX - box.left - PAD.left) / plotW) * (END - TIMELINE_START);
      setHoverDate(nearestDate(dates, time));
    };
    plot = (
      <>
        <svg width={width} height={H} role="img" aria-label={lines.note} onMouseMove={onMove} onMouseLeave={() => setHoverDate(null)}>
          {dom.ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} className="tl-grid" />
              <text x={PAD.left - 6} y={y(v) + 3} className="tl-tick" textAnchor="end">{lines.tick(v)}</text>
            </g>
          ))}
          {lines.lines.map((l) => (
            <polyline key={l.label} points={l.points.map((p) => `${x(timeOf(p.date)).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ")} fill="none" stroke={l.color} strokeWidth={1.8} strokeDasharray={l.dashed ? "4 3" : undefined} strokeLinejoin="round" />
          ))}
          {hoverDate && (
            <g>
              <line x1={x(timeOf(hoverDate))} x2={x(timeOf(hoverDate))} y1={PAD.top} y2={H - PAD.bottom} className="tl-axis" />
              {lines.lines.map((l) => {
                const v = at(l, hoverDate);
                return v === undefined ? null : <circle key={l.label} cx={x(timeOf(hoverDate))} cy={y(v)} r={3} fill={l.color} />;
              })}
            </g>
          )}
          {axis}
        </svg>
        {hoverDate && (
          <div className="tl-tip" style={{ left: Math.min(width - 190, Math.max(0, x(timeOf(hoverDate)) - 80)) }}>
            <b>{quarterLabel(hoverDate)}</b>
            {lines.lines.map((l) => {
              const v = at(l, hoverDate);
              return v === undefined ? null : <span key={l.label}>{l.label} : {lines.format(v)}</span>;
            })}
          </div>
        )}
      </>
    );
    tableBody = (
      <table>
        <thead><tr><th>Trimestre</th>{lines.lines.map((l) => <th key={l.label}>{l.label}</th>)}</tr></thead>
        <tbody>
          {[...dates].reverse().map((d) => (
            <tr key={d}>
              <td>{quarterLabel(d)}</td>
              {lines.lines.map((l) => {
                const v = at(l, d);
                return <td key={l.label}>{v === undefined ? "–" : lines.format(v)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <div className={"timeline" + (open ? " open" : "")} ref={ref}>
      <div className="tl-head">
        <button type="button" className="tl-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          Dynamique temporelle
        </button>
        {open && (
          <div className="seg tl-tabs" role="tablist" aria-label="Série affichée">
            {VIEWS.map((v) => (
              <button key={v.key} type="button" role="tab" aria-selected={view === v.key} className={view === v.key ? "on" : undefined} onClick={() => { setView(v.key); setHoverDate(null); setHoverYear(null); }}>
                {v.label}
              </button>
            ))}
          </div>
        )}
        <span className="tl-summary">{summary}</span>
        {open && (
          <span className="tl-controls">
            {view === "companies" && (
              <>
                <button type="button" className="tl-play" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause" : "Lecture"}>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                    {playing ? <path d="M7 5h3v14H7zM14 5h3v14h-3z" /> : <path d="M8 5.5v13l10.5-6.5z" />}
                  </svg>
                </button>
                <input type="range" min={TIMELINE_START} max={CURRENT_YEAR} value={year ?? CURRENT_YEAR} aria-label="Année" onChange={(e) => onYear(Number(e.target.value) === CURRENT_YEAR ? null : Number(e.target.value))} />
                <b className="tl-year">{year ?? "Auj."}</b>
                <button type="button" disabled={year === null} onClick={() => { setPlaying(false); onYear(null); }}>Aujourd'hui</button>
              </>
            )}
            <button type="button" disabled={!tableBody} onClick={() => setTable((v) => !v)}>{table ? "Graphique" : "Tableau"}</button>
          </span>
        )}
      </div>

      {open && plot && !table && (
        <div className="tl-plot" ref={plotRef}>
          <div className="tl-legend">{legend}</div>
          {plot}
        </div>
      )}
      {open && tableBody && table && (
        <div className="tl-table" ref={plotRef}>
          {tableBody}
        </div>
      )}
      {open && note && (plot || table) && <p className="tl-note">{note}</p>}
    </div>
  );
}
