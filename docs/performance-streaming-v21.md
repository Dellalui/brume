# V21 — réutiliser les données de streaming

Base : `3b0aa16d984f78f03a8a9501602657022e392855`. Constat issu de la capture locale du 3 décembre 2026 à 18:20:53 UTC (V20 active : compteur portalRootVisits présent). 1 075 images, 87,15 FPS, P95 17,6 ms, P99 41 ms, pire 111,9 ms. Le streaming atteint 95 ms sur l'image 4123, tandis que son GPU ne prend que 7,86 ms. Les pics de flux liquides ne dépassent pas 0,2 ms sur cette capture. Les étapes de sol, occlusion et relief apparaissent également dans les publications coûteuses. Ces chiffres ne prouvent pas encore quelle part exacte est due au clone ou à l'indexation.

## Changements

- Le worker d'horizon conserve une seule copie des données de terrain et son index. Après accusé de réception du jeton de version exact, les déplacements et expansions à révision stable ne renvoient plus les grands dictionnaires ground/floor. Référence ou révision changée, worker recréé ou absence d'accusé de réception : snapshot complet. Pas de hash approximatif. Une requête inconnue échoue explicitement.
- La préparation des chunks réutilise l'index de clés du sol déjà construit lorsque carte, révision, dimensions et références correspondent. Sinon, chemin intégral inchangé. Les mises à jour prouvées du journal restent idempotentes sur les clés.
- Diagnostic : compteurs de snapshots complets/réutilisés, temps de postMessage courant/max et index du sol courant/max. Identifiant de profil mis à jour.

## Vérification

Les tests de progression, worker réel compact et streaming parallèle couvrent la réutilisation, l'invalidation de révision, le rejet des jetons inconnus, les résultats exacts et la publication par étapes. Aucun rayon, LOD, matériau, filtre de visibilité ou collision n'est modifié. La première copie, les révisions réelles et les publications de géométrie restent à mesurer.

V20 : 232/232 programmes npm test réussis et Pages déployées ; le test PR WebGL des effets multijoueurs a échoué sur storm (aucun pixel visible). Cause non démontrée, à diagnostiquer indépendamment.

Pour l'A/B, reproduire le déplacement et les franchissements à horizon 64, résolution 2472x1239 et paramètres identiques. Comparer les compteurs horizonWorkerSnapshotFulls/Reuses, horizonWorkerPostMs/MaxMs et streamGroundIndexReuses/Builds/Ms/MaxMs, puis P99 et pire intervalle. Aucun gain chiffré n'est encore revendiqué.
