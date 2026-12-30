import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { CircleMarker, MapContainer, Marker, Popup, ScaleControl, ZoomControl, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import type { CategoryKey, Company, LatLng } from "../types";
import type { DetailsState } from "../lib/mapDetails";
import { CATEGORIES } from "../lib/categories";
import { fmt } from "../lib/format";
import { bboxOf, type AreaGeometry, type Position } from "../lib/geometry";
import type { ImportedLayer as ImportedData } from "../lib/importGeo";
import type { Basemap } from "../lib/urlState";
import { zoneKey, type Zone } from "../lib/zone";
import { CompanyDetails } from "./CompanyDetails";
import { PinLayer } from "./PinLayer";
import { CategoryBadge } from "./CategoryBadge";
import { BaseLayers, BASEMAPS, supportsWebGL2 } from "./BaseLayers";
import { PendingLayer, ZoneLayer } from "./ZoneLayer";
import { DrawLayer } from "./DrawLayer";
import { ImportedLayer } from "./ImportedLayer";
import type { Group } from "../lib/group";

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

export type MapBounds = [[number, number], [number, number]];

function zoneBounds(zone: Zone): L.LatLngBounds {
  if (zone.kind === "circle") return L.latLng(zone.center.lat, zone.center.lng).toBounds(zone.radiusKm * 2000);
  const b = bboxOf(zone.geometry);
  return L.latLngBounds([b.minLat, b.minLng], [b.maxLat, b.maxLng]);
}

function Controller({ zone, selected, focus, scanning }: { zone: Zone | null; selected: Company | null; focus: { bounds: MapBounds; key: number } | null; scanning: boolean }) {
  const map = useMap();
  const prevCenter = useRef<LatLng | null>(null);
  const key = zoneKey(zone);

  useEffect(() => {
    if (!zone) return;
    const sameSpot = prevCenter.current?.lat === zone.center.lat && prevCenter.current?.lng === zone.center.lng;
    prevCenter.current = zone.center;
    const left = map.getSize().x > 800 ? 70 : 30;
    map.flyToBounds(zoneBounds(zone), { duration: sameSpot ? 0.6 : 2.4, easeLinearity: 0.2, paddingTopLeft: [left, 76], paddingBottomRight: [30, 30] });
  }, [key, map]);

  useEffect(() => {
    if (!focus) return;
    const left = map.getSize().x > 800 ? 70 : 30;
    map.flyToBounds(focus.bounds, { duration: 0.8, paddingTopLeft: [left, 76], paddingBottomRight: [30, 30], maxZoom: 18 });
  }, [focus, map]);

  useEffect(() => {
    if (!selected) return;
    const zoom = Math.max(map.getZoom(), 17);
    const shiftX = map.getSize().x > 800 ? 192 : 0;
    const target = map.unproject(map.project([selected.lat, selected.lng], zoom).subtract([shiftX, 90]), zoom);
    map.flyTo(target, zoom, { duration: 1.1, easeLinearity: 0.25 });
  }, [selected, map]);

  useEffect(() => {
    map.getContainer().classList.toggle("is-scanning", scanning);
  }, [scanning, map]);

  useEffect(() => {
    const el = map.getContainer();
    let drawnAt = map.getZoom();
    const onZoom = () => el.classList.toggle("is-flying", Math.abs(map.getZoom() - drawnAt) > 1);
    const onEnd = () => {
      drawnAt = map.getZoom();
      el.classList.remove("is-flying");
    };
    map.on("zoom", onZoom);
    map.on("moveend", onEnd);
    return () => {
      map.off("zoom", onZoom);
      map.off("moveend", onEnd);
    };
  }, [map]);

  return null;
}

function ContextPicker({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ contextmenu: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function CenterMarker({ center, label, onMove }: { center: LatLng; label: string | null; onMove?: (pos: LatLng) => void }) {
  const icon = useMemo(
    () =>
      L.divIcon({
        className: "cm-wrap" + (onMove ? " movable" : ""),
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        html:
          `<div class="cm"><i class="ring r1"></i><i class="ring r2"></i><i class="ring r3"></i><i class="core"></i>` +
          (label ? `<span class="tag">${escapeHtml(label)}</span>` : "") +
          `</div>`,
      }),
    [label, onMove],
  );
  const handlers = useMemo(
    () => ({
      dragend: (e: L.DragEndEvent) => {
        const ll = (e.target as L.Marker).getLatLng();
        onMove?.({ lat: ll.lat, lng: ll.lng });
      },
    }),
    [onMove],
  );
  return (
    <Marker
      key={`${center.lat},${center.lng}`}
      position={[center.lat, center.lng]}
      icon={icon}
      interactive={!!onMove}
      draggable={!!onMove}
      keyboard={false}
      zIndexOffset={-100}
      title={onMove ? "Glisser pour déplacer le point de départ" : undefined}
      eventHandlers={handlers}
    />
  );
}

function PopupOpener({ marker }: { marker: RefObject<L.Marker> }) {
  useEffect(() => {
    const m = marker.current;
    if (!m) return;
    const open = () => void m.openPopup();
    if (m.getElement()) open();
    else m.once("add", open);
    return () => void m.off("add", open);
  }, [marker]);
  return null;
}

const selectedIcons = new Map<CategoryKey, L.DivIcon>();
function selectedIcon(category: CategoryKey): L.DivIcon {
  let icon = selectedIcons.get(category);
  if (!icon) {
    icon = L.divIcon({ className: `pin pin-${category} pin-selected`, html: "", iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -22] });
    selectedIcons.set(category, icon);
  }
  return icon;
}

function SelectedPin({ company: c, onDeselect }: { company: Company; onDeselect: (c: Company) => void }) {
  const ref = useRef<L.Marker>(null);
  return (
    <Marker ref={ref} position={[c.lat, c.lng]} icon={selectedIcon(c.category)} zIndexOffset={1000} keyboard={false}>
      <Popup autoPan={false} eventHandlers={{ remove: () => onDeselect(c) }} minWidth={240}>
        <CompanyDetails company={c} />
      </Popup>
      <PopupOpener marker={ref} />
    </Marker>
  );
}

function GroupPopup({ group, onPick, onClose }: { group: Group; onPick: (c: Company) => void; onClose: () => void }) {
  const map = useMap();
  const position = useMemo(() => [group.lat, group.lng] as [number, number], [group]);
  return (
    <Popup position={position} autoPanPaddingTopLeft={[map.getSize().x > 800 ? 390 : 20, 76]} autoPanPaddingBottomRight={[20, 20]} minWidth={260} maxWidth={320} offset={[0, -14]} eventHandlers={{ remove: onClose }}>
      <div className="grp-pop">
        <h3>{group.companies.length} entreprises à cette adresse</h3>
        <div className="grp-addr">{group.companies[0].address || group.companies[0].city}</div>
        <ul>
          {group.companies.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onPick(c)}>
                <CategoryBadge category={c.category} size={24} />
                <span className="grp-txt"><b>{c.name}</b><span>{CATEGORIES[c.category].label}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Popup>
  );
}

interface Props {
  zone: Zone | null;
  anchor: { pos: LatLng; label: string } | null;
  onMoveAnchor?: (pos: LatLng) => void;
  companies: Company[];
  showPins: boolean;
  companiesHidden: boolean;
  loading: boolean;
  progress: number;
  loadingLabel?: string;
  pending: AreaGeometry[];
  selected: Company | null;
  details: DetailsState;
  basemap: Basemap;
  cadastre: boolean;
  analysisLayers?: ReactNode;
  focus: { bounds: MapBounds; key: number } | null;
  drawing: boolean;
  onDrawDone: (ring: Position[]) => void;
  onDrawCancel: () => void;
  imported: ImportedData | null;
  onPickPoint: (p: LatLng) => void;
  onSelect: (c: Company) => void;
  onDeselect: (c: Company) => void;
  overlay?: ReactNode;
}

export function MapView(p: Props) {
  const { zone, anchor, companies, loading, progress } = p;
  const selected = p.companiesHidden ? null : p.selected;
  const pins = p.showPins && !p.companiesHidden;
  const [group, setGroup] = useState<Group | null>(null);
  useEffect(() => setGroup(null), [pins]);
  return (
    <MapContainer
      center={[46.6, 2.5]}
      zoom={6}
      minZoom={3}
      maxZoom={19}
      maxBounds={[[-85, -Infinity], [85, Infinity]]}
      maxBoundsViscosity={1}
      zoomSnap={0.25}
      zoomControl={false}
      className="map"
    >
      <ZoomControl position="topright" />
      <ScaleControl position="bottomleft" imperial={false} maxWidth={120} />
      <BaseLayers basemap={p.basemap} cadastre={p.cadastre} details={p.details} />
      <Controller zone={zone} selected={selected} focus={p.focus} scanning={loading} />
      <ContextPicker onPick={p.onPickPoint} />

      {zone && <ZoneLayer zone={zone} filled={!p.analysisLayers} />}
      {zone && <PendingLayer areas={p.pending} />}
      {anchor && <CenterMarker center={anchor.pos} label={anchor.label} onMove={p.onMoveAnchor} />}
      {p.imported && <ImportedLayer layer={p.imported} />}
      {p.analysisLayers}

      {selected && (
        <CircleMarker
          key={`halo-${selected.id}`}
          center={[selected.lat, selected.lng]}
          radius={26}
          pathOptions={{ color: CATEGORIES[selected.category].color, weight: 2, fillColor: CATEGORIES[selected.category].color, fillOpacity: 0.2, className: "halo-pulse" }}
          interactive={false}
        />
      )}

      {pins && <PinLayer companies={companies} onSelect={p.onSelect} onGroup={setGroup} />}
      {group && <GroupPopup key={group.key} group={group} onPick={p.onSelect} onClose={() => setGroup(null)} />}
      {selected && <SelectedPin key={selected.id} company={selected} onDeselect={p.onDeselect} />}
      {p.drawing && <DrawLayer onDone={p.onDrawDone} onCancel={p.onDrawCancel} />}

      {zone && (
        <div className="hud" key={zone.label}>
          <span className={"hud-dot" + (loading ? " busy" : "")} />
          <b>{zone.label}</b>
          <span className="hud-count">
            {loading
              ? p.loadingLabel ?? `Chargement ${Math.round(progress * 100)} %`
              : `${fmt(companies.length)} entreprise${companies.length > 1 ? "s" : ""}`}
          </span>
          {loading && <span className="hud-bar" aria-hidden="true"><i style={{ width: `${Math.round(progress * 100)}%` }} /></span>}
        </div>
      )}

      {p.overlay}

      <div className="attribution">
        {BASEMAPS[p.basemap === "plan" && !supportsWebGL2() ? "planign" : p.basemap].attribution}
        {p.cadastre && p.basemap === "plan" ? ", cadastre © IGN" : ""}
      </div>
    </MapContainer>
  );
}
