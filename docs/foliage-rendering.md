# Feuillage des arbres : cartes alpha et couronnes par essence

## Périmètre
Le rendu visible remplace les icosaèdres et cônes opaques par des cartes croisées découpées par alpha, inspirées du principe documenté par EZ-Tree. Le graphe de croissance, les racines, les collisions du bois, la destruction des branches et les ombres du bois restent séparées du rendu. Les textures sont générées par Brume en mémoire : aucun asset ou module tiers n'est redistribué, aucun CDN, aucune dépendance supplémentaire. Herbe et vent hors périmètre.

## Couronnes
- Nouvelles plantations : marqueur `foliageLayout: 2`, ancres distribuées le long des branches, exclusion des segments de tronc nus, couverture spatiale priorisée. Sapin et épicéa ont des étages plus bas, le cèdre des plateaux, le cyprès une forme colonnaire, le pin sylvestre un houppier haut.
- Les dimensions et centres des ancres V2 ne dépendent pas de la hauteur restante après destruction. Les masques ne peuvent ni déplacer ni agrandir les ancres survivantes.
- Les arbres sauvegardés V1 conservent leurs volumes validés ; ils bénéficient des cartes enrichies, mais une nouvelle plantation est nécessaire pour profiter de la nouvelle répartition. Les arbres anciens sans feuillage restent nus.
- Atlas partagés : chêne, feuillu générique, feuilles fines, saule, sapin/cèdre, épicéa/mélèze, pin, cyprès.
- LOD haut : petites cartes indépendantes, au plus 6 144 triangles par arbre (48 amas x 64 cartes x 2 triangles).
- LOD bas : une carte sur quatre du même motif déterministe, au plus 1 536 triangles.
- Les cartes restent dans le disque de collision et les limites verticales des volumes précédemment validés ; les ombres suivent les cartes alpha du LOD courant.
- Les pixels transparents ne sélectionnent pas l'arbre lors du raycast.
- L'atelier 2D projette les mêmes cartes et textures, avec cadrage du feuillage ; il ne reproduit pas l'éclairage WebGL.

## Référence
EZ-Tree : https://github.com/dgreenheck/ez-tree (MIT, principe des cartes croisées et LOD). Le paquet complet génère son propre squelette ; son intégration a été écartée pour conserver les dégâts et l'adaptation de Brume.

## Validation avant fusion
Exécuter npm test et npm run release. Les tests couvrent les essences, variantes, plafonds de triangles, masques existants, stabilité après destruction et persistance. Comparer chêne, bouleau, saule, sapin, épicéa, pin sylvestre, cèdre et cyprès dans l'atelier et sur la carte, en variant graines et distance. Vérifier dégâts, plantation près d'un mur, ombres, sélection à travers les découpes. Mesurer draw calls, triangles, temps CPU/GPU et coût d'overdraw dans une forêt sur la même machine à résolution identique. Qualité visuelle et FPS non garantis sans mesures navigateur.

## Révision 3 : ramures fines et éclairage organique
- Sprites procéduraux de 256 px à ramifications asymétriques, feuilles séparées et aiguilles fines. Les cartes ont une taille maximale en unités du monde, indépendante de la taille de la couronne.
- Répartition volumétrique et orientations variées, sans paire de cartes systématiquement croisées. Normales radiales adoucies, identiques côté recto et verso ; pas d'émission artificielle de lumière.
- Les volumes et les masques des plantations ne changent pas : les arbres existants profitent du rendu sans replantation. Les ombres de couronne suivent désormais les cartes alpha.
- Le plafond de triangles augmente en haute qualité ; les performances et l'aspect des arbres doivent être vérifiés dans le navigateur.

## Révision 4 : ombres naturelles du feuillage
- Suppression des volumes opaques qui projetaient des ombres disproportionnées. Le même maillage visible est utilisé dans les passes d'ombres directionnelles et ponctuelles, avec la même texture, le même seuil alpha et les deux faces. Les trous entre feuilles laissent passer la lumière.
- En mode de détail automatique, le LOD haut s'active sous 29 unités et le LOD bas au-delà de 35 (hystérésis). Le LOD bas projette des ombres alpha allégées, jamais une boîte pleine. En mode manuel, les ombres suivent le détail choisi. Aucun maillage de couronne supplémentaire ni texture supplémentaire.
- Les ombres sont invalidées lors d'un changement de LOD, et une mise à jour différée est terminée même si la caméra s'arrête. Les cartes ne sont pas régénérées en continu.
- La valeur sauvegardée `simple` correspond maintenant aux ombres adaptatives ; `off` désactive uniquement le feuillage. Le tronc, les racines et les autres objets conservent leur comportement.
- Le rendu dépend toujours de la résolution et du filtrage existants des shadow maps ; qualité visuelle et coût GPU à vérifier en situation réelle.
