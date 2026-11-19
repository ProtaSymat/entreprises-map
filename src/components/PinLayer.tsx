import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import type { Company } from "../types";
import { groupByLocation, type Group } from "../lib/group";
import { createPinRenderer, pinSize, type PinOptions } from "../lib/pinCanvas";

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** Au-delà de ce nombre de points, les marqueurs sont un peu plus petits pour rester lisibles. */
export const DENSE_THRESHOLD = 400;

type Pin = L.CircleMarker & { group: Group; options: PinOptions };

interface Props {
  companies: Company[];
  onSelect: (c: Company) => void;
  /** Clic sur un marqueur qui regroupe plusieurs entreprises. */
  onGroup: (g: Group) => void;
}

/**
 * Tous les marqueurs d'entreprises, dessinés sur UN seul canvas (voir lib/pinCanvas.ts) : la carte reste fluide
 * avec des milliers de points, là où un élément HTML par marqueur ralentit le déplacement et le zoom.
 * Seule l'entreprise sélectionnée est un vrai élément HTML (voir MapView), pour sa fiche et son animation.
 */
export function PinLayer({ companies, onSelect, onGroup }: Props) {
  const map = useMap();
  const dense = companies.length > DENSE_THRESHOLD;
  const denseRef = useRef(dense);
  denseRef.current = dense;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onGroupRef = useRef(onGroup);
  onGroupRef.current = onGroup;
  const resizeRef = useRef<() => void>(() => {});
  const state = useRef<{ group: L.FeatureGroup; renderer: ReturnType<typeof createPinRenderer>; pins: Map<string, Pin>; size: number } | null>(null);

  // Création : un moteur de rendu, un groupe pour les événements, une info-bulle partagée par tous les marqueurs.
  useEffect(() => {
    const renderer = createPinRenderer();
    const group = L.featureGroup().addTo(map);
    const pins = new Map<string, Pin>();
    const size = pinSize(map.getZoom(), denseRef.current);
    const tip = L.tooltip({ direction: "top", opacity: 1, className: "pin-tip", permanent: false });
    state.current = { group, renderer, pins, size };

    group.on("click", (e) => {
      const g = (e as unknown as { layer: Pin }).layer.group;
      if (g.companies.length === 1) onSelectRef.current(g.companies[0]);
      else onGroupRef.current(g);
    });
    group.on("mouseover", (e) => {
      const pin = (e as unknown as { layer: Pin }).layer;
      const s = state.current?.size ?? 20;
      const list = pin.group.companies;
      tip.setLatLng(pin.getLatLng()).setContent(list.length === 1 ? escapeHtml(list[0].name) : `${list.length} entreprises à cette adresse`);
      tip.options.offset = L.point(0, -s / 2 - 2);
      map.openTooltip(tip);
    });
    group.on("mouseout", () => map.closeTooltip(tip));

    // Taille selon le zoom : mise à jour seulement quand elle change vraiment.
    const resize = () => {
      const st = state.current;
      if (!st) return;
      const next = pinSize(map.getZoom(), denseRef.current);
      if (next === st.size) return;
      st.size = next;
      st.pins.forEach((p) => p.setRadius(next / 2));
      map.getContainer().style.setProperty("--s", `${next}px`);
    };
    map.on("zoomend", resize);
    map.getContainer().style.setProperty("--s", `${size}px`);
    resizeRef.current = resize;

    return () => {
      map.off("zoomend", resize);
      map.closeTooltip(tip);
      group.remove();
      map.removeLayer(renderer);
      pins.clear();
      state.current = null;
    };
  }, [map]);

  // Mise à jour : on n'ajoute que les nouvelles entreprises et on ne retire que celles qui ont disparu.
  useEffect(() => {
    const st = state.current;
    if (!st) return;
    const groups = groupByLocation(companies);
    const want = new Set<string>();
    for (const g of groups) want.add(g.key);
    st.pins.forEach((pin, key) => {
      if (!want.has(key)) {
        st.group.removeLayer(pin);
        st.pins.delete(key);
      }
    });
    for (const g of groups) {
      const pin = st.pins.get(g.key);
      if (pin) {
        // Même adresse, mais le contenu a changé (filtre, chargement d'un nouveau lot) : on met à jour le marqueur.
        if (pin.group.companies.length !== g.companies.length || pin.options.category !== g.category) {
          pin.group = g;
          pin.options.category = g.category;
          pin.options.count = g.companies.length;
          pin.redraw();
        }
        continue;
      }
      const options: PinOptions = { renderer: st.renderer, category: g.category, count: g.companies.length, radius: st.size / 2, bubblingMouseEvents: false, stroke: false, fill: false };
      const created = L.circleMarker([g.lat, g.lng], options) as Pin;
      created.group = g;
      st.pins.set(g.key, created);
      st.group.addLayer(created);
    }
  }, [companies, map]);

  // Passage en mode dense (ou retour) : on recalcule la taille.
  useEffect(() => {
    resizeRef.current();
  }, [dense]);

  return null;
}
