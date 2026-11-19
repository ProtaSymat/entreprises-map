# entreprises-map

Carte interactive des entreprises autour de toi : ronds colorés par secteur, filtres, fiche avec contacts. 100 % gratuit, sans clé d'API.

## Stack

- Vite + React 18 + TypeScript
- Leaflet / react-leaflet (tuiles OpenStreetMap)
- Vitest pour les tests

## Sources de données (gratuites)

| Besoin | Source |
| --- | --- |
| Entreprises (SIRENE) | API Recherche d'entreprises, `recherche-entreprises.api.gouv.fr` (`/near_point`) |
| Recherche de villes (avec département, région, population) | API Géo, `geo.api.gouv.fr/communes` |
| Adresses | Géoplateforme IGN, `data.geopf.fr/geocodage` |
| Téléphone / site / horaires | OpenStreetMap via l'API Overpass (couverture partielle) |

## Démarrer

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + build de production
npm test           # tests unitaires
```

## Structure

```
src/
  api/          appels réseau (entreprises, geocode, overpass)
  components/   MapView, Sidebar, CompanyDetails
  hooks/        useCompanies (pagination, annulation)
  lib/          catégories NAF -> secteurs + couleurs
  types.ts      types partagés
```

## Recherche de lieux

- Autocomplétion avec antirebond, navigation clavier (↑ ↓ ↵ échap), surlignage insensible aux accents et recherches récentes.
- **Homonymes** : quand plusieurs villes portent exactement le nom tapé, un bandeau l'indique, chaque ville affiche son code de département, et Entrée ne choisit pas à ta place.
- Un code postal (5 chiffres) ou une adresse fonctionnent aussi.

## Animations de la carte

Vol animé vers le lieu, repère pulsant avec le nom de la ville, cercle de rayon animé, points qui apparaissent en cascade, halo sur l'entreprise sélectionnée, bandeau flottant avec le compteur. Tout est désactivé si le système demande de réduire les animations.

## Chargement des entreprises

- L'API renvoie 25 entreprises par page. Le chargement est automatique : jusqu'à **1 000 entreprises d'un coup** (40 pages, 4 en parallèle, sous la limite de 7 requêtes/s), avec une barre de progression et des points qui apparaissent au fil de l'eau.
- Si la zone en contient plus, une **fenêtre en bas à droite** l'explique et propose « Charger N de plus » (lot suivant) ou « Réduire le rayon ». L'API plafonne à 10 000 résultats par recherche.
- Chaque entreprise est placée à l'adresse de **son établissement dans la zone**, pas à celle de son siège social. Un filtre de distance écarte tout point hors du cercle (compté dans le statut).
- Les **entrepreneurs individuels** sont masqués par défaut (RGPD) et comptés à part dans le statut : ils représentent souvent un tiers des résultats.

## Notes

- Les entrepreneurs individuels sont masqués par défaut (RGPD) : pour du démarchage, respecte les règles CNIL (B2B, lien avec l'activité, opposition simple).
- La limite de l'API est d'environ 7 requêtes/s : le hook espace les appels.
- Idées suivantes : export CSV, suivi des contacts (localStorage), clusters, tuiles libres (OpenFreeMap).

## Légende, catégories et marqueurs

- **13 catégories** définies à un seul endroit : `src/lib/categories.ts` (nom, couleur, icône, sections NAF).
- **Palette** choisie pour être facilement différenciable (distance CIEDE2000 ≥ 15 entre deux couleurs, contraste ≥ 3:1 avec l'icône blanche) ; vérifiée par `src/lib/categories.test.ts`.
- **Marqueurs** : cercle coloré + icône blanche, générés en CSS par `src/lib/pinStyles.ts` à partir des mêmes données que la légende (`CategoryBadge`), donc couleurs et icônes sont identiques sur la carte, dans la légende, la liste et la fiche.
- **Légende** (`Legend.tsx`) : icône, nom, nombre d'entreprises ; un clic sur une ligne affiche/masque la catégorie (filtre). Repliable.
- La taille des marqueurs s'adapte au zoom ; en mode dense (> 400 points) les animations sont désactivées.

## Performance

- **Marqueurs sur un seul canvas** (`src/lib/pinCanvas.ts`, `components/PinLayer.tsx`) : toutes les entreprises sont affichées d'un coup, sans plafond, et la carte reste fluide avec des milliers de points. Les pastilles (cercle + icône) sont dessinées une fois par catégorie et par taille, puis copiées. Le survol affiche une info-bulle, le clic ouvre la fiche (seul le marqueur sélectionné est un élément HTML).
- **Liste latérale virtualisée** : seules les lignes visibles sont dans le DOM.
- Pas de flou (`backdrop-filter`) ni d'animation en boucle par-dessus la carte WebGL.

## Recherche unique : lieu, entreprise, SIRET

Une seule barre (`SearchBox`, hook `useSearch`) cherche tout, résultats groupés : **Entreprises**, **Villes**, **Adresses**.
- Un numéro de 9 chiffres (SIREN) ou 14 chiffres (SIRET), avec ou sans espaces, ne cherche que des entreprises (un SIRET désigne l'établissement précis, y compris fermé).
- Un nom cherche à la fois des lieux et des entreprises actives (API Recherche d'entreprises, `/search`, gratuite et sans clé).
- Choisir une entreprise : la carte vole jusqu'à elle et ouvre sa fiche, puis charge les entreprises voisines autour. Si l'API ne fournit pas d'adresse géolocalisée, un message l'indique (impossible de la placer).
- La cible dans la barre remplace l'ancien bouton « Ma position ».

## Entreprises à la même adresse

Les entreprises qui partagent exactement le même point (même immeuble, domiciliation…) sont regroupées en **un seul marqueur** avec une pastille de compteur (`src/lib/group.ts`). Au survol : « N entreprises à cette adresse » ; au clic : une fiche d'adresse liste toutes les entreprises, et un clic sur l'une d'elles ouvre sa fiche. Les compteurs de la légende et du bandeau comptent toujours les entreprises, pas les marqueurs.
