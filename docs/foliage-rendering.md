# Feuillage des arbres : cartes alpha et couronnes par essence

## Périmètre
Le rendu visible remplace les icosaèdres et cônes opaques par des cartes croisées découpées par alpha, inspirées du principe documenté par EZ-Tree. Le graphe de croissance, les racines, les collisions du bois, la destruction des branches et les ombres simplifiées restent séparés du rendu. Les textures sont générées par Brume en mémoire : aucun asset ou module tiers n'est redistribué, aucun CDN, aucune dépendance supplémentaire. Herbe et vent hors périmètre.

## Couronnes
- Nouvelles plantations : marqueur `foliageLayout: 2`, ancres distribuées le long des branches, exclusion des segments de tronc nus, couverture spatiale priorisée. Sapin et épicéa ont des étages plus bas, le cèdre des plateaux, le cyprès une forme colonnaire, le pin sylvestre un houppier haut.
- Les dimensions et centres des ancres V2 ne dépendent pas de la hauteur restante après destruction. Les masques ne peuvent ni déplacer ni agrandir les ancres survivantes.
- Les arbres sauvegardés V1 conservent leurs volumes validés ; ils bénéficient des cartes enrichies, mais une nouvelle plantation est nécessaire pour profiter de la nouvelle répartition. Les arbres anciens sans feuillage restent nus.
- Atlas partagés : chêne, feuillu générique, feuilles fines, saule, sapin/cèdre, épicéa/mélèze, pin, cyprès.
- LOD haut : petites cartes indépendantes, au plus 6 144 triangles par arbre (48 amas x 64 cartes x 2 triangles).
- LOD bas : une carte sur quatre du même motif déterministe, au plus 1 536 triangles.
- Les cartes restent dans le disque de collision et les limites verticales des volumes précédemment validés ; les cartes individuelles ne projettent pas d'ombre, le proxy existant est conservé.
- Les pixels transparents ne sélectionnent pas l'arbre lors du raycast.
- L'atelier 2D projette les mêmes cartes et textures, avec cadrage du feuillage ; il ne reproduit pas l'éclairage WebGL.

## Référence
EZ-Tree : https://github.com/dgreenheck/ez-tree (MIT, principe des cartes croisées et LOD). Le paquet complet génère son propre squelette ; son intégration a été écartée pour conserver les dégâts et l'adaptation de Brume.

## Validation avant fusion
Exécuter npm test et npm run release. Les tests couvrent les essences, variantes, plafonds de triangles, masques existants, stabilité après destruction et persistance. Comparer chêne, bouleau, saule, sapin, épicéa, pin sylvestre, cèdre et cyprès dans l'atelier et sur la carte, en variant graines et distance. Vérifier dégâts, plantation près d'un mur, ombres, sélection à travers les découpes. Mesurer draw calls, triangles, temps CPU/GPU et coût d'overdraw dans une forêt sur la même machine à résolution identique. Qualité visuelle et FPS non garantis sans mesures navigateur.

## Révision 3 : ramures fines et éclairage organique
- Sprites procéduraux de 256 px à ramifications asymétriques, feuilles séparées et aiguilles fines. Les cartes ont une taille maximale en unités du monde, indépendante de la taille de la couronne.
- Répartition volumétrique et orientations variées, sans paire de cartes systématiquement croisées. Normales radiales adoucies, identiques côté recto et verso ; pas d'émission artificielle de lumière.
- Les volumes et les masques des plantations ne changent pas : les arbres existants profitent du rendu sans replantation. Les ombres de couronne restent simplifiées.
- Le plafond de triangles augmente en haute qualité ; les performances et l'aspect des arbres doivent être vérifiés dans le navigateur.
