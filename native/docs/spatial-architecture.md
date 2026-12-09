# Architecture spatiale native — mondes étendus et planètes

Statut : exigence produit explicite (création de planètes), proposition technique à valider. Branche exclusive `rust-native-no-merge`, 2026-12-09. Ne pas fusionner vers main. Ce document ne décrit pas des fonctions déjà implémentées.

## 1. Pourquoi préparer maintenant

La prairie V0.1.1 est une grille X/Z horizontale de 262144 unités, avec indices de chunks i32, position globale f64 et rendu local f32. Elle ne représente pas une planète. Une grille infinie et une grille sphérique ont des topologies, voisins et directions verticales différents. L'édition, la génération, les collisions, les portails et les sauvegardes doivent dépendre de contrats spatiaux, pas supposer que Y est partout le haut ni que deux voisins sont toujours sur la même grille.

Objectif : maintenir les cartes planes et ajouter la possibilité pour le MJ de créer une planète sphérique de rayon configurable. Exploration continue de la surface ; transition surface/espace, astres mobiles et système multi-planètes sont des extensions proposées dont le périmètre reste à valider.

## 2. Contrats de coordonnées proposés

- Identifiant stable de monde ou corps céleste, référentiel explicite et topologie versionnée : plane, sphérique. Les dimensions et portails conservent leur identité.
- Monde plat : paire d'indices signés i64 et positions locales f64 normalisées dans le chunk (taille logique 16 unités). Ne pas reconstruire une position globale f64 à chaque calcul.
- Planète : identifiant de planète, face parmi six, coordonnées de grille entières dans une face à résolution déterminée par le rayon, fraction locale f64, altitude radiale. Les unités projetées ne correspondent pas nécessairement à des mètres constants.
- Calcul des différences et des produits avec arithmétique vérifiée ou intermédiaires i128 si nécessaire. Définir les bornes, la normalisation euclidienne des coordonnées négatives, l'échec explicite aux limites et les règles de conversion de repère.
- Le GPU reçoit des positions f32 locales après transformation en précision suffisante. À proximité du sol, repère tangent local ; la verticale dépend de la direction radiale. L'origine flottante utilise une hystérésis, sans modifier la position logique.
- Une future scène spatiale peut employer des secteurs XYZ entiers et un décalage local ; une planète a alors son propre référentiel orienté. Ne jamais utiliser un seul vecteur f64 exprimé en mètres pour tous les systèmes stellaires.
- Formats réseau/sauvegarde : versionner, encoder les entiers au-delà de la précision JSON/JavaScript sous forme de chaînes décimales ou format binaire documenté ; conserver les anciennes cartes planes avec migration testée. Ne pas ouvrir ou modifier des campagnes Web tant que les contrats ne sont pas validés.

Avec des indices de chunks i64 signés et 16 m par chunk, la portée théorique est d'environ 1,48e20 m depuis l'origine sur chaque axe (environ 15600 années-lumière), sous réserve de ne pas convertir ces coordonnées globales en flottants ni déborder en arithmétique. Ce n'est pas une taille réellement validée. i128 n'est pas nécessaire pour représenter la surface d'une planète et peut rester un outil de calcul intermédiaire.

## 3. Topologie et rendu planétaire proposés

Comparer les projections cube-sphère, dont QSC (égale aire), et une projection normalisée simple avant de choisir. Six faces quadrangulaires avec quadtree indépendant sont une piste adaptée aux chunks horizontaux existants. Chaque identifiant de cellule doit avoir une représentation canonique ; les voisinages aux arêtes et aux huit coins doivent spécifier rotation et orientation, y compris les diagonales et les éditions qui franchissent une face.

Séparer les chunks logiques stables (données, sauvegardes, règles) des secteurs de rendu adaptatifs (LOD et culling). Les secteurs de rendu peuvent subdiviser/fusionner par erreur géométrique projetée, distance, relief, éditions et budget. Générer les sommets aux positions sphériques, pas en affichant six plans indépendants. Les bords entre niveaux et faces partagent des échantillons déterministes ; tester la méthode de raccord retenue. Éviter la couture de projection UV ou de biome : fonctions de terrain cohérentes en coordonnées sphériques 3D ou voisinage canonique, graine et version du générateur stables.

Le mode groupé à deux triangles reste valable pour une prairie réellement plane. Sur une sphère, un grand secteur nécessite une tessellation suffisante pour l'erreur de courbure. Une planète à l'échelle terrestre (rayon illustratif 6371 km) présente environ 510 millions de km², soit environ 2e12 équivalents de surfaces de 16×16 m. Ce n'est pas le nombre exact de tuiles d'une projection cube-sphère. Ne jamais préallouer la surface : génération à la demande, cache borné, stockage clairsemé des modifications, culling par frustum et horizon et budgets globaux de LOD.

La construction voxel, la destruction, les grottes et la gravité demandent une validation distincte. Un heightfield sphérique seul ne permet pas de représenter les cavités ou surplombs ; envisager des colonnes radiales clairsemées avec données volumétriques locales, et une convention géométrique claire aux frontières. La gravité et les règles de jeu doivent être configurables, sans imposer une simulation astronomique réaliste.

## 4. Séquence de travail

N01.2 : noyau spatial indépendant du renderer, limites et contrats, conversion de repères et tests de parité de la prairie. Préserver les modes actuels et leurs diagnostics.

N01.3 : petite sphère expérimentale texturée, caméra, passage des six faces, niveau de détail adaptatif, gravité radiale de référence. Mesurer les transitions et la continuité ; ce prototype ne constitue pas une planète de campagne complète.

N02 et suivants : intégrer les outils existants sur les contrats validés. N10 : création, personnalisation et utilisation de planètes en campagne ; validation complète. Les extensions vers l'espace restent séparées du premier prototype.

## 5. Recette et critères non négociables

- Tests purs déterministes des coordonnées, valeurs limites, conversions, voisinages de faces, coins, distances locales, normalisation et absence de débordements ; tests de parité du plan existant.
- Test de fermeture des six faces, trajectoires aller-retour franchissant tous les types d'arêtes, coins et pôles ; continuité du terrain, des textures, des normales et de la verticale.
- Tests graphiques LOD : aucune fissure, disparition de sol, oscillation de subdivision, saut d'origine ou tremblement perceptible ; changements de rayon, altitude, vitesse et charge.
- Tests de stress reproductibles : tours complets, trajectoires rapides, caméra près du sol et haute altitude, franchissements, changements de monde, retour sur zones déjà visitées ; cinq charges et export des traces.
- Performance : FPS, 1%/0,1% low, percentiles des temps d'image, CPU/GPU, mémoire et nombre de chunks/secteurs/triangles ; même matériel et scénario, pas d'objectif de FPS présenté comme atteint sans mesure. Mémoire bornée par les régions actives, pas par la surface totale.
- Lorsque disponibles : tests d'édition traversant les faces, sauvegarde/restauration, migration, collisions, multijoueur, permissions et portails. La parité Web des cartes planes reste obligatoire.

## 6. Décisions encore ouvertes

Projection précise, rayon minimal/maximal, définition de la grille logique sur sphère, métrique des blocs, format de coordonnées et de migration, gravité et contrôle de caméra, hauteur et profondeur exploitables, transition espace, architecture de référentiels multiples. Ne pas imposer ces choix à la campagne avant essais et validation.

Référence technique : [PROJ — Quadrilateralized Spherical Cube](https://proj.org/en/stable/operations/projections/qsc.html), qui décrit notamment la projection de la sphère sur six faces et leur subdivision quadtree ; [Godot — Large world coordinates](https://docs.godotengine.org/en/stable/tutorials/physics/large_world_coordinates.html), pour les limites de précision et les compromis du rendu à grande échelle. Ces références éclairent les choix, sans imposer ces moteurs ou bibliothèques à Brume.
