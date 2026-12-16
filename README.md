# entreprises-map

Une carte des entreprises autour d'un point, construite sur la base SIRENE. Au départ je voulais juste repérer les boîtes à démarcher près de chez moi. C'est devenu un petit SIG qui tourne dans le navigateur : zones d'étude, maillage, pôles d'activité, frise des créations, export en Lambert-93.

Il n'y a ni serveur ni clé d'API. Tout passe par des API publiques : Recherche d'entreprises, API Géo, Géoplateforme IGN, BODACC, URSSAF, INSEE et Overpass pour les téléphones et horaires quand OpenStreetMap les connaît.

Démo : https://protasymat.github.io/entreprises-map/

![Hexagones de 100 m sur les 8 244 établissements actifs dans un rayon de 500 m autour de Lyon 1er](docs/hexagones.webp)

## Le vrai problème : l'API ne renvoie pas les plus proches

`/near_point` renvoie 25 résultats par page, accepte 7 requêtes par seconde et s'arrête à 10 000 résultats. Le piège, c'est que ces 10 000 ne sont pas les plus proches du centre : ils sont pris un peu partout dans le cercle. En centre-ville, une recherche à 500 m dépasse le plafond, et on obtient une carte trouée sans aucun moyen de le voir.

J'ai donc découpé la zone en tuiles Web Mercator. Une tuile qui atteint le plafond est redécoupée, et les tuiles sont chargées en entier, du centre vers l'extérieur. Ce qui est affiché est donc exhaustif, et les secteurs pas encore chargés sont grisés. Toutes les requêtes passent par un cadenceur réglé à 6,25 par seconde (une 429 met tout en pause 1,5 s), et chaque page est gardée 24 h dans IndexedDB.

Sur Lyon 1er dans un rayon de 500 m, ça donne 185 secteurs : une dizaine de minutes au premier passage, quelques secondes ensuite.

Le code est dans `src/lib/tiles.ts`, `src/lib/loadPlan.ts`, `src/lib/paging.ts` et `src/hooks/useCompanies.ts`.

## Les analyses

Tout est calculé côté client et couvert par des tests dans `src/lib` :

- carte de chaleur par noyau quartique, avec un rayon en mètres pour qu'elle ne change pas avec le zoom ;
- hexagones calculés dans une projection équirectangulaire locale (moins de 1 % d'erreur à 50 km), avec trois indicateurs : effectif, densité et quotient de localisation ;
- agrégation par IRIS ;
- pôles d'activité avec DBSCAN sur un index en grille ;
- indice du plus proche voisin de Clark et Evans, avec son test z ;
- frise depuis 2000 : créations et fermetures, salariés, embauches et chômage sur le même axe.

Les mailles coupées par le bord de la zone m'ont demandé un traitement à part. Sans correction, leur densité est sous-estimée. J'estime donc la part de leur surface qui est dans la zone avec une grille de points, et je calcule la densité sur cette part seulement.

La conversion en Lambert-93 pour l'export est écrite à la main, sans proj4, et vérifiée au centimètre contre PROJ.

DBSCAN, le plus proche voisin et la grille de chaleur tournent dans un Web Worker, parce que la frise les relance à chaque année. Sur 50 000 points, les pôles se calculent en 90 ms. Il en fallait 430 avant que je passe l'index spatial en clés numériques et que je supprime les doublons dans la file d'expansion.

![Pôles d'activité détectés par DBSCAN, ε = 80 m](docs/poles.webp)

## Le reste

- Une seule barre de recherche pour une ville, une adresse, un nom ou un SIREN/SIRET. Un clic droit sur la carte marche aussi.
- Plusieurs zones possibles : cercle, isochrone IGN en voiture ou à pied, commune, IRIS, polygone dessiné ou GeoJSON importé (reprojeté s'il est en Lambert-93).
- Export en GeoJSON ou en CSV prêt pour Excel (séparateur `;` et BOM).
- Un lien partageable : tout l'état tient dans le `#` de l'URL.
- Un suivi des contacts (statut et note) gardé en `localStorage`, et les dernières annonces BODACC dans la fiche de chaque entreprise.
- Une comparaison de trois zones côte à côte.
- Un onglet Emploi : les métiers qui recrutent dans le bassin (enquête BMO), les embauches et le chômage du dernier trimestre, les salariés de la zone d'emploi et les employeurs autour du point. Chaque chiffre affiche sa période et son échelle, pour ne jamais faire passer une donnée départementale pour celle d'un quartier.

Les marqueurs sont dessinés sur un seul canvas, et la liste latérale est virtualisée. Plusieurs milliers de points restent fluides.

## Lancer le projet

```bash
npm install
npm run dev
npm test
npm run lint
npm run build
```

Le projet utilise Vite, React 18 et TypeScript. Leaflet gère la carte, MapLibre le fond vectoriel, et les tests passent par Vitest.

## Ce qui coince encore

- Charger une ville entière par l'API reste trop long. La bonne approche serait de partir du stock SIRENE géolocalisé de l'INSEE, de le découper en PMTiles et de le servir en statique. C'est la prochaine étape.
- Deux moteurs de carte cohabitent, Leaflet et MapLibre, reliés par un pont. Ça marche, mais c'est lourd, et je veux tout passer sur MapLibre.
- L'API ne donne pas la précision du géocodage. Les adresses de domiciliation forment donc des piles de points, que je regroupe sous un seul marqueur.
- La population n'est connue qu'à l'échelle de la commune, donc pas de ratio par habitant en dessous.

Les entrepreneurs individuels sont masqués par défaut. Si vous vous en servez pour prospecter, les règles de la CNIL s'appliquent.

Le détail du fonctionnement est dans [docs/fonctionnement.md](docs/fonctionnement.md).
