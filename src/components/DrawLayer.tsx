import { useEffect, useRef, useState } from "react";
import { CircleMarker, Polygon, Polyline, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import type { Position } from "../lib/geometry";

interface Props {
  onDone: (ring: Position[]) => void;
  onCancel: () => void;
}

export function DrawLayer({ onDone, onCancel }: Props) {
  const map = useMap();
  const [pts, setPts] = useState<Position[]>([]);
  const [cursor, setCursor] = useState<Position | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const ptsRef = useRef(pts);
  ptsRef.current = pts;
  const cbRef = useRef({ onDone, onCancel });
  cbRef.current = { onDone, onCancel };

  const finish = () => {
    const ring = ptsRef.current.filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-7);
    if (ring.length >= 3) cbRef.current.onDone(ring);
  };

  useMapEvents({
    click: (e) => setPts((p) => [...p, [e.latlng.lng, e.latlng.lat]]),
    dblclick: () => finish(),
    mousemove: (e) => setCursor([e.latlng.lng, e.latlng.lat]),
  });

  useEffect(() => {
    map.doubleClickZoom.disable();
    map.getContainer().classList.add("is-drawing");
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      if (e.key === "Escape") cbRef.current.onCancel();
      if (e.key === "Backspace") setPts((p) => p.slice(0, -1));
      if (e.key === "Enter") finish();
    };
    window.addEventListener("keydown", onKey);
    if (barRef.current) {
      L.DomEvent.disableClickPropagation(barRef.current);
      L.DomEvent.disableScrollPropagation(barRef.current);
    }
    return () => {
      map.doubleClickZoom.enable();
      map.getContainer().classList.remove("is-drawing");
      window.removeEventListener("keydown", onKey);
    };
  }, [map]);

  const ll = pts.map(([lng, lat]) => [lat, lng] as [number, number]);
  const preview = cursor && pts.length > 0 ? [...ll, [cursor[1], cursor[0]] as [number, number]] : ll;
  return (
    <>
      {pts.length >= 3 && <Polygon positions={ll} pathOptions={{ color: "#7c3aed", weight: 2, fillOpacity: 0.08 }} interactive={false} />}
      <Polyline positions={preview} pathOptions={{ color: "#7c3aed", weight: 2, dashArray: "5 5" }} interactive={false} />
      {ll.map((p, i) => (
        <CircleMarker key={i} center={p} radius={4} pathOptions={{ color: "#fff", weight: 2, fillColor: "#7c3aed", fillOpacity: 1 }} interactive={false} />
      ))}
      <div className="draw-bar" ref={barRef}>
        <span>{pts.length < 3 ? `Clique pour placer les sommets (${pts.length}/3 minimum)` : `${pts.length} sommets, double-clic ou Entrée pour terminer`}</span>
        <button type="button" disabled={pts.length === 0} onClick={() => setPts((p) => p.slice(0, -1))}>Annuler le dernier</button>
        <button type="button" className="primary" disabled={pts.length < 3} onClick={finish}>Terminer</button>
        <button type="button" onClick={onCancel}>Abandonner</button>
      </div>
    </>
  );
}
