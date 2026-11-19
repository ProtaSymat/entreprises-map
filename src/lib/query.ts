/** Ce que l'utilisateur est en train de chercher, d'après ce qu'il a tapé dans l'unique barre de recherche. */
export interface QueryKind {
  /** SIRET (14 chiffres) ou SIREN (9 chiffres), sans espaces ni points ; null si ce n'est pas un numéro d'entreprise. */
  id: string | null;
  /** Chercher des lieux (villes, adresses). */
  places: boolean;
  /** Chercher des entreprises (nom ou numéro). */
  companies: boolean;
}

export function classifyQuery(raw: string): QueryKind {
  const q = raw.trim();
  const compact = q.replace(/[\s.]/g, "");
  if (/^\d+$/.test(compact) && (compact.length === 9 || compact.length === 14)) {
    // Un numéro SIREN/SIRET ne peut désigner qu'une entreprise : inutile d'interroger les services de lieux.
    return { id: compact, places: false, companies: true };
  }
  if (/^\d{1,5}$/.test(compact)) return { id: null, places: true, companies: false }; // code postal (même partiel)
  return { id: null, places: q.length >= 2, companies: q.length >= 3 };
}
