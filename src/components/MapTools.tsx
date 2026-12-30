import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";

export type MapTool = "pan" | "distance" | "area" | "inspect";

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

const ICONS = {
  pan: <Icon><path d="M18 11V6a2 2 0 0 0-4 0" /><path d="M14 10V4a2 2 0 0 0-4 0v2" /><path d="M10 10.5V6a2 2 0 0 0-4 0v8" /><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15" /></Icon>,
  distance: <Icon><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0Z" /><path d="m14.5 12.5 2-2" /><path d="m11.5 9.5 2-2" /><path d="m8.5 6.5 2-2" /><path d="m17.5 15.5 2-2" /></Icon>,
  area: <Icon><path d="M12 3 21 9.5 17.5 20h-11L3 9.5Z" /></Icon>,
  inspect: <Icon><circle cx="12" cy="12" r="7" /><path d="M12 2v3" /><path d="M12 19v3" /><path d="M2 12h3" /><path d="M19 12h3" /><circle cx="12" cy="12" r="1.5" /></Icon>,
  layers: <Icon><path d="m12 3 9 5-9 5-9-5Z" /><path d="m3 13 9 5 9-5" /></Icon>,
  eye: <Icon><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></Icon>,
  eyeOff: <Icon><path d="M10.7 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.4 3.3" /><path d="M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /><path d="m2 2 20 20" /></Icon>,
  categories: <Icon><path d="M3 6h18" /><path d="M7 12h10" /><path d="M10 18h4" /></Icon>,
  recenter: <Icon><path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="12" r="3" /></Icon>,
  expand: <Icon><path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M21 8V5a2 2 0 0 0-2-2h-3" /><path d="M3 16v3a2 2 0 0 0 2 2h3" /><path d="M16 21h3a2 2 0 0 0 2-2v-3" /></Icon>,
  shrink: <Icon><path d="M8 3v3a2 2 0 0 1-2 2H3" /><path d="M21 8h-3a2 2 0 0 1-2-2V3" /><path d="M3 16h3a2 2 0 0 1 2 2v3" /><path d="M16 21v-3a2 2 0 0 1 2-2h3" /></Icon>,
};

const TOOLS: { key: MapTool; label: string; shortcut: string }[] = [
  { key: "pan", label: "Se déplacer", shortcut: "V" },
  { key: "distance", label: "Mesurer une distance", shortcut: "D" },
  { key: "area", label: "Mesurer une surface", shortcut: "S" },
  { key: "inspect", label: "Coordonnées et commune d'un point", shortcut: "C" },
];

interface Props {
  tool: MapTool;
  onTool: (t: MapTool) => void;
  categoriesOpen: boolean;
  onCategories: () => void;
  layersOpen: boolean;
  onLayers: () => void;
  hiddenCategories: number;
  companiesHidden: boolean;
  onToggleCompanies: () => void;
  onRecenter: (() => void) | null;
}

export function MapTools({ tool, onTool, categoriesOpen, onCategories, layersOpen, onLayers, hiddenCategories, companiesHidden, onToggleCompanies, onRecenter }: Props) {
  const map = useMap();
  const ref = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const onToolRef = useRef(onTool);
  onToolRef.current = onTool;
  const onToggleRef = useRef(onToggleCompanies);
  onToggleRef.current = onToggleCompanies;

  useEffect(() => {
    if (!ref.current) return;
    L.DomEvent.disableClickPropagation(ref.current);
    L.DomEvent.disableScrollPropagation(ref.current);
  }, []);

  useEffect(() => {
    const onChange = () => {
      setFullscreen(document.fullscreenElement === map.getContainer());
      map.invalidateSize();
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [map]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key.toLowerCase() === "h") return onToggleRef.current();
      const t = TOOLS.find((x) => x.shortcut.toLowerCase() === e.key.toLowerCase());
      if (t) onToolRef.current(t.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    map.getContainer().classList.toggle("tool-active", tool !== "pan");
  }, [tool, map]);

  const toggleFullscreen = () => {
    const el = map.getContainer();
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  return (
    <div className="map-tools" ref={ref} role="toolbar" aria-label="Outils de la carte" aria-orientation="vertical">
      <div className="mt-group">
        {TOOLS.map((t) => (
          <button key={t.key} type="button" className={tool === t.key ? "on" : ""} aria-pressed={tool === t.key} aria-label={t.label} data-tip={`${t.label} (${t.shortcut})`} onClick={() => onTool(t.key)}>
            {ICONS[t.key]}
          </button>
        ))}
      </div>
      <div className="mt-group">
        <button type="button" className={categoriesOpen ? "on" : ""} aria-pressed={categoriesOpen} aria-label="Catégories d'entreprises" data-tip="Catégories d'entreprises" onClick={onCategories}>
          {ICONS.categories}
          {hiddenCategories > 0 && <span className="mt-badge">{hiddenCategories}</span>}
        </button>
        <button type="button" className={companiesHidden ? "on" : ""} aria-pressed={companiesHidden} aria-label={companiesHidden ? "Afficher les entreprises" : "Masquer les entreprises"} data-tip={`${companiesHidden ? "Afficher les entreprises" : "Masquer les entreprises"} (H)`} onClick={onToggleCompanies}>
          {companiesHidden ? ICONS.eyeOff : ICONS.eye}
        </button>
        <button type="button" className={layersOpen ? "on" : ""} aria-pressed={layersOpen} aria-label="Fond de carte et couches" data-tip="Fond de carte et couches" onClick={onLayers}>
          {ICONS.layers}
        </button>
        <button type="button" disabled={!onRecenter} aria-label="Recentrer sur la zone" data-tip="Recentrer sur la zone" onClick={() => onRecenter?.()}>
          {ICONS.recenter}
        </button>
        {document.fullscreenEnabled && (
          <button type="button" aria-label={fullscreen ? "Quitter le plein écran" : "Plein écran"} data-tip={fullscreen ? "Quitter le plein écran" : "Plein écran"} onClick={toggleFullscreen}>
            {fullscreen ? ICONS.shrink : ICONS.expand}
          </button>
        )}
      </div>
    </div>
  );
}
