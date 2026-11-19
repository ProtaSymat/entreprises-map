import L from "leaflet";
import type { CategoryKey } from "../types";
import { CATEGORIES } from "./categories";
import { iconSvg } from "./pinStyles";
export { pinSize } from "./pinSize";

/** En dessous de cette taille, le cercle est trop petit pour que l'icône reste lisible : on ne la dessine pas. */
export const MIN_ICON_SIZE = 18;
const SHADOW_PAD = 4;

// --- Icônes : chaque SVG est décodé une seule fois, puis réutilisé pour tous les marqueurs ------------------------
const icons = new Map<CategoryKey, HTMLImageElement>();
let onIconReady: (() => void) | null = null;

function iconFor(cat: CategoryKey): HTMLImageElement | null {
  let img = icons.get(cat);
  if (!img) {
    img = new Image();
    img.onload = () => {
      sprites.clear(); // les pastilles déjà dessinées n'avaient pas leur icône
      onIconReady?.();
    };
    img.src = `data:image/svg+xml,${encodeURIComponent(iconSvg(CATEGORIES[cat].icon))}`;
    icons.set(cat, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

// --- Pastilles : dessinées une fois par (catégorie, taille, densité de pixels), puis copiées à chaque image ---------
const sprites = new Map<string, HTMLCanvasElement>();

function sprite(cat: CategoryKey, size: number, dpr: number): HTMLCanvasElement {
  const key = `${cat}|${size}|${dpr}`;
  const hit = sprites.get(key);
  if (hit) return hit;

  const logical = size + SHADOW_PAD * 2;
  const c = document.createElement("canvas");
  c.width = c.height = Math.ceil(logical * dpr);
  const ctx = c.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const mid = logical / 2;
  const border = Math.max(1.5, size * 0.07);

  // Contour blanc + ombre, puis disque de la couleur de la catégorie : même rendu que la pastille de la légende.
  ctx.shadowColor = "rgba(15, 23, 42, .38)";
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(mid, mid, size / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = CATEGORIES[cat].color;
  ctx.beginPath();
  ctx.arc(mid, mid, size / 2 - border, 0, Math.PI * 2);
  ctx.fill();

  let complete = true;
  if (size >= MIN_ICON_SIZE) {
    const img = iconFor(cat);
    if (img) {
      const s = size * 0.54;
      ctx.drawImage(img, mid - s / 2, mid - s / 2, s, s);
    } else {
      complete = false; // icône pas encore décodée : on ne mémorise pas cette pastille
    }
  }
  if (complete) sprites.set(key, c);
  return c;
}

/** Pastille de compteur en haut à droite d'un marqueur qui regroupe plusieurs entreprises. */
function drawCount(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, count: number) {
  const r = Math.max(6.5, size * 0.3);
  const cx = x + size * 0.36, cy = y - size * 0.36;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#111827";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#fff";
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.font = `700 ${Math.round(r * 1.1)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(count > 99 ? "99+" : String(count), cx, cy + 0.5);
}

/** Marqueur d'entreprise dessiné sur le canvas : un cercle Leaflet qui porte sa catégorie. */
export interface PinOptions extends L.CircleMarkerOptions {
  category: CategoryKey;
  /** Nombre d'entreprises à cette adresse : au-delà d'une, une pastille de compteur est dessinée. */
  count: number;
}

interface PinRenderer extends L.Canvas {
  _updatePaths(): void;
  _ctx: CanvasRenderingContext2D;
  _drawing: boolean;
}
interface PinMarkerInternal extends L.CircleMarker {
  _point: L.Point;
  _radius: number;
  options: PinOptions;
  _empty(): boolean;
  _renderer: PinRenderer;
}

type CanvasCtor = { extend(props: object): new (options?: L.RendererOptions) => PinRenderer };

/**
 * Rendu canvas de tous les marqueurs : un seul élément <canvas> quel que soit le nombre d'entreprises.
 * On réutilise le moteur de Leaflet (déplacement, zoom, clic, survol, éléments hors écran ignorés)
 * et on remplace seulement le dessin d'un cercle par la copie d'une pastille préparée à l'avance.
 */
export function createPinRenderer(): PinRenderer {
  const PinCanvas = (L.Canvas as unknown as CanvasCtor).extend({
    _updateCircle(this: PinRenderer, layer: PinMarkerInternal) {
      if (!this._drawing || layer._empty()) return;
      const size = Math.round(layer._radius * 2);
      const logical = size + SHADOW_PAD * 2;
      const dpr = L.Browser.retina ? 2 : 1;
      const p = layer._point;
      const x = Math.round(p.x), y = Math.round(p.y);
      this._ctx.drawImage(sprite(layer.options.category, size, dpr), x - logical / 2, y - logical / 2, logical, logical);
      if (layer.options.count > 1) drawCount(this._ctx, x, y, size, layer.options.count);
    },
  });
  const renderer = new PinCanvas({ padding: 0.4, tolerance: 2 });
  onIconReady = () => { if ((renderer as unknown as { _map?: L.Map })._map) renderer._updatePaths(); };
  return renderer;
}
