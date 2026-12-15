import { useEffect, useRef } from "react";
import L from "leaflet";
import type { CategoryKey } from "../types";
import { CATEGORIES } from "../lib/categories";
import { DIVERGING, LQ_BREAKS, METHOD_LABELS, SEQUENTIAL, type ClassMethod } from "../lib/classify";
import { LQ_MIN_COUNT, METRIC_LABELS, type UnitMetric } from "../lib/units";
import type { Choropleth } from "../hooks/useAnalysis";
import { colorFor } from "./ChoroplethLayer";

const dec = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const fmtV = (v: number) => (Number.isFinite(v) ? dec.format(v) : "∞");

function rangeLabel(lo: number, hi: number, last: boolean): string {
  if (lo === hi) return fmtV(lo);
  return last ? `${fmtV(lo)} – ${fmtV(hi)}` : `${fmtV(lo)} – < ${fmtV(hi)}`;
}

const LQ_LABELS = [
  { range: "< 0,5", label: "très sous-représenté" },
  { range: "0,5 – 0,8", label: "sous-représenté" },
  { range: "0,8 – 1,25", label: "proche de la moyenne" },
  { range: "1,25 – 2", label: "sur-représenté" },
  { range: "> 2", label: "très sur-représenté" },
];

type Props =
  | { kind: "choropleth"; data: Choropleth; metric: UnitMetric; method: ClassMethod; lqCategory: CategoryKey; unitLabel: string }
  | { kind: "heat"; maxDensity: number; bandwidthM: number };

export function AnalysisLegend(p: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    L.DomEvent.disableClickPropagation(ref.current);
    L.DomEvent.disableScrollPropagation(ref.current);
  }, []);

  if (p.kind === "heat") {
    return (
      <div className="a-legend" ref={ref}>
        <div className="a-legend-title">Densité d'établissements (noyau)</div>
        <div className="a-ramp" style={{ background: `linear-gradient(90deg, transparent, ${SEQUENTIAL.join(", ")})` }} />
        <div className="a-ramp-labels"><span>0</span><span>{dec.format(p.maxDensity)} /km²</span></div>
        <div className="a-legend-note">Noyau quartique de {p.bandwidthM} m, échelle relative à la vue</div>
      </div>
    );
  }

  const { data, metric, method, lqCategory, unitLabel } = p;
  const classes = data.breaks.length - 1;
  const rows = metric === "lq"
    ? LQ_LABELS.map(({ range, label }, i) => ({ color: DIVERGING[i], range, label, n: [...data.values.values()].filter((v) => v !== null && colorFor(v, LQ_BREAKS, "lq") === DIVERGING[i]).length }))
    : Array.from({ length: classes }, (_, i) => {
        const lo = data.breaks[i];
        const hi = data.breaks[i + 1];
        const color = colorFor(lo, data.breaks, metric) ?? SEQUENTIAL[0];
        return { color, range: rangeLabel(lo, hi, i === classes - 1), label: "", n: [...data.values.values()].filter((v) => v !== null && colorFor(v, data.breaks, metric) === color).length };
      });
  const empty = [...data.values.values()].filter((v) => v === null).length;

  return (
    <div className="a-legend" ref={ref}>
      <div className="a-legend-title">{METRIC_LABELS[metric]}</div>
      <div className="a-legend-sub">{unitLabel}, {data.units.length} unités</div>
      <div className="a-legend-sub">{metric === "lq" ? `${CATEGORIES[lqCategory].label} (${Math.round(data.zoneShare * 100)} % de la zone)` : METHOD_LABELS[method]}</div>
      <ul>
        {rows.map((r) => (
          <li key={r.range}>
            <i style={{ background: r.color }} />
            <span>
              <span className="a-range">{r.range}</span>
              {r.label && <span className="a-label">{r.label}</span>}
            </span>
            <b>{r.n}</b>
          </li>
        ))}
        {metric === "lq" && empty > 0 && (
          <li>
            <i className="a-empty" />
            <span>Moins de {LQ_MIN_COUNT} établissements</span>
            <b>{empty}</b>
          </li>
        )}
      </ul>
      {data.units.some((u) => u.coverage < 0.99) && <div className="a-legend-note">Pointillés : unité coupée par la zone, densité calculée sur sa partie intérieure.</div>}
    </div>
  );
}
