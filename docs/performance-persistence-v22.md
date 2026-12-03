# V22 — snapshots de sauvegarde paginés

Base : `8c44f3459c2b50eb888b67175f69d89b2b76dfe4`. Trace locale 2026-12-03 18:26:08 UTC, profil V21 : 1779 images, 91,75 FPS, CPU 9,53 ms, GPU 6,10 ms, P95 18,6 ms, P99 47,4 ms, pire intervalle 127,5 ms. Pic streaming 37,4 ms contre 95 ms sur la capture précédente (trajets non contrôlés). Cinq réutilisations du snapshot d'horizon et de l'index du sol, aucune reconstruction de cet index pendant le streaming. En revanche, quatre événements de préparation CPU des sauvegardes atteignent 67,2 / 91 / 88,8 / 65,8 ms. Image 3188 : 105,6 ms entre images, CPU de rendu 13,8 ms, GPU 7,7 ms ; la sauvegarde occupe 91 ms.

## Modifications

- Les trois tables déjà journalisées (ground, blocks, blockHeights) partagent maintenant les pages immuables de l'historique pour le transport worker. Les modifications locales copient seulement les pages touchées et la petite table de pages, sans étaler l'intégralité du dictionnaire sur le thread principal.
- Delta de page exact, par clé, avec suppressions ; les pages identiques sont ignorées par identité. Le codec interne tree-f64-paged-v2 est décodé avant les opérations de stockage. Le codec v1, les snapshots publics, les exports, SQLite et IndexedDB restent au format existant.
- Le contrôle d'accès des projets locaux continue de précéder l'écriture ; la capture immuable est réalisée avant la vérification asynchrone.
- Les sauvegardes concurrentes, changements de codec, expirations de baseline et erreurs suivent le chemin complet conservateur. Ne pas déduire une amélioration des envois complets : ils peuvent encore être coûteux, et les pages ajoutent un coût de décodage au worker.
- Compteurs savePagedSends, saveCaptureMs/MaxMs, saveDeltaMs/MaxMs, savePostMs/MaxMs.

Le test de 182400 clés vérifie les valeurs, l'ordre, les suppressions, les snapshots immuables, l'invalidation, les deltas, le contrôle asynchrone et le retour au snapshot complet. Les tests de persistance existants vérifient également IndexedDB et le secours. Aucun changement de qualité graphique, de collision, d'hydraulique ou de politique de durabilité.

À vérifier par une nouvelle trace : comparer en particulier les événements sauvegarde · préparation CPU et les nouveaux temps capture/delta/post. Les publications simultanées de secteurs, le relief, les ombres et le premier envoi de snapshot d'horizon (25,5 ms max) restent des chantiers séparés.
