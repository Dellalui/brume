# Nexus : expérience 01 — mutualisation exacte des résultats de chunks

Branche isolée experiment/nexus, jamais déployée sur les Pages principales.
Hypothèse : une demande de préparation terrain V5 identique provenant d'une
scène portail ou de la scène principale doit réutiliser le résultat déjà
calculé plutôt que rappeler le worker. Le moteur possède déjà des caches
d'index, des workers et un cache serveur : cette expérience complète ces
mécanismes sans les remplacer.

## Contrat et limites

- Cache partagé par les deux cores du renderer, uniquement dans le laboratoire
  isolé, activé par nexus=on. OFF conserve le chemin existant.
- Identité exacte du payload existant (coordonnées, générateur et ordre des
  propriétés, limites, appartenance des chunks, modifications dans le halo
  d'une cellule et saison). Pas de hash approximatif, pas de réutilisation
  entre révisions de payload différentes. Un changement distant ne doit pas
  invalider le résultat. Les entrées non canoniques font un miss.
- Résultats dérivés uniquement : samples Float64, rectangles et parois.
  Clones à l'entrée/sortie, pas de mutation commune. Les résultats d'une
  demande annulée sont conservés sans être installés dans la nouvelle scène.
- LRU, 512 entrées et 32 Mio estimés au maximum (métadonnées sérialisées,
  valeurs numériques, clé et allowance). Pas une mesure réelle du tas.
- Budget de publication inchangé, même format de données et mêmes collisions.
  Pas de persistance du cache, pas de partage entre campagnes ou utilisateurs.
- Aucune déduplication des jobs simultanément en cours, aucun scheduler global,
  aucune mutualisation GPU ou simulation approximative dans cette phase.

## Protocole A/B

Sur le même PC, navigateur, résolution, qualité, graine et profil standard :
servir cette branche localement sur un port distinct (ex. python -m http.server
8080 depuis la racine). Ouvrir dist/?stress=1&run=0&graphics=high&nexus=off,
puis nexus=on. Le sélecteur Nexus est disponible dans le laboratoire. Faire
au moins trois répétitions alternées avec rechargement complet entre essais.
Conserver les 54 étapes, 62 tirs, 25 recettes et cinq failles, comparer les
mêmes étapes et les mêmes traversées. Utiliser les résumés JSON, trace complète
si anomalie. Mesurer aussi la RAM totale, la VRAM quand accessible et
l'usage CPU/GPU, puis trois cycles et un test prolongé. Le cache est remis
à zéro avec le renderer. Ne pas comparer des machines différentes.

Compteurs : nexusRequests, nexusHits, nexusMisses, nexusSavedBuilds,
nexusStores, nexusEvictions, nexusRejected, nexusCacheEntries,
nexusCacheEstimatedBytes, nexusCachePeakEstimatedBytes, nexusLookupMs,
nexusLookupMaxMs, nexusStoreMs, nexusStoreMaxMs. Les coûts sont en ms ; les
totaux cumulatifs ne doivent pas être additionnés par étape. Comparer les
coûts du cache aux calculs évités et au P99/P99.9. Les hits évitent une
soumission worker, mais ne prouvent pas à eux seuls un gain de latence.

Le test node tests/nexus-chunk-cache.mjs utilise le vrai générateur, un
transport worker manuel déterministe, deux passes identiques et une mutation
locale. Parité stricte, invalidation, annulation et budgets sont des assertions.
Les temps de microbenchmark sont informatifs, pas une preuve de performance
navigateur. Le workflow isolé fournit un ZIP statique et les résultats.
Le draft PR déclenche les tests habituels avec Nexus activé dans la matrice
navigateur. Aucune fusion avant décision explicite et preuves suffisantes.

## Suite

Étudier d'abord la rentabilité du cache : si les clonages coûtent plus que
les calculs économisés, abandonner ou modifier ce prototype. Ensuite seulement,
coalescence des jobs en cours, graphes de dépendances, budgets globaux,
politique de cache pondérée, puis éventuel WebGPU/Rust. Conserver des fixtures
JSON indépendantes du langage et la même précision numérique.
