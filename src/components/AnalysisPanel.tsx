import type { CategoryKey } from "../types";
import { CATEGORIES, CATEGORY_KEYS } from "../lib/categories";
import { METHOD_LABELS, type ClassMethod } from "../lib/classify";
import { HEX_SIZES } from "../lib/hexbin";
import { describePattern, type NearestNeighbourResult } from "../lib/stats";
import { METRIC_LABELS, type UnitMetric } from "../lib/units";
import type { Pole, PoleAnalysis } from "../lib/dbscan";
import type { AnalysisMode } from "../lib/urlState";
import type { AnalysisSettings } from "../hooks/useAnalysis";
import { fmt, plural } from "../lib/format";

interface Props {
  settings: AnalysisSettings;
  onChange: (s: Partial<AnalysisSettings>) => void;
  bandwidthM: number;
  onBandwidth: (v: number) => void;
  showPoints: boolean;
  onShowPoints: (v: boolean) => void;
  autoHexSize: number | null;
  irisLoading: boolean;
  irisError: string | null;
  stats: { count: number; areaKm2: number; population?: number; nni: NearestNeighbourResult | null } | null;
  poles: PoleAnalysis | null;
  onPole: (p: Pole) => void;
  dataNote?: string | null;
}

const MODES: { key: AnalysisMode; label: string; title: string }[] = [
  { key: "points", label: "Points", title: "Un marqueur par établissement" },
  { key: "heat", label: "Chaleur", title: "Densité par estimation à noyau" },
  { key: "hex", label: "Mailles", title: "Agrégation dans un maillage hexagonal régulier" },
  { key: "iris", label: "IRIS", title: "Agrégation par IRIS (INSEE)" },
  { key: "poles", label: "Pôles", title: "Détection de concentrations d'établissements (DBSCAN)" },
];

const dec = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const dec2 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

export function AnalysisPanel(p: Props) {
  const s = p.settings;
  const aggregated = s.mode === "hex" || s.mode === "iris";
  return (
    <div className="analysis">
      <div className="seg" role="tablist" aria-label="Représentation">
        {MODES.map((m) => (
          <button key={m.key} type="button" role="tab" aria-selected={s.mode === m.key} className={s.mode === m.key ? "on" : ""} title={m.title} onClick={() => p.onChange({ mode: m.key })}>
            {m.label}
          </button>
        ))}
      </div>

      {s.mode === "heat" && (
        <label className="small">
          Rayon du noyau
          <input type="range" min={50} max={1500} step={50} value={p.bandwidthM} onChange={(e) => p.onBandwidth(Number(e.target.value))} />
          <span>{p.bandwidthM} m</span>
        </label>
      )}

      {aggregated && (
        <div className="a-grid">
          <label>
            Indicateur
            <select value={s.metric} onChange={(e) => p.onChange({ metric: e.target.value as UnitMetric })}>
              {(Object.keys(METRIC_LABELS) as UnitMetric[]).map((m) => <option key={m} value={m}>{METRIC_LABELS[m]}</option>)}
            </select>
          </label>
          {s.metric === "lq" ? (
            <label>
              Secteur étudié
              <select value={s.lqCategory} onChange={(e) => p.onChange({ lqCategory: e.target.value as CategoryKey })}>
                {CATEGORY_KEYS.map((k) => <option key={k} value={k}>{CATEGORIES[k].label}</option>)}
              </select>
            </label>
          ) : (
            <label>
              Discrétisation (5 classes)
              <select value={s.method} onChange={(e) => p.onChange({ method: e.target.value as ClassMethod })}>
                {(Object.keys(METHOD_LABELS) as ClassMethod[]).map((m) => <option key={m} value={m}>{METHOD_LABELS[m]}</option>)}
              </select>
            </label>
          )}
          {s.mode === "hex" && (
            <label>
              Maille (largeur)
              <select value={s.hexSize ?? ""} onChange={(e) => p.onChange({ hexSize: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Automatique{p.autoHexSize ? ` (${p.autoHexSize} m)` : ""}</option>
                {HEX_SIZES.map((h) => <option key={h} value={h}>{h >= 1000 ? `${h / 1000} km` : `${h} m`}</option>)}
              </select>
            </label>
          )}
          {s.mode === "iris" && p.irisLoading && <div className="a-note">Chargement des contours IRIS…</div>}
          {s.mode === "iris" && p.irisError && <div className="a-note zone-error">{p.irisError}</div>}
        </div>
      )}

      {s.mode === "poles" && (
        <div className="a-grid">
          <label>
            Distance de voisinage (ε)
            <span className="a-inline">
              <input type="range" min={20} max={400} step={10} value={s.poles.eps} onChange={(e) => p.onChange({ poles: { ...s.poles, eps: Number(e.target.value) } })} />
              <span>{s.poles.eps} m</span>
            </span>
          </label>
          <label>
            Effectif minimal d'un noyau
            <span className="a-inline">
              <input type="range" min={3} max={40} step={1} value={s.poles.minPts} onChange={(e) => p.onChange({ poles: { ...s.poles, minPts: Number(e.target.value) } })} />
              <span>{s.poles.minPts}</span>
            </span>
          </label>
        </div>
      )}

      {s.mode !== "points" && s.mode !== "poles" && (
        <label className="small">
          <input type="checkbox" checked={p.showPoints} onChange={(e) => p.onShowPoints(e.target.checked)} />
          Superposer les établissements
        </label>
      )}

      {p.poles && (
        <div className="poles">
          <div className="a-note">
            {plural(p.poles.poles.length, "pôle", "pôles")}, {plural(p.poles.noise, "établissement isolé", "établissements isolés")}
          </div>
          <ol>
            {p.poles.poles.slice(0, 30).map((pole) => (
              <li key={pole.id}>
                <button type="button" onClick={() => p.onPole(pole)}>
                  <b>P{pole.id}</b>
                  <span className="pole-figs"><span>{fmt(pole.companies.length)} ét.</span><span>{dec2.format(pole.areaKm2)} km²</span></span>
                  <span className="poles-cat">{CATEGORIES[pole.dominant.category].label} {Math.round(pole.dominant.share * 100)} %</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {p.stats && (
        <dl className="stats">
          <dt>Surface</dt>
          <dd>{dec2.format(p.stats.areaKm2)} km²</dd>
          <dt>Densité</dt>
          <dd>{dec.format(p.stats.areaKm2 > 0 ? p.stats.count / p.stats.areaKm2 : 0)} ét./km²</dd>
          {p.stats.population ? (
            <>
              <dt>Pour 1 000 habitants</dt>
              <dd>{dec.format((p.stats.count / p.stats.population) * 1000)} <span className="tl-muted">({fmt(p.stats.population)} hab.)</span></dd>
            </>
          ) : null}
          {p.stats.nni && (
            <>
              <dt title="Indice de Clark et Evans : distance moyenne au plus proche voisin rapportée à celle d'une répartition aléatoire">Plus proche voisin</dt>
              <dd title={`Distance observée ${dec.format(p.stats.nni.observedM)} m, attendue ${dec.format(p.stats.nni.expectedM)} m, z = ${dec2.format(p.stats.nni.z)}`}>
                R = {dec2.format(p.stats.nni.ratio)}
                <span className="stats-sub">{describePattern(p.stats.nni)}</span>
              </dd>
            </>
          )}
        </dl>
      )}
      {p.stats && p.dataNote && <p className="data-note">{p.dataNote}</p>}
    </div>
  );
}
