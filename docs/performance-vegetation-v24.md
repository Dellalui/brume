# V24 — Candidats de végétation proche par chunk

Base : `299dc91137a4d7c51ee795c164e920742a5259b2`. Capture V23 du 3 décembre 2026 à 18:39:04 UTC : 2633 images, 97,51 FPS, P95 17,4 ms, P99 46,3 ms, maximum 220,8 ms. La préparation des portails culmine à 3,3 ms, mais aucun amorçage asynchrone n'est attesté dans cette capture (secondaire de quatre chunks). La V23 passe le nouveau test du scheduler mais échoue au test de la liste des compteurs de frameStats ; V24 actualise ce contrat.

Image 2672 : 46,2 ms dans le sol dont 44,6 ms dans la végétation proche. Un chunk reconstruit, 108 réutilisés ; le nombre de faces voxel change, donc une vraie mise à jour est nécessaire. Le pic WebGL de 212,9 ms de l'image 751 (GPU 216,7 ms) reste à isoler, sans supposer un défaut précis du pilote ou des shaders.

## Correctif

Les candidats proches des arbres en blocs sont mémorisés par descripteur de chunk et contexte exact (générateur, origine, rayon). Un nouveau tableau agrégé ne force plus à rescanner les chunks inchangés. Le calcul du site, sa hauteur, son espèce, sa rotation, le filtrage des revendications, des obstacles et des voxels restent identiques. Deux contextes maximum par descripteur, clés faibles : pas de cache de monde permanent. Le recalcul des maillages réellement modifiés reste immédiat pour préserver les collisions.

Le test compare intégralement les listes ordonnées à la méthode précédente, y compris un changement de chunk, un déplacement de caméra, un changement de graine et les sources non enregistrées. Les compteurs de construction/réutilisation de candidats par chunk, la durée de la dernière tranche d'entrée et du dernier travail voxel proche sont exposés. Ce correctif n'est pas une garantie de suppression des 44,6 ms : le meshing des secteurs réellement touchés peut encore dominer.

Profil : `v24-near-vegetation-chunks`.
