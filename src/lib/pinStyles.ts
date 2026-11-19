import { CATEGORIES, CATEGORY_KEYS } from "./categories";

/** SVG complet d'une icône de catégorie : tracé blanc, mêmes proportions dans la légende et sur la carte. */
export const iconSvg = (inner: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const iconDataUri = (inner: string) => `url("data:image/svg+xml,${encodeURIComponent(iconSvg(inner))}")`;

/**
 * CSS des marqueurs de la carte, généré à partir de CATEGORIES : une classe `.pin-<catégorie>` porte la couleur
 * et l'icône. Les marqueurs sont ainsi de simples <div> (un seul élément par entreprise, léger même à plusieurs
 * milliers), et ne peuvent pas diverger de la légende.
 */
export function pinCss(): string {
  return CATEGORY_KEYS.map(
    (k) => `.pin-${k}{--c:${CATEGORIES[k].color}}\n.pin-${k}::after{background-image:${iconDataUri(CATEGORIES[k].icon)}}`,
  ).join("\n");
}

export function installPinStyles(): void {
  if (typeof document === "undefined" || document.getElementById("pin-styles")) return;
  const el = document.createElement("style");
  el.id = "pin-styles";
  el.textContent = pinCss();
  document.head.appendChild(el);
}
