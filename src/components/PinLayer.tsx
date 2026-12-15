import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import type { Company } from "../types";
import { groupByLocation, type Group } from "../lib/group";
import { createPinRenderer, pinSize, type PinOptions } from "../lib/pinCanvas";

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

export const DENSE_THRESHOLD = 400;

type Pin = L.CircleMarker & { group: Group; options: PinOptions };

interface Props {
  companies: Company[];
  onSelect: (c: Company) => void;
  onGroup: (g: Group) => void;
}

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
        if (pin.group.companies.length !== g.companies.length || pin.options.category !== g.category || pin.options.faded !== g.closed) {
          pin.group = g;
          pin.options.category = g.category;
          pin.options.count = g.companies.length;
          pin.options.faded = g.closed;
          pin.redraw();
        }
        continue;
      }
      const options: PinOptions = { renderer: st.renderer, category: g.category, count: g.companies.length, faded: g.closed, radius: st.size / 2, bubblingMouseEvents: false, stroke: false, fill: false };
      const created = L.circleMarker([g.lat, g.lng], options) as Pin;
      created.group = g;
      st.pins.set(g.key, created);
      st.group.addLayer(created);
    }
  }, [companies, map]);

  useEffect(() => {
    resizeRef.current();
  }, [dense]);

  return null;
}
