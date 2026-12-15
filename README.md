# Entreprises autour de moi

Carte des établissements SIRENE autour d'une adresse, avec les outils d'un SIG : zones d'étude, carte de chaleur, maillage, pôles d'activité, frise des créations et export Lambert-93. Tout tourne dans le navigateur, sans serveur ni clé d'API.

**Démo : [protasymat.github.io/entreprises-map](https://protasymat.github.io/entreprises-map/)**

![Maillage hexagonal des 8 244 établissements actifs dans 500 m autour de Lyon 1er](docs/hexagones.webp)

## Ce qu'on peut faire

- Chercher une ville, une adresse, un nom d'entreprise ou un SIRET, ou faire un clic droit sur la carte.
- Étudier un cercle, un temps de trajet (isochrone IGN), une commune, un IRIS, un polygone dessiné ou un GeoJSON importé.
- Lire la zone : carte de chaleur, hexagones ou IRIS (effectif, densité, quotient de localisation), pôles DBSCAN, indice de Clark et Evans.
- Remonter le temps : la frise montre créations et fermetures depuis 1980, et la carte peut afficher les établissements actifs à une date.
- Comparer jusqu'à trois zones côte à côte.
- Suivre des entreprises (statut, note), voir leurs annonces BODACC, exporter en CSV ou GeoJSON.

![Pôles d'activité détectés par DBSCAN](docs/poles.webp)

## Trois problèmes intéressants

**L'API plafonne à 10 000 résultats et ne trie pas par distance.** Au-delà, les 10 000 résultats renvoyés sont éparpillés dans tout le cercle. La zone est donc découpée en tuiles Web Mercator, redécoupées tant qu'elles atteignent le plafond, puis chargées en entier du centre vers l'extérieur : ce qui est affiché est complet, le reste est grisé. Un cadenceur tient la limite de 7 requêtes/s, et chaque page reçue est gardée 24 h dans IndexedDB. Dans 500 m autour de Lyon 1er (185 secteurs), le premier chargement complet prend une dizaine de minutes, le suivant quelques secondes.

**De la géomatique dans le navigateur.** La projection Lambert-93 est vérifiée au centimètre contre PROJ, les hexagones sont calculés dans une projection locale à surfaces égales, et la densité des unités coupées par la zone est corrigée de leur surface intérieure. Les calculs lourds (DBSCAN, plus proche voisin, densité par noyau) tournent dans un Web Worker. Sur 50 000 points, les pôles prennent 92 ms au lieu de 430 ms avant optimisation.

**Des milliers de marqueurs sans ralentir.** Les marqueurs sont dessinés sur un seul canvas à partir de pastilles préparées une fois par catégorie, la liste latérale est virtualisée, et MapLibre (1 Mo) est chargé après l'interface.

## Lancer

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 134 tests (géométrie, projections, tuilage, analyses, cache)
npm run build
```

Stack : React 18, TypeScript, Vite, Leaflet et MapLibre, Vitest.

## Limites

- Une ville entière reste trop longue à charger par l'API. Le fichier SIRENE géolocalisé de l'INSEE, prétraité, serait la vraie solution.
- L'API ne donne pas la précision du géocodage : les adresses de domiciliation forment des empilements, regroupés sur un seul marqueur.
- La normalisation par habitant n'existe que pour les communes.

Le fonctionnement détaillé (sources, chargement, analyses, échanges SIG) est décrit dans [docs/fonctionnement.md](docs/fonctionnement.md).

Données : API Recherche d'entreprises (SIRENE), API Géo, Géoplateforme IGN, BODACC, OpenStreetMap. Les entrepreneurs individuels sont masqués par défaut ; pour du démarchage, respecte les règles CNIL.
