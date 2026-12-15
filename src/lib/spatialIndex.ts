import type { XY } from "./projection";

const CELL_OFFSET = 2 ** 25;
const CELL_SPAN = 2 ** 26;

export class GridIndex {
  private cells = new Map<number, number[]>();

  constructor(private points: XY[], private cellSize: number) {
    points.forEach((p, i) => {
      const k = this.key(Math.floor(p.x / cellSize), Math.floor(p.y / cellSize));
      const list = this.cells.get(k);
      if (list) list.push(i);
      else this.cells.set(k, [i]);
    });
  }

  private key(ix: number, iy: number) {
    return (ix + CELL_OFFSET) * CELL_SPAN + iy + CELL_OFFSET;
  }

  within(i: number, radius: number): number[] {
    const p = this.points[i];
    const ix = Math.floor(p.x / this.cellSize);
    const iy = Math.floor(p.y / this.cellSize);
    const r2 = radius * radius;
    const out: number[] = [];
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const j of this.cells.get(this.key(ix + dx, iy + dy)) ?? []) {
          const q = this.points[j];
          if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 <= r2) out.push(j);
        }
    return out;
  }

  nearestDistance(i: number): number {
    const p = this.points[i];
    const ix = Math.floor(p.x / this.cellSize);
    const iy = Math.floor(p.y / this.cellSize);
    let best = Infinity;
    if (this.points.length < 2) return best;
    for (let ring = 0; ; ring++) {
      if (best <= (ring - 1) * this.cellSize) break;
      for (let dx = -ring; dx <= ring; dx++)
        for (let dy = -ring; dy <= ring; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
          const list = this.cells.get(this.key(ix + dx, iy + dy));
          if (!list) continue;
          for (const j of list) {
            if (j === i) continue;
            const d = Math.hypot(this.points[j].x - p.x, this.points[j].y - p.y);
            if (d < best) best = d;
          }
        }
    }
    return best;
  }
}
