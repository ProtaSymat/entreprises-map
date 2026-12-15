# Fonctionnement détaillé

## Sources de données (gratuites)

| Besoin | Source |
| --- | --- |
| Entreprises (SIRENE) | API Recherche d'entreprises, `recherche-entreprises.api.gouv.fr` (`/near_point`) |
| Recherche de villes (avec département, région, population) | API Géo, `geo.api.gouv.fr/communes` |
| Adresses | Géoplateforme IGN, `data.geopf.fr/geocodage` |
| Téléphone / site / horaires | OpenStreetMap via l'API Overpass (couverture partielle) |
| Isochrones (voiture, piéton) | Géoplateforme IGN, `data.geopf.fr/navigation/isochrone` (Valhalla sur BD TOPO) |
| Contours de communes et arrondissements, population | API Géo, `geo.api.gouv.fr/communes?geometry=contour` |
| Contours IRIS | Géoplateforme IGN, WFS `STATISTICALUNITS.IRIS:contours_iris` |
| Plan IGN, photographies aériennes, cadastre | Géoplateforme IGN, WMTS `data.geopf.fr/wmts` |
| Annonces légales (procédures collectives, cessions…) | BODACC, `bodacc-datadila.opendatasoft.com` |

## Recherche de lieux

- Une ville est placée à sa **mairie** (champ `mairie` de l'API Géo), pas au centre géométrique de la commune : à Arles, ce centre tombe en Camargue, à 15 km du centre-ville.
- Le point de départ se **déplace à la souris** : la zone n'est rechargée qu'une fois, au lâcher, et garde son nom.

- Autocomplétion avec antirebond, navigation clavier (↑ ↓ ↵ échap), surlignage insensible aux accents et recherches récentes.
- **Homonymes** : quand plusieurs villes portent exactement le nom tapé, un bandeau l'indique, chaque ville affiche son code de département, et Entrée ne choisit pas à ta place.
- Un code postal (5 chiffres) ou une adresse fonctionnent aussi.

## Animations de la carte

Vol animé vers le lieu, repère pulsant avec le nom de la ville, cercle de rayon animé, points qui apparaissent en cascade, halo sur l'entreprise sélectionnée, bandeau flottant avec le compteur. Tout est désactivé si le système demande de réduire les animations.

## Chargement des entreprises

- L'API renvoie 25 entreprises par page, à 7 requêtes/s au plus. Toutes les requêtes passent par un **cadenceur** (`src/lib/paging.ts`) réglé à 6,25 requêtes/s, avec 6 requêtes en vol : le débit tient la limite au lieu d'attendre la plus lente d'un lot. Une réponse 429 suspend tous les départs 1,5 s.
- Le chargement est automatique jusqu'à **1 000 entreprises** (40 pages), puis une **fenêtre en bas à droite** propose « Charger 1 000 de plus », « Tout charger » (avec la durée estimée, et un bouton « Arrêter ») ou « Réduire le rayon ».
- **Zones denses** (`src/lib/loadPlan.ts`, `src/lib/tiles.ts`) : l'API s'arrête à 10 000 résultats par recherche, et ces 10 000 sont éparpillés dans tout le cercle (elle ne trie pas par distance). Au-delà, la zone est découpée en tuiles Web Mercator, redécoupées tant qu'elles atteignent le plafond. Une tuile à cheval sur la limite n'est redécoupée que si c'est moins cher, et un gros secteur l'est juste avant d'être chargé. Chaque secteur se charge **en entier, du centre vers l'extérieur** : ce qui est affiché est complet, les parties qui restent à charger sont grisées, et les statistiques signalent des données partielles.
- **« Ne charger que les catégories cochées »** : la seule réduction que l'API applique à la recherche par rayon (filtre par section NAF). Au centre de Paris, 1 km de rayon : environ 35 min pour tout charger, environ 1 min pour la seule restauration.
- L'API ne renvoie que 10 établissements par entreprise par défaut : on en demande 100, sinon les réseaux (La Poste, une mairie…) perdaient des points dans la zone. Elle ignore aussi le filtre d'état sur cette recherche : les entreprises fermées sont reçues de toute façon, et masquées à l'affichage.
- **Cache** (`src/lib/cache.ts`) : chaque page reçue est gardée 24 h dans IndexedDB. Revenir sur une zone ne refait aucune requête, et les pages en cache ne comptent pas dans le lot automatique de 1 000 : une zone dense déjà chargée en entier (Lyon 1er, 0,5 km, 185 secteurs) se réaffiche en quelques secondes.
- Chaque entreprise est placée à l'adresse de **son établissement dans la zone**, pas à celle de son siège social. Un filtre de distance écarte tout point hors du cercle (compté dans le statut).
- Les **entrepreneurs individuels** sont masqués par défaut (RGPD) et comptés à part dans le statut : ils représentent souvent un tiers des résultats.

## Légende, catégories et marqueurs

- **13 catégories** définies à un seul endroit : `src/lib/categories.ts` (nom, couleur, icône, sections NAF).
- **Palette** choisie pour être facilement différenciable (distance CIEDE2000 ≥ 15 entre deux couleurs, contraste ≥ 3:1 avec l'icône blanche) ; vérifiée par `src/lib/categories.test.ts`.
- **Marqueurs** : cercle coloré + icône blanche, générés en CSS par `src/lib/pinStyles.ts` à partir des mêmes données que la légende (`CategoryBadge`), donc couleurs et icônes sont identiques sur la carte, dans la légende, la liste et la fiche.
- **Catégories** (`CategoryDrawer.tsx`) : panneau glissant ouvert depuis la barre d'outils. Une ligne par catégorie (icône, nom, nombre), un clic affiche ou masque la catégorie, avec « Tout afficher » et « Tout masquer ». Échap le referme.
- La taille des marqueurs s'adapte au zoom ; en mode dense (> 400 points) les animations sont désactivées.

## Organisation du volet

Le volet de gauche garde en haut ce qui sert à tout : la recherche et la zone d'étude. En dessous, trois onglets, un seul visible à la fois :

- **Entreprises** : une ligne « Filtres » repliable, le choix entre toutes les entreprises et celles qu'on suit, une ligne de statut (le détail se déplie), puis la liste.
- **Analyse** : l'analyse spatiale, avec la comparaison de zones repliée en dessous.
- **Emploi** : qui recrute et qui emploie autour, voir plus bas.

Ce qui sert rarement sort du volet : le fond de carte est un tiroir ouvert depuis la barre d'outils de la carte, et l'export, l'import et le partage sont derrière l'icône à droite des onglets.

## Outils de la carte

Barre verticale en haut à gauche (`MapTools.tsx`), avec raccourcis clavier :

- **Se déplacer** (V) : mode par défaut.
- **Mesurer une distance** (D) : clics successifs, double-clic ou Entrée pour terminer, Retour arrière retire le dernier point, Échap efface. Distances géodésiques.
- **Mesurer une surface** (S) : surface sphérique et périmètre, en m², ha ou km².
- **Coordonnées** (C) : au survol, latitude et longitude près du curseur ; au clic, commune, code INSEE, code postal, WGS84 et Lambert-93, avec copie des coordonnées et « Étudier autour ».
- **Catégories**, **Couches** (fond de carte, cadastre, détails du plan), **Recentrer sur la zone**, **Plein écran**. Une échelle métrique est affichée en bas à gauche.

## Performance

- **Chargement** : MapLibre (plus d'1 Mo) est chargé à part, après l'interface (`React.lazy`), avec sa feuille de style. React, Leaflet et le code de l'application sont dans des fichiers séparés, mis en cache indépendamment. Au démarrage, 415 Ko de JS minifié (133 Ko compressés) au lieu de 1,47 Mo.

- **Marqueurs sur un seul canvas** (`src/lib/pinCanvas.ts`, `components/PinLayer.tsx`) : toutes les entreprises sont affichées d'un coup, sans plafond, et la carte reste fluide avec des milliers de points. Les pastilles (cercle + icône) sont dessinées une fois par catégorie et par taille, puis copiées. Le survol affiche une info-bulle, le clic ouvre la fiche (seul le marqueur sélectionné est un élément HTML).
- **Liste latérale virtualisée** : seules les lignes visibles sont dans le DOM.
- **Web Worker** (`src/workers/analysis.worker.ts`) : indice du plus proche voisin, pôles DBSCAN et grille de la carte de chaleur sont calculés hors du fil principal. Ils étaient recalculés à chaque pas de la frise. Sans Worker, le même code tourne sur place.
- **Algorithmes** : index spatial à clés numériques, file DBSCAN sans doublons, enveloppe calculée sur les sommets du contour. Sur 50 000 points, pôles en 92 ms au lieu de 430 ms, plus proche voisin en 111 ms au lieu de 173 ms.
- **Sans WebGL2**, le plan vectoriel est remplacé par le plan IGN raster au lieu de faire tomber l'application.
- Pas de flou (`backdrop-filter`) ni d'animation en boucle par-dessus la carte WebGL.

## Recherche unique : lieu, entreprise, SIRET

Une seule barre (`SearchBox`, hook `useSearch`) cherche tout, résultats groupés : **Entreprises**, **Villes**, **Adresses**.
- Un numéro de 9 chiffres (SIREN) ou 14 chiffres (SIRET), avec ou sans espaces, ne cherche que des entreprises (un SIRET désigne l'établissement précis, y compris fermé).
- Un nom cherche à la fois des lieux et des entreprises actives (API Recherche d'entreprises, `/search`, gratuite et sans clé).
- Choisir une entreprise : la carte vole jusqu'à elle et ouvre sa fiche, puis charge les entreprises voisines autour. Si l'API ne fournit pas d'adresse géolocalisée, un message l'indique (impossible de la placer).
- La cible dans la barre remplace l'ancien bouton « Ma position ».

## Entreprises à la même adresse

Les entreprises qui partagent exactement le même point (même immeuble, domiciliation…) sont regroupées en **un seul marqueur** avec une pastille de compteur (`src/lib/group.ts`). Au survol : « N entreprises à cette adresse » ; au clic : une fiche d'adresse liste toutes les entreprises, et un clic sur l'une d'elles ouvre sa fiche. Les compteurs de la légende et du bandeau comptent toujours les entreprises, pas les marqueurs.

## Entreprises fermées

Toutes les entreprises de la zone sont chargées, fermées comprises. La case « Masquer les entreprises fermées » (cochée par défaut) ne fait que filtrer l'affichage : aucune nouvelle requête. Les fermées affichées sont estompées sur la carte, avec « fermée » dans la liste et « Fermée définitivement » dans leur fiche.

## Géomatique

### Zones d'étude

Onglets sous la barre de recherche. Le point de départ vient de la recherche, ou d'un **clic droit sur la carte**.

| Zone | Principe |
| --- | --- |
| Rayon | Cercle de 0,2 à 5 km autour du point. |
| Trajet | Isochrone IGN : surface atteignable en 2 à 20 min en voiture, ou 2 à 30 min à pied. |
| Commune | Commune qui contient le point, avec sa population ; arrondissement municipal à Paris, Lyon et Marseille. |
| IRIS | Îlot statistique INSEE (environ 2 000 habitants) qui contient le point. |
| Dessin | Polygone tracé sur la carte : clic pour les sommets ; double-clic ou Entrée pour finir ; Retour arrière pour retirer un sommet ; Échap pour abandonner. |
| Fichier | Surface d'une couche GeoJSON importée. |

L'API ne cherche que dans un cercle. Pour une zone quelconque, on l'interroge sur le cercle qui englobe la zone, puis on ne garde que les établissements situés dans le polygone (test du point dans le polygone, trous et multipolygones compris). L'API refuse les rayons de plus de 50 km : au-delà, la zone est signalée comme partiellement couverte.

### Analyses (`src/lib`, testées)

- **Carte de chaleur** : estimation de densité par noyau, avec un noyau quartique. Le rayon est fixé en mètres, donc indépendant du zoom. La légende donne la densité maximale de la vue en établissements par km².
- **Maillage hexagonal** : les hexagones sont calculés dans une projection métrique locale (équirectangulaire centrée sur la zone, erreur inférieure à 1 % à 50 km). Toutes les mailles ont ainsi la même surface. La taille est automatique (environ 150 mailles) ou choisie de 100 m à 2 km.
- **IRIS** : agrégation par îlot INSEE.
- **Indicateurs** (mailles ou IRIS) :
  - nombre d'établissements ;
  - densité par km² ;
  - **quotient de localisation** d'un secteur : sa part dans l'unité divisée par sa part dans la zone. Classes fixes symétriques autour de 1 ; non calculé sous 5 établissements.
- **Effet de bord** : pour chaque unité coupée par la zone, on estime la part de sa surface à l'intérieur avec une grille de points. La densité est calculée sur cette partie seulement, et le contour de l'unité est en pointillés.
- **Discrétisation** en 5 classes : quantiles, seuils naturels de Jenks (algorithme de Fisher) ou intervalles égaux.
- **Pôles d'activité** : DBSCAN avec un index par grille. On règle la distance de voisinage ε et l'effectif minimal. Chaque pôle a une enveloppe, un effectif, une surface et un secteur dominant.
- **Statistiques de la zone** :
  - surface géodésique ;
  - densité ;
  - établissements pour 1 000 habitants (zones communales) ;
  - **indice du plus proche voisin** de Clark et Evans, avec un test z, calculé sur les adresses distinctes.
- **Palettes** : séquentielle bleue pour les grandeurs, divergente bleu ↔ rouge à milieu gris pour le quotient de localisation.

### Dynamique temporelle

La frise en bas de la carte partage un même axe, de 2000 à aujourd'hui, entre quatre vues :

- **Établissements** : créations (au-dessus de l'axe) et fermetures (en dessous) par année dans la zone. Choisir une année, ou lancer la lecture, affiche les établissements **actifs au 31 décembre** de cette année. L'année en cours est grisée, puisqu'elle n'est pas finie.
- **Salariés**, **Embauches** et **Chômage** : les séries trimestrielles de l'onglet Emploi, chargées seulement quand on ouvre la vue.

Chaque vue a son tableau. Le curseur d'année reste visible d'une vue à l'autre, pour lire au même moment l'évolution des établissements et celle du marché du travail.

L'historique des établissements est reconstitué à partir du répertoire actuel. Le répertoire garde mal les établissements fermés depuis longtemps : sur un échantillon lyonnais, aucune fermeture n'est datée d'avant 1990, et les années 2000 en comptent deux fois moins que les années 2010. La frise commence donc en 2000, avec un avertissement. La date du 1er janvier 1900, utilisée par SIRENE quand la vraie date est inconnue, est traitée comme absente.

### Échanges avec un SIG

- **Export GeoJSON** (RFC 7946, WGS84) des établissements filtrés, avec leurs attributs SIRENE et leurs coordonnées **Lambert-93** (EPSG:2154). Ces coordonnées sont calculées par `src/lib/projection.ts` et vérifiées au centimètre contre PROJ. Elles sont laissées vides outre-mer.
- **Export CSV** pour Excel : séparateur `;`, BOM UTF-8, coordonnées WGS84 et Lambert-93.
- **Export de la zone d'étude** et de la **couche d'analyse** (mailles, IRIS ou pôles, avec leurs indicateurs) en GeoJSON.
- **Import GeoJSON** par glisser-déposer. Les fichiers en Lambert-93, déclarés comme tels (membre `crs`) ou reconnus à leurs coordonnées en mètres, sont reprojetés. Les attributs s'affichent au clic, et les surfaces peuvent servir de zone d'étude.
- **Fonds de carte** : plan vectoriel OpenFreeMap, Plan IGN, photographies aériennes IGN. Les parcelles cadastrales peuvent être superposées.
- **Lien partageable** : zone, analyse, paramètres, fond, année et catégories masquées sont dans le fragment `#` de l'URL. Rien n'est envoyé à un serveur. Une zone importée ne tient pas dans un lien : le lien reprend alors le point de départ.

### Limites connues

- L'API plafonne à 10 000 résultats par recherche et à 7 requêtes/s. Le découpage garantit des secteurs complets, mais une zone très dense reste longue à charger en entier : le cercle interrogé déborde de chaque tuile (environ deux fois plus de résultats reçus que nécessaire), et une adresse de domiciliation peut à elle seule dépasser le plafond. Pour une ville entière, seul le fichier SIRENE géolocalisé de l'INSEE (chargé dans une base) est réaliste.
- L'API ne fournit pas la précision du géocodage. Plusieurs établissements domiciliés à la même adresse forment des empilements (regroupés sur un seul marqueur).
- La normalisation par habitant n'existe que pour les communes. Les populations carroyées (Filosofi) ne sont pas accessibles par une API.

## Suivi des contacts

Dans la fiche d'une entreprise, un statut (à contacter, contacté, rendez-vous, client, pas intéressé) et une note. Tout reste dans le `localStorage` du navigateur, synchronisé entre onglets. Dans l'onglet Entreprises, la vue « Suivies » liste les entreprises suivies, filtrables par statut, et les exporte en CSV. Une pastille rappelle le statut dans la liste latérale.

La fiche affiche aussi les cinq dernières annonces BODACC de l'entreprise et signale une procédure collective. Rien n'est demandé pour un entrepreneur individuel.

## Comparer des zones

« Garder cette zone pour comparer » mémorise le profil de la zone (jusqu'à trois) : effectif, surface, densité, établissements pour 1 000 habitants, part des établissements créés depuis 5 ans et répartition par secteur. Le tableau les met côte à côte avec la zone actuelle, valeur la plus haute en gras. Une zone chargée partiellement est signalée.

## Emploi

L'onglet Emploi privilégie la donnée la plus récente, puis descend vers des échelles plus fines quand elles existent. Chaque chiffre affiche sa période et son échelle.

| Section | Source | Échelle | Fraîcheur |
| --- | --- | --- | --- |
| Recrutements prévus | France Travail, enquête Besoins en main-d'œuvre | bassin d'emploi | annuelle, publiée au printemps |
| Embauches | URSSAF, déclarations préalables à l'embauche (privé hors intérim, CVS) | département | trimestrielle, T+60 jours |
| Chômage | INSEE, taux localisés au sens du BIT (BDM, CVS) | département et France métropolitaine | trimestrielle |
| Chômage, recensement | INSEE, recensement (API Melodi) | commune, zone d'emploi, France | millésime à 5 ans d'écart |
| Salariés du privé | URSSAF, séries trimestrielles (CVS, intérim compris) | zone d'emploi | trimestrielle, T+80 jours |
| Salariés par secteur | URSSAF, effectifs au 31/12 par commune et code APE | commune au centre de la zone | annuelle, fin d'année + 150 jours |
| Employeurs dans la zone | SIRENE (caractère employeur, tranche d'effectif) | zone d'étude | quotidienne |

- Les séries URSSAF et INSEE sont lues en direct, sans clé : la dernière année ou le dernier trimestre publié s'affiche dès sa sortie. Les réponses sont gardées en mémoire par commune.
- La BMO est un fichier statique. `scripts/build_bmo.py` croise le fichier open data de l'enquête et le référentiel commune → bassin publié avec la méthodologie, et écrit un JSON par département dans `public/data/bmo-2026/` (25 Ko au plus). Chaque nouvelle édition demande de relancer le script avec les deux fichiers de l'année et de changer `BMO_YEAR` dans `src/api/labour.ts`. Une commune absente du référentiel retombe sur le total du département.
- La BMO remplace par `*` les effectifs couverts par le secret statistique. Ils ne sont pas comptés : les totaux sont des minimums, et le nombre de métiers masqués est affiché.
- Le taux du recensement (déclaratif, 15 à 64 ans) est plus élevé que le taux BIT. Les deux sont présentés dans des tableaux séparés pour ne pas les comparer entre eux.
- La tranche d'effectif manque pour environ deux tiers des établissements. L'outil n'en tire donc pas de nombre de salariés : il compte les employeurs et donne la taille quand elle est connue, avec sa part de couverture.

## RGPD

Les entrepreneurs individuels sont masqués par défaut. Pour du démarchage, respecte les règles CNIL : B2B, lien avec l'activité, opposition simple.
