import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import type { Company } from "../types";
import { kdeGrid, kernelToDensity, metersPerPixel } from "../lib/kde";
import { SEQUENTIAL } from "../lib/classify";

const CELL = 3;

const hexToRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const RAMP = (() => {
  const stops = SEQUENTIAL.map(hexToRgb);
  const out = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const f = t * (stops.length - 1);
    const a = Math.floor(f);
    const b = Math.min(stops.length - 1, a + 1);
    for (let c = 0; c < 3; c++) out[i * 4 + c] = stops[a][c] + (stops[b][c] - stops[a][c]) * (f - a);
    out[i * 4 + 3] = Math.round(255 * Math.min(0.85, t < 0.04 ? 0 : 0.25 + t * 0.7));
  }
  return out;
})();

interface Props {
  companies: Company[];
  bandwidthM: number;
  onMax: (densityKm2: number) => void;
}

export function HeatLayer({ companies, bandwidthM, onMax }: Props) {
  const map = useMap();
  const onMaxRef = useRef(onMax);
  onMaxRef.current = onMax;

  useEffect(() => {
    const canvas = L.DomUtil.create("canvas", "heat-canvas leaflet-zoom-hide") as HTMLCanvasElement;
    map.getPanes().overlayPane.appendChild(canvas);

    const draw = () => {
      const size = map.getSize();
      const topLeft = map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(canvas, topLeft);
      canvas.width = size.x;
      canvas.height = size.y;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const bwPx = bandwidthM / metersPerPixel(map.getCenter().lat, map.getZoom());
      const pad = bwPx;
      const pts: { x: number; y: number }[] = [];
      for (const c of companies) {
        const p = map.latLngToContainerPoint([c.lat, c.lng]);
        if (p.x >= -pad && p.y >= -pad && p.x <= size.x + pad && p.y <= size.y + pad) pts.push(p);
      }
      const grid = kdeGrid(pts, size.x, size.y, CELL, bwPx);
      let max = 0;
      for (const v of grid) if (v > max) max = v;
      onMaxRef.current(kernelToDensity(max, bandwidthM));
      if (max === 0) return;
      const cols = Math.ceil(size.x / CELL);
      const rows = Math.ceil(size.y / CELL);
      const small = new ImageData(cols, rows);
      for (let i = 0; i < grid.length; i++) {
        const idx = Math.round((grid[i] / max) * 255) * 4;
        small.data.set(RAMP.subarray(idx, idx + 4), i * 4);
      }
      const off = document.createElement("canvas");
      off.width = cols;
      off.height = rows;
      off.getContext("2d")?.putImageData(small, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, 0, 0, cols * CELL, rows * CELL);
    };

    draw();
    map.on("moveend resize", draw);
    return () => {
      map.off("moveend resize", draw);
      canvas.remove();
    };
  }, [map, companies, bandwidthM]);

  return null;
}
