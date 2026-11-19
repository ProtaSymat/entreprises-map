import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Circle, CircleMarker, MapContainer, Marker, Popup, ZoomControl, useMap } from "react-leaflet";
import L from "leaflet";
import type { CategoryKey, Company, LatLng } from "../types";
import type { DetailsState } from "../lib/mapDetails";
import { CATEGORIES } from "../lib/categories";
import { fmt } from "../lib/format";
import { CompanyDetails } from "./CompanyDetails";
import { VectorBaseLayer } from "./VectorBaseLayer";
import { PinLayer } from "./PinLayer";
import { CategoryBadge } from "./CategoryBadge";
import type { Group } from "../lib/group";

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** Pilote la caméra : vol animé vers le lieu, zoom doux sur l'entreprise choisie, mode « scan » pendant le chargement. */
function Controller({ center, radiusKm, selected, scanning }: { center: LatLng | null; radiusKm: number; selected: Company | null; scanning: boolean }) {
  const map = useMap();
  const prevCenter = useRef<LatLng | null>(null);

  useEffect(() => {
    if (!center) return;
    const sameSpot = prevCenter.current?.lat === center.lat && prevCenter.current?.lng === center.lng;
    prevCenter.current = center;
    const bounds = L.latLng(center.lat, center.lng).toBounds(radiusKm * 2000);
    // Nouveau lieu : grand vol cinématique. Simple changement de rayon : ajustement rapide.
    // Sur un grand écran, la légende occupe la gauche de la carte : on décale le cadrage pour que le cercle reste visible.
    const left = map.getSize().x > 800 ? 384 : 30;
    map.flyToBounds(bounds, { duration: sameSpot ? 0.6 : 2.4, easeLinearity: 0.2, paddingTopLeft: [left, 76], paddingBottomRight: [30, 30] });
  }, [center, radiusKm, map]);

  useEffect(() => {
    if (!selected) return;
    // On cadre l'entreprise dans la zone libre : à droite de la légende et assez bas pour que sa fiche (qui s'ouvre au-dessus) reste visible.
    const zoom = Math.max(map.getZoom(), 17);
    const shiftX = map.getSize().x > 800 ? 192 : 0;
    const target = map.unproject(map.project([selected.lat, selected.lng], zoom).subtract([shiftX, 90]), zoom);
    map.flyTo(target, zoom, { duration: 1.1, easeLinearity: 0.25 });
  }, [selected, map]);

  useEffect(() => {
    map.getContainer().classList.toggle("is-scanning", scanning);
  }, [scanning, map]);

  return null;
}

/** Repère du lieu : point bleu, ondes qui se propagent, étiquette avec le nom de la ville. */
function CenterMarker({ center, label }: { center: LatLng; label: string | null }) {
  const icon = useMemo(
    () =>
      L.divIcon({
        className: "cm-wrap",
        iconSize: [0, 0],
        html:
          `<div class="cm"><i class="ring r1"></i><i class="ring r2"></i><i class="ring r3"></i><i class="core"></i>` +
          (label ? `<span class="tag">${escapeHtml(label)}</span>` : "") +
          `</div>`,
      }),
    [label],
  );
  // key : un nouveau lieu remonte le repère, donc rejoue l'animation d'apparition.
  return <Marker key={`${center.lat},${center.lng}`} position={[center.lat, center.lng]} icon={icon} interactive={false} keyboard={false} zIndexOffset={-100} />;
}

/**
 * Ouvre la fiche du marqueur dès que ce composant se monte (donc dès que l'entreprise est sélectionnée).
 * Il doit se monter avec la <Popup> : ainsi, le démontage/remontage de React StrictMode en développement
 * rejoue l'ouverture au lieu de laisser la fiche fermée.
 */
function PopupOpener({ marker }: { marker: RefObject<L.Marker> }) {
  useEffect(() => {
    const m = marker.current;
    if (!m) return;
    // Monté en même temps que le marqueur : celui-ci n'est pas encore sur la carte, on attend son ajout.
    const open = () => void m.openPopup();
    if (m.getElement()) open();
    else m.once("add", open);
    return () => void m.off("add", open);
  }, [marker]);
  return null;
}

/**
 * Entreprise sélectionnée : seul marqueur HTML de la carte (les autres sont dessinés sur le canvas de PinLayer).
 * Il porte la fiche, s'anime et se place au-dessus des autres ; sa taille suit celle des marqueurs (variable --s).
 */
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
      {/* autoPan désactivé : il interromprait l'animation de vol vers l'entreprise. */}
      <Popup autoPan={false} eventHandlers={{ remove: () => onDeselect(c) }} minWidth={240}>
        <CompanyDetails company={c} />
      </Popup>
      <PopupOpener marker={ref} />
    </Marker>
  );
}

/** Fiche d'adresse : liste des entreprises qui partagent le même point (même immeuble, même domiciliation). */
function GroupPopup({ group, onPick, onClose }: { group: Group; onPick: (c: Company) => void; onClose: () => void }) {
  const map = useMap();
  return (
    <Popup position={[group.lat, group.lng]} autoPanPaddingTopLeft={[map.getSize().x > 800 ? 390 : 20, 76]} autoPanPaddingBottomRight={[20, 20]} minWidth={260} maxWidth={320} offset={[0, -14]} eventHandlers={{ remove: onClose }}>
      <div className="grp-pop">
        <h3>{group.companies.length} entreprises à cette adresse</h3>
        {group.companies[0].address && <div className="grp-addr">{group.companies[0].address} · {group.companies[0].city}</div>}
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
  center: LatLng | null;
  placeLabel: string | null;
  radiusKm: number;
  companies: Company[];
  loading: boolean;
  /** Avancement du lot en cours, de 0 à 1. */
  progress: number;
  selected: Company | null;
  details: DetailsState;
  onSelect: (c: Company) => void;
  /** Appelé quand la fiche d'une entreprise se ferme : ne désélectionne que si c'est toujours elle. */
  onDeselect: (c: Company) => void;
  /** Éléments posés par-dessus la carte (ex : la fenêtre « charger plus »). */
  overlay?: ReactNode;
}

export function MapView({ center, placeLabel, radiusKm, companies, loading, progress, selected, details, onSelect, onDeselect, overlay }: Props) {
  const [group, setGroup] = useState<Group | null>(null);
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
      <VectorBaseLayer details={details} />
      <Controller center={center} radiusKm={radiusKm} selected={selected} scanning={loading} />

      {center && (
        <>
          <Circle
            center={[center.lat, center.lng]}
            radius={radiusKm * 1000}
            pathOptions={{ color: "#2563eb", weight: 2, fillColor: "#2563eb", fillOpacity: 0.06, className: "radius-ring" }}
            interactive={false}
          />
          <CenterMarker center={center} label={placeLabel} />
        </>
      )}

      {selected && (
        <CircleMarker
          key={`halo-${selected.id}`}
          center={[selected.lat, selected.lng]}
          radius={26}
          pathOptions={{ color: CATEGORIES[selected.category].color, weight: 2, fillColor: CATEGORIES[selected.category].color, fillOpacity: 0.2, className: "halo-pulse" }}
          interactive={false}
        />
      )}

      <PinLayer companies={companies} onSelect={onSelect} onGroup={setGroup} />
      {group && <GroupPopup key={group.key} group={group} onPick={onSelect} onClose={() => setGroup(null)} />}
      {selected && <SelectedPin key={selected.id} company={selected} onDeselect={onDeselect} />}

      {center && (
        <div className="hud" key={placeLabel ?? "pos"}>
          <span className={"hud-dot" + (loading ? " busy" : "")} />
          <b>{placeLabel ?? "Zone de recherche"}</b>
          <span className="hud-sep">·</span>
          <span>
            {loading
              ? `Chargement… ${Math.round(progress * 100)} % · ${fmt(companies.length)}`
              : `${fmt(companies.length)} entreprise${companies.length > 1 ? "s" : ""}`}
          </span>
          {loading && <span className="hud-bar" aria-hidden="true"><i style={{ width: `${Math.round(progress * 100)}%` }} /></span>}
        </div>
      )}

      {overlay}

      <div className="attribution">
        <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a>{" "}
        &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a>{" "}
        Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>
      </div>
    </MapContainer>
  );
}
