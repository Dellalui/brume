# Prototype de feuillage par cartes alpha

## Portée
Le rendu visible remplace les icosaèdres et cônes opaques par des cartes croisées découpées par alpha, inspirées du principe documenté par EZ-Tree. Le graphe de croissance, les ancres, les masques de plantation, les racines et les ombres simplifiées restent inchangés. Les textures sont générées par Brume en mémoire : aucun asset ou module tiers n'est redistribué, aucun CDN, aucune dépendance supplémentaire.

- Atlas partagés : chêne, feuillu générique, feuilles fines, saule, aiguilles.
- LOD haut : deux cartes croisées par placement, au plus 2 688 triangles par arbre (48 amas x 14 placements x 4 triangles).
- LOD bas : un plan sur deux placements du même motif déterministe, au plus 672 triangles.
- Le rendu ne déborde pas des volumes locaux précédemment validés.
- Les cartes ne projettent pas individuellement d'ombre ; le proxy existant est conservé.
- Les pixels transparents ne sélectionnent pas l'arbre lors du raycast.
- Limite : les anciennes ancres peuvent rester clairsemées ; l'atelier 2D conserve son aperçu schématique. Pas de vent ni de nouvel étalement de couronne dans ce prototype.

## Références
- EZ-Tree : https://github.com/dgreenheck/ez-tree (MIT, principe des cartes croisées et LOD). L'API génère son propre squelette ; intégration du paquet complet écartée pour conserver les dégâts et l'adaptation de Brume.
- THREE.Terrain : https://github.com/IceCreamYou/THREE.Terrain (module herbe, instancing, vent et LOD). L'intégration au terrain destructible de Brume reste à faire.
- Vegetation : https://github.com/yomotsu/vegetation (LOD, végétation basse, données procédurales).

## Validation avant fusion
Exécuter npm test et npm run release. Comparer chêne, bouleau, saule, sapin, épicéa, pin sylvestre et cyprès en vue tactique et perspective, en variant les graines et la distance. Vérifier la destruction de branches, la plantation près d'un mur, les ombres et la sélection à travers les découpes. Mesurer draw calls, triangles, temps CPU/GPU et coût d'overdraw dans une forêt sur la même machine, à résolution identique. L'aspect visuel et les FPS ne sont pas garantis sans mesures navigateur.

## Étape herbe (hors prototype)
Réutiliser le maillage et l'animation de brins de THREE.Terrain, mais laisser le moteur de chunks de Brume choisir les surfaces végétales exposées. Employer des lots instanciés par chunk et niveau, invalider localement les lots lors des modifications, exclure les ombres individuelles. Tester en particulier les surfaces sous surplomb, la destruction de blocs, le chargement/déchargement de chunks et la vue tactique.
