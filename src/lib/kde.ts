export function kdeGrid(points: { x: number; y: number }[], width: number, height: number, cell: number, bandwidthPx: number): Float32Array {
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const grid = new Float32Array(cols * rows);
  const h = bandwidthPx / cell;
  const r = Math.ceil(h);
  const h2 = h * h;
  for (const p of points) {
    const cx = p.x / cell;
    const cy = p.y / cell;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(cols - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(rows - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const d2 = dx * dx + dy * dy;
        if (d2 >= h2) continue;
        const k = 1 - d2 / h2;
        grid[y * cols + x] += k * k;
      }
    }
  }
  return grid;
}

export const metersPerPixel = (lat: number, zoom: number) => (40075016.686 * Math.cos((lat * Math.PI) / 180)) / 2 ** (zoom + 8);

export const kernelToDensity = (value: number, bandwidthM: number) => value / ((Math.PI * bandwidthM * bandwidthM) / 3 / 1e6);
