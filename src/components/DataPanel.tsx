import { useRef, useState } from "react";
import type { Basemap } from "../lib/urlState";
import { DETAILS, DETAIL_KEYS, type DetailKey, type DetailsState } from "../lib/mapDetails";
import { BASEMAPS } from "./BaseLayers";
import { Drawer } from "./Drawer";

interface LayersProps {
  basemap: Basemap;
  onBasemap: (b: Basemap) => void;
  cadastre: boolean;
  onCadastre: (v: boolean) => void;
  details: DetailsState;
  onDetail: (k: DetailKey, v: boolean) => void;
}

export function LayersDrawer(p: LayersProps & { open: boolean; onClose: () => void }) {
  return (
    <Drawer open={p.open} onClose={p.onClose} title="Couches" subtitle={BASEMAPS[p.basemap].label} label="Fond de carte et couches">
      <div className="drawer-body">
        <LayersPanel {...p} />
      </div>
    </Drawer>
  );
}

export function LayersPanel(p: LayersProps) {
  return (
    <div className="data-panel">
      {(Object.keys(BASEMAPS) as Basemap[]).map((b) => (
        <label key={b} className="small">
          <input type="radio" name="basemap" checked={p.basemap === b} onChange={() => p.onBasemap(b)} />
          {BASEMAPS[b].label}
        </label>
      ))}
      <label className="small">
        <input type="checkbox" checked={p.cadastre} onChange={(e) => p.onCadastre(e.target.checked)} />
        Parcelles cadastrales (à partir du zoom 13)
      </label>
      {p.basemap === "plan" && (
        <details className="sub-details">
          <summary>Détails du plan</summary>
          <div className="details-grid">
            {DETAIL_KEYS.map((k) => (
              <label key={k} className="small">
                <input type="checkbox" checked={p.details[k]} onChange={(e) => p.onDetail(k, e.target.checked)} />
                {DETAILS[k].label}
              </label>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

interface ExchangeProps {
  canExport: boolean;
  count: number;
  analysisLabel: string | null;
  onExport: (what: "geojson" | "csv" | "zone" | "analysis") => void;
  onImport: (file: File) => void;
  imported: { name: string; summary: string; hasArea: boolean; crs: string } | null;
  importError: string | null;
  onUseImport: () => void;
  onClearImport: () => void;
  onCopyLink: () => Promise<void>;
}

export function ExchangePanel(p: ExchangeProps) {
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const [dragging, setDragging] = useState(false);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f) p.onImport(f);
  };

  return (
    <div className="data-panel">
      <div className="export-rows">
        <span>Établissements</span>
        <span className="export-btns">
          <button type="button" disabled={!p.canExport} onClick={() => p.onExport("geojson")} title="Points en WGS84, attributs SIRENE et coordonnées Lambert-93">GeoJSON</button>
          <button type="button" disabled={!p.canExport} onClick={() => p.onExport("csv")} title="Séparateur point-virgule, UTF-8, latitude/longitude et Lambert-93">CSV</button>
        </span>
        <span>Zone d'étude</span>
        <span className="export-btns">
          <button type="button" disabled={!p.canExport} onClick={() => p.onExport("zone")}>GeoJSON</button>
        </span>
        <span>{p.analysisLabel ?? "Couche d'analyse"}</span>
        <span className="export-btns">
          <button type="button" disabled={!p.analysisLabel} onClick={() => p.onExport("analysis")} title="Unités d'agrégation ou pôles avec leurs indicateurs">GeoJSON</button>
        </span>
      </div>
      {p.canExport && <div className="a-note">{p.count.toLocaleString("fr-FR")} établissements exportés (filtres actuels).</div>}

      <div
        className={"drop" + (dragging ? " over" : "")}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          pick(e.dataTransfer.files);
        }}
        onClick={() => input.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
      >
        Importer une couche GeoJSON (WGS84 ou Lambert-93) : glisse le fichier ici ou clique.
        <input ref={input} type="file" accept=".geojson,.json,application/geo+json,application/json" hidden onChange={(e) => pick(e.target.files)} />
      </div>
      {p.importError && <div className="a-note zone-error">{p.importError}</div>}
      {p.imported && (
        <div className="imported">
          <b>{p.imported.name}</b>
          <span>{p.imported.summary}, {p.imported.crs === "EPSG:2154" ? "reprojeté depuis Lambert-93" : "WGS84"}</span>
          <span className="row">
            {p.imported.hasArea && <button type="button" onClick={p.onUseImport}>Utiliser comme zone</button>}
            <button type="button" onClick={p.onClearImport}>Retirer</button>
          </span>
        </div>
      )}

      <button
        type="button"
        onClick={() => p.onCopyLink().then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        })}
      >
        {copied ? "Lien copié" : "Copier le lien de cette vue"}
      </button>
    </div>
  );
}
