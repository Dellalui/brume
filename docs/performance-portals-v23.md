# V23 — Préparation initiale asynchrone des portails

Base : `2f340dce3f2f3ed0e4a9dffe53fe856d9c3763bb`. Capture V22 du 3 décembre 2026 à 18:32:52 UTC : 2122 images, 96,62 FPS, P95 15,7 ms, P99 46,9 ms. La capture des sauvegardes atteint 0,8 ms, le delta 1,3 ms et l'envoi complet 43,8 ms ; événement de sauvegarde maximum 44,5 ms.

Quatre images subissent plus de 400 ms de blocage. Image 3396 : intervalle 1201,1 ms, CPU 1200,7 ms, GPU 8,27 ms, préparation distante 1187,9 ms. Images 3445, 3966 et 3456 : préparation distante 414,6 / 412,2 / 402,4 ms. Les phases internes de la scène distante n'étaient pas séparées dans l'ancienne trace.

## Modifications

- Pour une scène secondaire V5 et un horizon non nul, le premier plan est désormais produit par le worker d'horizon, même à rayon 64 ou 128. Pas de calcul synchrone initial du plan lorsque le worker est disponible. La scène secondaire ne peut être capturée ni promue tant que le plan et les préparations nécessaires ne sont pas publiés.
- Réutilisation des préparations de chunks, surfaces et végétation existantes. Les descripteurs construits pendant l'attente gardent leur propriétaire de terrain à la publication. Le rayon de préparation de la végétation proche correspond au rayon réel de la vue du portail.
- Une préparation initiale garde son créneau malgré les variations ordinaires de surface projetée ; franchissement, route ou approche prioritaire peuvent toujours le reprendre. Le contexte joueur et la révocation restent vérifiés.
- Compteurs du maximum de préparation, de l'attente initiale et des phases internes (streaming, sol, horizon, occlusion, relief, objets, lumières).

Le test du scheduler couvre le premier plan, la publication après préparation, l'annulation d'une destination remplacée, la séparation premier plan/secondaire et le secours sans worker. Aucun changement de rayon final, qualité, collision, autorisation ou format de sauvegarde. Le secours synchrone, l'envoi du snapshot et certaines publications atomiques peuvent encore bloquer ; aucune garantie de temps maximal ni de gain FPS n'est revendiquée.

Rejouer les approches et rotations devant deux portails vers des destinations distinctes, en alternant passage à froid et retour. Comparer portalPrepareMaxMs et les portalPrep*Ms, le délai de révélation et le pire intervalle.

## V35 — suivi de la trace organique du 4 décembre

Trace standard medium, brume-stress-5 / macro-5 : 44/44, 62/62 ; 68,86 FPS et P99 44,7 ms sur 7200 images, pire répétition 1680,3 ms dont 939,8 ms WebGL et 641,3 ms liquides. Préparation distante maximale 235,3 ms. Préparation d'une route ou traversée hors champ prioritaire sur les autres aperçus, durée de maintien de scène calculée depuis sa disponibilité, clé de préparation sensible aux clusters. La préparation CPU/worker active compte comme réchauffage pour le délai borné de franchissement existant (8 s au lieu de 2 s lorsque réellement en cours). Les arrivées MJ en caméra libre à froid utilisent le même cache hydraulique exact par worker que les aperçus ; pas d'approximation de collision. Les cas non éligibles gardent le secours synchrone. Les diagnostics de passage distinguent promotion à chaud, chargement de secours et passage local. Aucun gain mesuré après modification. Les problèmes visuels non décrits restent à reproduire.

## V36 — arrivée progressive et pression mémoire

Trace V35 organique moyenne : forêt 14,64 s prête (secours à froid), chantier 5,87 s, eau 3,95 s. Le pire passage répété dure 1095 ms dont 984 ms WebGL. Le tas JavaScript atteint 2,97 Go (pas une mesure RAM totale). Pour V5 organique, la prévisualisation distante commence à 64 cases d'horizon, avec la même région proche exacte ; le chemin d'extension de l'horizon après promotion reste en place. Le passage à chaud garde ses contrôles GPU et le garde-fou de terrain autour de la sortie. À froid, la couverture peut disparaître dès que le sol proche organique est effectivement publié et le relief prêt, sans attendre la totalité de la végétation lointaine. Les anciennes cartes cubiques gardent la condition complète. Le préchauffage GPU soumet au plus un triangle/une instance par objet mono-matériau dans sa cible de travail, avec restauration même après erreur. Ce n'est pas une garantie de durée d'appel WebGL. Les rendus réels sont inchangés ; les cartes multi-matériaux gardent leurs groupes. Mesures matérielles comparatives à refaire.
