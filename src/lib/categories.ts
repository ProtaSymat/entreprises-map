import type { CategoryKey } from "../types";

export interface Category {
  label: string;
  color: string;
  /**
   * Contenu SVG de l'icône (viewBox 24×24, tracé au trait, style Lucide), dessinée en blanc sur le cercle coloré.
   * Source unique : la légende et les marqueurs de la carte utilisent exactement ce même dessin.
   */
  icon: string;
  sections: string[]; // sections NAF (lettres)
}

/**
 * Les 13 couleurs ont été choisies par calcul : distance perceptuelle minimale (CIEDE2000) de 18,8 entre deux
 * catégories, et contraste ≥ 3:1 avec l'icône blanche. Voir categories.test.ts, qui garde ces garanties.
 */
export const CATEGORIES: Record<CategoryKey, Category> = {
  commerce: {
    label: "Commerce & distribution", color: "#DA500B", sections: ["G"],
    icon: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  },
  resto: {
    label: "Restauration & hôtellerie", color: "#DA0B50", sections: ["I"],
    icon: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  },
  btp: {
    label: "Bâtiment & construction", color: "#8A0F0F", sections: ["F"],
    icon: '<path d="M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v2z"/><path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5"/><path d="M4 15v-3a6 6 0 0 1 6-6"/><path d="M14 6a6 6 0 0 1 6 6v3"/>',
  },
  industrie: {
    label: "Industrie & énergie", color: "#57534E", sections: ["B", "C", "D", "E"],
    icon: '<path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M17 18h1"/><path d="M12 18h1"/><path d="M7 18h1"/>',
  },
  transport: {
    label: "Transport & logistique", color: "#1773CF", sections: ["H"],
    icon: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  },
  it: {
    label: "Numérique & communication", color: "#730BDA", sections: ["J"],
    icon: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
  },
  finance: {
    label: "Banque & assurance", color: "#0F8A75", sections: ["K"],
    icon: '<path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M12 2 20 7H4Z"/>',
  },
  immo: {
    label: "Immobilier", color: "#8A0F61", sections: ["L"],
    icon: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  },
  pro: {
    label: "Conseil & services pro", color: "#0F388A", sections: ["M", "N"],
    icon: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  },
  sante: {
    label: "Santé & action sociale", color: "#DA0BB8", sections: ["Q"],
    icon: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
  },
  edu: {
    label: "Éducation & administration", color: "#0A9BB8", sections: ["O", "P"],
    icon: '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  },
  loisirs: {
    label: "Culture, loisirs & autres", color: "#AE7B13", sections: ["R", "S", "T", "U"],
    icon: '<circle cx="13.5" cy="6.5" r=".5" fill="#fff"/><circle cx="17.5" cy="10.5" r=".5" fill="#fff"/><circle cx="8.5" cy="7.5" r=".5" fill="#fff"/><circle cx="6.5" cy="12.5" r=".5" fill="#fff"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
  },
  agri: {
    label: "Agriculture & pêche", color: "#08911F", sections: ["A"],
    icon: '<path d="M7 20h10"/><path d="M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"/>',
  },
};

export const CATEGORY_KEYS = Object.keys(CATEGORIES) as CategoryKey[];

const sectionToCategory: Record<string, CategoryKey> = {};
for (const key of CATEGORY_KEYS) {
  for (const s of CATEGORIES[key].sections) sectionToCategory[s] = key;
}

export function categoryForSection(section: string): CategoryKey {
  return sectionToCategory[section] ?? "loisirs";
}
