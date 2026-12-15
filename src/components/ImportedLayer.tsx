import { useEffect } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import type { ImportedLayer as Layer } from "../lib/importGeo";

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

function popupHtml(props: Record<string, unknown> | null | undefined): string {
  const entries = Object.entries(props ?? {}).filter(([, v]) => v !== null && v !== undefined && typeof v !== "object").slice(0, 12);
  if (entries.length === 0) return "<i>Sans attribut</i>";
  return `<table class="attr-table">${entries.map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(String(v))}</td></tr>`).join("")}</table>`;
}

export function ImportedLayer({ layer }: { layer: Layer }) {
  const map = useMap();
  useEffect(() => {
    const style = { color: "#7c3aed", weight: 2, fillColor: "#7c3aed", fillOpacity: 0.08 };
    const gj = L.geoJSON(layer.data as GeoJSON.GeoJsonObject, {
      style: () => style,
      pointToLayer: (_f, ll) => L.circleMarker(ll, { radius: 5, color: "#fff", weight: 1.5, fillColor: "#7c3aed", fillOpacity: 1 }),
      onEachFeature: (f, l) => l.bindPopup(popupHtml(f.properties as Record<string, unknown>), { maxWidth: 320 }),
    }).addTo(map);
    const b = gj.getBounds();
    if (b.isValid()) map.fitBounds(b, { padding: [40, 40], maxZoom: 16 });
    return () => void gj.remove();
  }, [map, layer]);
  return null;
}
