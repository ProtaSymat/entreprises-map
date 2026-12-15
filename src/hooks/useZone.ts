import { useEffect, useMemo, useState } from "react";
import type { LatLng } from "../types";
import { fetchCommuneAt, fetchIrisAt, fetchIsochrone, type TravelProfile } from "../api/geo";
import type { AreaGeometry, Position } from "../lib/geometry";
import { coveringCircle } from "../lib/geometry";
import type { Zone } from "../lib/zone";
import type { ZoneMode } from "../lib/urlState";

export interface ZoneInput {
  anchor: { pos: LatLng; label: string } | null;
  mode: ZoneMode;
  radiusKm: number;
  iso: { profile: TravelProfile; minutes: number };
  drawn: Position[] | null;
  imported: { name: string; area: AreaGeometry } | null;
}

const PROFILE_LABELS: Record<TravelProfile, string> = { car: "en voiture", pedestrian: "à pied" };

function closedRing(ring: Position[]): Position[] {
  const [a, b] = [ring[0], ring[ring.length - 1]];
  return a[0] === b[0] && a[1] === b[1] ? ring : [...ring, a];
}

export function useZone({ anchor, mode, radiusKm, iso, drawn, imported }: ZoneInput) {
  const [remote, setRemote] = useState<{ key: string; zone: Zone } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const remoteKey = anchor && (mode === "isochrone" || mode === "commune" || mode === "iris")
    ? `${mode}:${anchor.pos.lat},${anchor.pos.lng}:${mode === "isochrone" ? `${iso.profile},${iso.minutes}` : ""}`
    : null;

  useEffect(() => {
    if (!remoteKey || !anchor) {
      setLoading(false);
      setError(null);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    const { pos, label } = anchor;
    const task: Promise<Zone> =
      mode === "isochrone"
        ? fetchIsochrone(pos, iso.profile, iso.minutes, ctrl.signal).then((geometry) => ({
            kind: "area", source: "isochrone", center: pos, geometry, label: `${label}, ${iso.minutes} min ${PROFILE_LABELS[iso.profile]}`,
          }))
        : mode === "commune"
          ? fetchCommuneAt(pos, ctrl.signal).then((u) => ({ kind: "area", source: "commune", center: pos, geometry: u.geometry, label: u.name, population: u.population }))
          : fetchIrisAt(pos, ctrl.signal).then((u) => ({ kind: "area", source: "iris", center: pos, geometry: u.geometry, label: `IRIS ${u.name} (${u.commune})` }));
    task
      .then((zone) => setRemote({ key: remoteKey, zone }))
      .catch((e) => {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : "Zone indisponible");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [remoteKey]);

  const zone = useMemo<Zone | null>(() => {
    if (mode === "radius") return anchor ? { kind: "circle", center: anchor.pos, radiusKm, label: anchor.label } : null;
    if (mode === "draw") {
      if (!drawn || drawn.length < 3) return null;
      const geometry: AreaGeometry = { type: "Polygon", coordinates: [closedRing(drawn)] };
      return { kind: "area", source: "drawn", geometry, center: coveringCircle(geometry).center, label: "Zone dessinée" };
    }
    if (mode === "import") {
      if (!imported) return null;
      return { kind: "area", source: "import", geometry: imported.area, center: coveringCircle(imported.area).center, label: imported.name };
    }
    return remote && remote.key === remoteKey ? remote.zone : null;
  }, [mode, anchor, radiusKm, drawn, imported, remote, remoteKey]);

  return { zone, loading, error };
}
