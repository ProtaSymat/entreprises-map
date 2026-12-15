import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { CATEGORIES } from "../lib/categories";
import { classOf, DIVERGING, SEQUENTIAL } from "../lib/classify";
import { toLeafletRings } from "../lib/geometry";
import { fmt } from "../lib/format";
import { LQ_MIN_COUNT, type SpatialUnit, type UnitMetric } from "../lib/units";
import type { Choropleth } from "../hooks/useAnalysis";
import type { CategoryKey } from "../types";

interface Props {
  data: Choropleth;
  metric: UnitMetric;
  lqCategory: CategoryKey;
  onPick?: (u: SpatialUnit) => void;
}

const dec = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const dec2 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

export function colorFor(value: number | null, breaks: number[], metric: UnitMetric): string | null {
  if (value === null || breaks.length < 2) return null;
  const palette = metric === "lq" ? DIVERGING : SEQUENTIAL;
  const classes = breaks.length - 1;
  const i = classOf(value, breaks);
  return metric === "lq" ? palette[i] : palette[Math.round((i * (palette.length - 1)) / Math.max(1, classes - 1))];
}

function tooltip(u: SpatialUnit, value: number | null, metric: UnitMetric, lqCategory: CategoryKey): string {
  const lines = [`<b>${u.label}</b>`, `${fmt(u.companies.length)} établissement(s)`];
  const area = u.areaKm2 * u.coverage;
  lines.push(`${dec.format(area < 1 ? area * 100 : area)} ${area < 1 ? "ha" : "km²"} dans la zone${u.coverage < 0.99 ? ` (${Math.round(u.coverage * 100)} % de l'unité)` : ""}`);
  if (metric === "density") lines.push(`Densité : <b>${dec.format(value ?? 0)}</b> /km²`);
  if (metric === "lq") {
    const n = u.companies.filter((c) => c.category === lqCategory).length;
    lines.push(`${CATEGORIES[lqCategory].label} : ${fmt(n)}`);
    lines.push(value === null ? `Effectif < ${LQ_MIN_COUNT} : quotient non significatif` : `Quotient de localisation : <b>${dec2.format(value)}</b>`);
  }
  return lines.join("<br>");
}

export function ChoroplethLayer({ data, metric, lqCategory, onPick }: Props) {
  const map = useMap();
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    const renderer = L.canvas({ padding: 0.3 });
    const group = L.featureGroup().addTo(map);
    for (const u of data.units) {
      const value = data.values.get(u.id) ?? null;
      const color = colorFor(value, data.breaks, metric);
      const partial = u.coverage < 0.99;
      const poly = L.polygon(toLeafletRings(u.geometry), {
        renderer,
        stroke: true,
        color: color ? "#ffffff" : "#64748b",
        weight: color ? 0.8 : 1,
        dashArray: color && !partial ? undefined : "3 3",
        fill: !!color,
        fillColor: color ?? undefined,
        fillOpacity: 0.72,
      });
      poly.bindTooltip(tooltip(u, value, metric, lqCategory), { sticky: true, className: "pin-tip", direction: "top" });
      poly.on("click", () => onPickRef.current?.(u));
      group.addLayer(poly);
    }
    return () => {
      group.remove();
      map.removeLayer(renderer);
    };
  }, [map, data, metric, lqCategory]);

  return null;
}
