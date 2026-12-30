import { useEffect, useRef, useState } from "react";
import { CircleMarker, Polygon, Polyline, Tooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import type { LatLng } from "../types";
import { formatArea, formatLength, pathLengthKm, polygonAreaKm2 } from "../lib/measure";

const LINE = { color: "#0f172a", weight: 2.5 };
const PREVIEW = { color: "#0f172a", weight: 2, dashArray: "6 6", opacity: 0.7 };
const VERTEX = { color: "#fff", weight: 2, fillColor: "#0f172a", fillOpacity: 1 };

const samePoint = (a: LatLng, b: LatLng) => Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lng - b.lng) < 1e-7;

interface Props {
  kind: "distance" | "area";
  companiesHidden: boolean;
  onToggleCompanies: () => void;
}

export function MeasureLayer({ kind, companiesHidden, onToggleCompanies }: Props) {
  const map = useMap();
  const [pts, setPts] = useState<LatLng[]>([]);
  const [cursor, setCursor] = useState<LatLng | null>(null);
  const [done, setDone] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef(done);
  doneRef.current = done;

  useEffect(() => {
    setPts([]);
    setDone(false);
  }, [kind]);

  const finish = () => {
    setPts((p) => p.filter((q, i) => i === 0 || !samePoint(q, p[i - 1])));
    setDone(true);
  };

  useMapEvents({
    click: (e) => {
      const p = { lat: e.latlng.lat, lng: e.latlng.lng };
      if (doneRef.current) {
        setDone(false);
        setPts([p]);
      } else setPts((list) => [...list, p]);
    },
    dblclick: () => finish(),
    mousemove: (e) => setCursor({ lat: e.latlng.lat, lng: e.latlng.lng }),
    mouseout: () => setCursor(null),
  });

  useEffect(() => {
    map.doubleClickZoom.disable();
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      if (e.key === "Escape") {
        setPts([]);
        setDone(false);
      }
      if (e.key === "Backspace" && !doneRef.current) setPts((p) => p.slice(0, -1));
      if (e.key === "Enter") finish();
    };
    window.addEventListener("keydown", onKey);
    if (barRef.current) {
      L.DomEvent.disableClickPropagation(barRef.current);
      L.DomEvent.disableScrollPropagation(barRef.current);
    }
    return () => {
      map.doubleClickZoom.enable();
      window.removeEventListener("keydown", onKey);
    };
  }, [map]);

  const live = !done && cursor && pts.length > 0 ? [...pts, cursor] : pts;
  const ll = (list: LatLng[]) => list.map((p) => [p.lat, p.lng] as [number, number]);
  const area = kind === "area" ? polygonAreaKm2(live) : 0;
  const length = pathLengthKm(live, kind === "area");
  const last = live[live.length - 1];

  const result =
    kind === "distance"
      ? pts.length > 1 || (pts.length === 1 && !done && cursor) ? formatLength(length) : null
      : live.length > 2 ? formatArea(area) : null;

  const hint =
    pts.length === 0
      ? kind === "distance" ? "Clique sur la carte pour commencer" : "Clique pour placer les sommets"
      : done ? "Clique pour une nouvelle mesure" : "Double-clic ou Entrée pour terminer";

  return (
    <>
      {kind === "area" && live.length > 2 && <Polygon positions={ll(live)} pathOptions={{ ...LINE, fillColor: "#0f172a", fillOpacity: 0.12, dashArray: done ? undefined : "6 6" }} interactive={false} />}
      {kind === "distance" && pts.length > 1 && <Polyline positions={ll(pts)} pathOptions={LINE} interactive={false} />}
      {kind === "distance" && !done && cursor && pts.length > 0 && <Polyline positions={ll([pts[pts.length - 1], cursor])} pathOptions={PREVIEW} interactive={false} />}
      {pts.map((p, i) => (
        <CircleMarker key={i} center={[p.lat, p.lng]} radius={4} pathOptions={VERTEX} interactive={false} />
      ))}
      {result && last && (
        <CircleMarker key={`label-${done}-${pts.length}`} center={[last.lat, last.lng]} radius={0} pathOptions={{ opacity: 0, fillOpacity: 0 }} interactive={false}>
          <Tooltip permanent direction="right" offset={[10, 0]} className="measure-tip">{result}</Tooltip>
        </CircleMarker>
      )}
      <div className="measure-card" ref={barRef}>
        <div className="measure-head">
          <span className="measure-kind">{kind === "distance" ? "Distance" : "Surface"}</span>
          {pts.length > 0 && (
            <button type="button" className="measure-clear" title="Effacer (Échap)" onClick={() => { setPts([]); setDone(false); }}>
              Effacer
            </button>
          )}
        </div>
        {result && <b className="measure-value">{result}</b>}
        {kind === "area" && live.length > 2 && <span className="measure-sub">Périmètre {formatLength(length)}</span>}
        <span className="measure-hint">{hint}</span>
        <label className="measure-toggle">
          <input type="checkbox" checked={companiesHidden} onChange={onToggleCompanies} />
          Masquer les entreprises
        </label>
      </div>
    </>
  );
}
