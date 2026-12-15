import { useEffect, useRef } from "react";
import L from "leaflet";
import { fmt, fmtPct } from "../lib/format";

interface Props {
  visible: boolean;
  tiled: boolean;
  cells: number;
  coverage: number;
  loaded: number;
  total: number;
  remaining: number;
  batch: number;
  etaSeconds: number;
  hasMore: boolean;
  apiLimited: boolean;
  loadingAll: boolean;
  canShrink: boolean;
  apiFilter: boolean;
  onMore: () => void;
  onAll: () => void;
  onStop: () => void;
  onShrink: () => void;
  onClose: () => void;
}

export function formatDuration(s: number): string {
  if (s < 60) return `${Math.max(1, Math.round(s))} s`;
  if (s < 3600) return `${Math.round(s / 60)} min`;
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

export function LoadToast(p: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    L.DomEvent.disableClickPropagation(ref.current);
    L.DomEvent.disableScrollPropagation(ref.current);
  }, [p.visible]);

  if (!p.visible) return null;
  const share = p.tiled ? p.coverage : p.total > 0 ? p.loaded / p.total : 0;
  const pct = Math.min(100, Math.floor(share * 100));

  return (
    <div className="toast" ref={ref} role="status">
      <button type="button" className="toast-x" aria-label="Fermer" onClick={p.onClose}>×</button>
      <div className="toast-title">{p.tiled ? "Zone très dense" : "Beaucoup d'entreprises dans cette zone"}</div>
      {p.tiled ? (
        <p>
          L'API s'arrête à 10 000 résultats par recherche : la zone est découpée en <b>{fmt(p.cells)}</b> secteurs, chargés en entier du
          centre vers l'extérieur. <b>{fmtPct(p.coverage)}</b> de la zone est complète ; les secteurs grisés restent à charger.
        </p>
      ) : (
        <p>
          <b>{fmt(p.loaded)}</b> entreprises chargées sur <b>{fmt(p.total)}</b>, par lots de {fmt(p.batch)} pour garder la carte fluide.
          Tant que tout n'est pas chargé, les points sont un échantillon de la zone.
        </p>
      )}
      <div className="toast-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
      {!p.apiFilter && !p.loadingAll && (
        <p className="toast-tip">Plus rapide : décoche les catégories inutiles dans le panneau Catégories et coche « Ne charger que les catégories cochées ».</p>
      )}
      {p.apiLimited && <p className="toast-warn">Une adresse au moins regroupe plus de 10 000 entreprises (domiciliation) : l'API ne permet pas de toutes les obtenir.</p>}
      <div className="toast-actions">
        {p.loadingAll ? (
          <>
            <span className="toast-eta">Encore ≈ {formatDuration(p.etaSeconds)}</span>
            <button type="button" onClick={p.onStop}>Arrêter</button>
          </>
        ) : (
          p.hasMore && (
            <>
              <button type="button" className="primary" onClick={p.onMore}>
                Charger {fmt(Math.min(p.batch, p.remaining))} de plus
              </button>
              <button type="button" onClick={p.onAll}>Tout charger (≈ {formatDuration(p.etaSeconds)})</button>
            </>
          )
        )}
        {p.canShrink && !p.loadingAll && <button type="button" onClick={p.onShrink}>Réduire le rayon</button>}
      </div>
    </div>
  );
}
