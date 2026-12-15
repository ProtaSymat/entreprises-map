import { useCallback, useState } from "react";
import type { LatLng } from "../types";
import type { TravelProfile } from "../api/geo";
import type { Position } from "../lib/geometry";
import { ImportError, parseGeoJSON, type ImportedLayer } from "../lib/importGeo";
import type { ShareState, ZoneMode } from "../lib/urlState";
import { useDebounced } from "./useDebounced";
import { useZone } from "./useZone";

export const MIN_RADIUS_KM = 0.2;

export type Anchor = ShareState["anchor"];

export function useStudyZone(initial: ShareState) {
  const [anchor, setAnchor] = useState<Anchor>(initial.anchor);
  const [mode, setMode] = useState<ZoneMode>(initial.zoneMode);
  const [radiusKm, setRadiusKm] = useState(initial.radiusKm);
  const [iso, setIso] = useState<{ profile: TravelProfile; minutes: number }>(initial.iso);
  const [drawn, setDrawn] = useState<Position[] | null>(initial.drawn);
  const [drawing, setDrawing] = useState(false);
  const [imported, setImported] = useState<ImportedLayer | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const effectiveRadius = useDebounced(radiusKm, 500);
  const effectiveIso = useDebounced(iso, 500);
  const { zone, loading, error } = useZone({
    anchor,
    mode,
    radiusKm: effectiveRadius,
    iso: effectiveIso,
    drawn,
    imported: imported?.area ? { name: imported.name, area: imported.area } : null,
  });

  const leaveFreeShape = (m: ZoneMode): ZoneMode => (m === "draw" || m === "import" ? "radius" : m);

  const goTo = useCallback((pos: LatLng, label: string) => {
    setAnchor({ pos: { ...pos }, label });
    setMode(leaveFreeShape);
  }, []);

  const moveAnchor = useCallback((pos: LatLng) => {
    setAnchor((a) => ({ pos: { ...pos }, label: a?.label ?? `Point ${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}` }));
  }, []);

  const changeMode = (m: ZoneMode) => {
    setMode(m);
    setDrawing(m === "draw" && !drawn);
  };

  const finishDrawing = useCallback((ring: Position[]) => {
    setDrawn(ring);
    setDrawing(false);
  }, []);
  const cancelDrawing = useCallback(() => setDrawing(false), []);

  const shrinkRadius = () => {
    setMode("radius");
    setRadiusKm((r) => Math.max(MIN_RADIUS_KM, Math.round((Math.min(r, 5) / 2) * 10) / 10));
  };

  async function importFile(file: File) {
    setImportError(null);
    try {
      setImported(parseGeoJSON(await file.text(), file.name.replace(/\.(geo)?json$/i, "")));
    } catch (e) {
      setImportError(e instanceof ImportError ? e.message : "Import impossible.");
    }
  }

  const adoptImport = () => {
    setMode("import");
    setDrawing(false);
  };

  const clearImport = () => {
    setImported(null);
    setMode(leaveFreeShape);
  };

  return {
    anchor,
    mode,
    radiusKm,
    iso,
    drawn,
    drawing,
    imported,
    importError,
    effectiveRadius,
    effectiveIso,
    zone,
    loading,
    error,
    canShrink: mode !== "radius" || radiusKm > MIN_RADIUS_KM,
    setRadiusKm,
    setIso,
    goTo,
    moveAnchor,
    changeMode,
    startDrawing: () => setDrawing(true),
    stopDrawing: () => setDrawing(false),
    finishDrawing,
    cancelDrawing,
    shrinkRadius,
    importFile,
    adoptImport,
    clearImport,
  };
}
