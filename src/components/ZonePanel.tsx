import type { TravelProfile } from "../api/geo";
import type { ZoneMode } from "../lib/urlState";

interface Props {
  mode: ZoneMode;
  onMode: (m: ZoneMode) => void;
  radiusKm: number;
  onRadius: (v: number) => void;
  iso: { profile: TravelProfile; minutes: number };
  onIso: (v: { profile: TravelProfile; minutes: number }) => void;
  hasAnchor: boolean;
  zoneLabel: string | null;
  areaKm2: number;
  loading: boolean;
  error: string | null;
  truncated: boolean;
  drawing: boolean;
  hasDrawn: boolean;
  onDraw: () => void;
  importedName: string | null;
}

const MODES: { key: ZoneMode; label: string; title: string }[] = [
  { key: "radius", label: "Rayon", title: "Cercle autour du point choisi" },
  { key: "isochrone", label: "Trajet", title: "Isochrone : surface atteignable en un temps donné (IGN)" },
  { key: "commune", label: "Commune", title: "Commune (ou arrondissement) qui contient le point" },
  { key: "iris", label: "IRIS", title: "Îlot statistique INSEE (≈ 2 000 habitants) qui contient le point" },
  { key: "draw", label: "Dessin", title: "Polygone dessiné sur la carte" },
];

const MAX_MINUTES: Record<TravelProfile, number> = { car: 20, pedestrian: 30 };
const dec = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

export function ZonePanel(p: Props) {
  const modes = p.importedName ? [...MODES, { key: "import" as const, label: "Fichier", title: "Surface du fichier importé" }] : MODES;
  const needsAnchor = p.mode === "radius" || p.mode === "isochrone" || p.mode === "commune" || p.mode === "iris";
  return (
    <div className="zone-panel">
      <div className="seg" role="tablist" aria-label="Zone d'étude">
        {modes.map((m) => (
          <button key={m.key} type="button" role="tab" aria-selected={p.mode === m.key} className={p.mode === m.key ? "on" : ""} title={m.title} onClick={() => p.onMode(m.key)}>
            {m.label}
          </button>
        ))}
      </div>

      {p.mode === "radius" && (
        <label className="small">
          Rayon
          <input type="range" min={0.2} max={5} step={0.1} value={Math.min(5, p.radiusKm)} onChange={(e) => p.onRadius(parseFloat(e.target.value))} />
          <span>{p.radiusKm} km</span>
        </label>
      )}

      {p.mode === "isochrone" && (
        <div className="zone-row">
          <select value={p.iso.profile} onChange={(e) => {
            const profile = e.target.value as TravelProfile;
            p.onIso({ profile, minutes: Math.min(p.iso.minutes, MAX_MINUTES[profile]) });
          }}>
            <option value="car">En voiture</option>
            <option value="pedestrian">À pied</option>
          </select>
          <input type="range" min={2} max={MAX_MINUTES[p.iso.profile]} step={1} value={p.iso.minutes} onChange={(e) => p.onIso({ ...p.iso, minutes: Number(e.target.value) })} />
          <span>{p.iso.minutes} min</span>
        </div>
      )}

      {p.mode === "draw" && !p.drawing && (
        <button type="button" onClick={p.onDraw}>{p.hasDrawn ? "Redessiner la zone" : "Dessiner une zone"}</button>
      )}

      <div className="zone-info">
        {needsAnchor && !p.hasAnchor && <span>Cherche un lieu, ou fais un clic droit sur la carte pour placer le point de départ.</span>}
        {p.loading && <span>Calcul de la zone…</span>}
        {p.error && <span className="zone-error">{p.error}</span>}
        {!p.loading && !p.error && p.zoneLabel && (
          <span className="zone-summary"><b>{p.zoneLabel}</b><span>{dec.format(p.areaKm2)} km²</span></span>
        )}
        {p.truncated && <span className="zone-error">Zone plus large que 50 km de rayon : l'API ne couvre pas ses parties les plus éloignées.</span>}
      </div>
    </div>
  );
}
