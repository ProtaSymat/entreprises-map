import { useEffect, useMemo, useRef, useState } from "react";
import { CircleMarker, Popup, useMapEvents } from "react-leaflet";
import L from "leaflet";
import type { LatLng } from "../types";
import { fetchCommuneInfo, type CommuneInfo } from "../api/geo";
import { inMetropole, toLambert93 } from "../lib/projection";

const deg = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 5, maximumFractionDigits: 5 });
const metres = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

interface Props {
  onStart: (p: LatLng) => void;
}

export function InspectLayer({ onStart }: Props) {
  const [point, setPoint] = useState<LatLng | null>(null);
  const [cursor, setCursor] = useState<{ at: LatLng; x: number; y: number } | null>(null);
  const [commune, setCommune] = useState<CommuneInfo | null | undefined>(undefined);
  const [copied, setCopied] = useState(false);
  const chipRef = useRef<HTMLDivElement>(null);

  useMapEvents({
    click: (e) => setPoint({ lat: e.latlng.lat, lng: e.latlng.lng }),
    mousemove: (e) => setCursor({ at: { lat: e.latlng.lat, lng: e.latlng.lng }, x: e.containerPoint.x, y: e.containerPoint.y }),
    mouseout: () => setCursor(null),
  });

  useEffect(() => {
    if (chipRef.current) L.DomEvent.disableClickPropagation(chipRef.current);
  }, []);

  useEffect(() => {
    setCommune(undefined);
    setCopied(false);
    if (!point) return;
    const ctrl = new AbortController();
    fetchCommuneInfo(point, ctrl.signal)
      .then(setCommune)
      .catch(() => !ctrl.signal.aborted && setCommune(null));
    return () => ctrl.abort();
  }, [point]);

  const position = useMemo(() => (point ? ([point.lat, point.lng] as [number, number]) : null), [point]);
  const l93 = point && inMetropole(point) ? toLambert93(point) : null;
  const copy = () => {
    if (!point) return;
    void navigator.clipboard.writeText(`${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`).then(() => setCopied(true));
  };

  return (
    <>
      {cursor && (
        <div className="coord-chip" ref={chipRef} style={{ left: cursor.x + 16, top: cursor.y + 16 }}>
          {deg.format(cursor.at.lat)}, {deg.format(cursor.at.lng)}
        </div>
      )}
      {point && <CircleMarker center={[point.lat, point.lng]} radius={5} pathOptions={{ color: "#fff", weight: 2, fillColor: "#0f172a", fillOpacity: 1 }} interactive={false} />}
      {point && position && (
          <Popup key={`${point.lat},${point.lng}`} position={position} offset={[0, -4]} eventHandlers={{ remove: () => setPoint(null) }} minWidth={230}>
            <div className="inspect">
              <h3>{commune === undefined ? "Recherche de la commune…" : commune ? commune.name : "Hors commune française"}</h3>
              {commune && <div className="inspect-sub">Code INSEE {commune.code}{commune.postcode ? `, code postal ${commune.postcode}` : ""}</div>}
              <dl>
                <dt>Latitude</dt>
                <dd>{deg.format(point.lat)}</dd>
                <dt>Longitude</dt>
                <dd>{deg.format(point.lng)}</dd>
                {l93 && (
                  <>
                    <dt>Lambert-93 X</dt>
                    <dd>{metres.format(l93.x)} m</dd>
                    <dt>Lambert-93 Y</dt>
                    <dd>{metres.format(l93.y)} m</dd>
                  </>
                )}
              </dl>
              <div className="btns">
                <button type="button" onClick={copy}>{copied ? "Copié" : "Copier les coordonnées"}</button>
                <button type="button" onClick={() => onStart(point)}>Étudier autour</button>
              </div>
            </div>
          </Popup>
      )}
    </>
  );
}
