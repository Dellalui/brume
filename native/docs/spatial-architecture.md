# Architecture spatiale native — mondes étendus et planètes

Statut : exigence produit explicite (création de planètes) et direction voxel hybride approuvée ; contrats à valider. Branche exclusive `rust-native-no-merge`, 2026-12-09. Ne pas fusionner vers main. Voir [prototype V0.2.0](hybrid-planets.md) pour le périmètre réellement codé ; les objectifs de long terme ne sont pas des capacités validées.

## 1. Pourquoi préparer maintenant

La prairie V0.1.1 est une grille X/Z horizontale de 262144 unités, avec indices de chunks i32, position globale f64 et rendu local f32. Elle ne représente pas une planète. Une grille infinie et une grille sphérique ont des topologies, voisins et directions verticales différents. L'édition, la génération, les collisions, les portails et les sauvegardes doivent dépendre de contrats spatiaux, pas supposer que Y est partout le haut ni que deux voisins sont toujours sur la même grille.

Objectif : maintenir les cartes planes et ajouter la possibilité pour le MJ de créer une planète sphérique de rayon configurable. Exploration continue de la surface ; transition surface/espace, astres mobiles et système multi-planètes sont des extensions proposées dont le périmètre reste à valider.

## 2. Contrats de coordonnées proposés

- Identifiant stable de monde ou corps céleste, référentiel explicite et topologie versionnée : plane, sphérique. Les dimensions et portails conservent leur identité.
- Monde plat : paire d'indices signés i64 et positions locales f64 normalisées dans le chunk (taille logique 16 unités). Ne pas reconstruire une position globale f64 à chaque calcul.
- Planète : identifiant de planète, grille cartésienne XYZ signée dans le repère du corps, cellules cubiques de taille constante, coordonnées entières et fraction locale f64, altitude et verticale dérivées radialement. Aucun rétrécissement vers le centre. La V0.2.0 utilise des indices de chunks i64 locaux et un rayon limité à 128, sans prétendre avoir résolu les repères astronomiques.
- Calcul des différences et des produits avec arithmétique vérifiée ou intermédiaires i128 si nécessaire. Définir les bornes, la normalisation euclidienne des coordonnées négatives, l'échec explicite aux limites et les règles de conversion de repère.
- Le GPU reçoit des positions f32 locales après transformation en précision suffisante. À proximité du sol, repère tangent local ; la verticale dépend de la direction radiale. L'origine flottante utilise une hystérésis, sans modifier la position logique.
- Une future scène spatiale peut employer des secteurs XYZ entiers et un décalage local ; une planète a alors son propre référentiel orienté. Ne jamais utiliser un seul vecteur f64 exprimé en mètres pour tous les systèmes stellaires.
- Formats réseau/sauvegarde : versionner, encoder les entiers au-delà de la précision JSON/JavaScript sous forme de chaînes décimales ou format binaire documenté ; conserver les anciennes cartes planes avec migration testée. Ne pas ouvrir ou modifier des campagnes Web tant que les contrats ne sont pas validés.

Avec des indices de chunks i64 signés et 16 m par chunk, la portée théorique est d'environ 1,48e20 m depuis l'origine sur chaque axe (environ 15600 années-lumière), sous réserve de ne pas convertir ces coordonnées globales en flottants ni déborder en arithmétique. Ce n'est pas une taille réellement validée. i128 n'est pas nécessaire pour représenter la surface d'une planète et peut rester un outil de calcul intermédiaire.

## 3. Topologie et rendu planétaire retenus

Décision utilisateur du 9 décembre : abandonner la projection cube-sphère comme topologie de matière. Elle était une piste de rendu de surface, mais déforme les volumes radiaux en profondeur. La matière utilisera une grille cubique XYZ de pas constant, et les cellules traversées par la limite pourront recevoir des coupes et facettes. Les cellules intérieures restent implicites à l'état naturel ; les futures éditions matérialiseront seulement les régions modifiées. Les blocs ne deviennent pas plus petits vers le centre.

La V0.2.0 utilise une classification octree pleine/vide/frontière et une triangulation de surface à mi-arête sur des tétraèdres cohérents. Le rayon fini fixe la matière ; l'espace autour ne reçoit aucun chunk de terrain. Les frontières de chunks ne sont pas des frontières de monde. La surface peut être parcourue sans singularité de pôle. Les facettes ne sont pas lissées. Le rendu de la prairie reste indépendant.

Séparer les chunks logiques stables (données, sauvegardes, règles) des secteurs de rendu adaptatifs. L'octree actuel s'arrête aux chunks frontière de 16 unités et ne fait pas encore de LOD. Le futur rendu devra subdiviser/fusionner selon l'erreur géométrique, la distance, les modifications et les budgets ; mesurer les raccords entre résolutions, le culling et les changements de repère. Ne jamais allouer toute la surface détaillée d'une grande planète ni son volume. La planète expérimentale R128 comporte déjà environ 1,85 million de triangles avec la méthode initiale ; indexation et LOD sont nécessaires avant un changement d'échelle important.

La construction, la destruction, les grottes et la gravité des objets demandent leur propre validation. La forme exacte et les collisions des cellules partielles, les matériaux internes, le format de stockage et les migrations restent à définir. Le prototype limite le vol à une enveloppe extérieure conservatrice ; le champ de gravité intérieur n'autorise pas encore l'exploration souterraine.

## 4. Séquence de travail

N01.2 : noyau spatial indépendant du renderer, limites et contrats, conversion de repères et tests de parité de la prairie. Préserver les modes actuels et leurs diagnostics.

N01.3 : trois petites sphères expérimentales à facettes, grille cubique constante, vol radial et gravité de référence. V0.2.0 est le premier prototype. N01.4 : LOD adaptatif et streaming de surface, mémoire bornée et raccords. Mesurer les transitions et la continuité ; ce prototype ne constitue pas une planète de campagne complète.

N02 et suivants : intégrer les outils existants sur les contrats validés. N10 : création, personnalisation et utilisation de planètes en campagne ; validation complète. Les extensions vers l'espace restent séparées du premier prototype.

## 5. Recette et critères non négociables

- Tests purs déterministes des coordonnées, valeurs limites, conversions, voisinages cartésiens de chunks, coins, distances locales, normalisation et absence de débordements ; tests de parité du plan existant.
- Test de fermeture de la surface polygonale, trajectoires aller-retour franchissant les frontières de chunks et les pôles ; continuité géométrique, textures et verticale. Les ruptures de normales entre facettes sont intentionnelles.
- Tests graphiques LOD : aucune fissure, disparition de sol, oscillation de subdivision, saut d'origine ou tremblement perceptible ; changements de rayon, altitude, vitesse et charge.
- Tests de stress reproductibles : tours complets, trajectoires rapides, caméra près du sol et haute altitude, franchissements, changements de monde, retour sur zones déjà visitées ; cinq charges et export des traces.
- Performance : FPS, 1%/0,1% low, percentiles des temps d'image, CPU/GPU, mémoire et nombre de chunks/secteurs/triangles ; même matériel et scénario, pas d'objectif de FPS présenté comme atteint sans mesure. Mémoire bornée par les régions actives, pas par la surface totale.
- Lorsque disponibles : tests d'édition traversant les chunks, sauvegarde/restauration, migration, collisions, multijoueur, permissions et portails. La parité Web des cartes planes reste obligatoire.

## 6. Décisions encore ouvertes

Rayons au-delà du prototype, formes et matériaux des blocs partiels, format de coordonnées et de migration, collisions, gravité des objets, profondeur exploitable, LOD, architecture de référentiels multiples. Ne pas imposer ces choix à la campagne avant essais et validation.

Références antérieures : la [projection QSC](https://proj.org/en/stable/operations/projections/qsc.html) reste une alternative de représentation de surface, mais pas la topologie de matière retenue ; [Large world coordinates](https://docs.godotengine.org/en/stable/tutorials/physics/large_world_coordinates.html) reste une référence pour les compromis de précision.

### V0.2.1

La classification cartésienne est conservée. Le prototype remplace les coupes uniformes à mi-arête par des coupes interpolées selon le champ signé, et la projection UV dominante par un matériau triplanaire continu. Voir la révision du [prototype](hybrid-planets.md). Aucune transformation radiale des cellules ; le futur catalogue des formes constructibles reste à définir.

### V0.3.0

Le référentiel du corps reste stable, avec rotation relative du Soleil et de la Lune. La planète suit un champ oblate cartésien, pas un étirement de maillage. Voir [contrat astronomique](astronomy.md). Distances graphiques des astres compressées ; aucune navigation interplanétaire ni extension des coordonnées globales n'est validée.

### V0.3.1

Les phases héliocentriques f64 sont séparées du repère du corps. Le rendu soustrait la translation de la Terre mais conserve la rotation réelle de son parent de scène ; les données voxel et le shader travaillent dans le repère du corps. Les positions des astres et leurs rayons sont indépendants de la caméra et suivent les ratios astronomiques, sans déplacement de décor. Les petites cartes ne représentent pas une vraie Terre à résolution métrique. Le mode spatial H est un repère non tournant centré sur le corps, pas une intégration orbitale de la caméra. Voir [astronomie](astronomy.md).
