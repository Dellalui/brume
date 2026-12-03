# V25 — Deltas de sauvegarde ordonnés

Base : `21a887c3f5caf1f00c94cc2124532a72cee65f10`. Capture V24 du 3 décembre 2026 à 18:44:37 UTC : 2184 images, 88,02 FPS, P95 20,3 ms, P99 50,8 ms, maximum 106,1 ms. Les candidats de végétation proche sont réutilisés 1125 fois pour 449 recalculs (71,5 %). Leur pic global de végétation descend à 13 ms ; le sol atteint 14,1 ms. Le parcours et la charge ne sont pas strictement identiques aux captures précédentes.

Les sauvegardes atteignent 0,7 ms de capture, 0,4 ms de delta, 45,8 ms de transmission et 46,5 ms de préparation totale. Dix envois sont observés au compteur : cinq complets et cinq deltas. L'image 2933 dure 83 ms avec seulement 34,3 ms CPU dans le rendu ; un envoi complet de 45,8 ms est comptabilisé. Le client renonçait au delta dès qu'une requête était en cours, même si le worker sérialisait déjà les écritures.

## Correctif

- Capturer immédiatement les snapshots immuables, puis conserver une file FIFO côté client. Le premier envoi est immédiat ; le suivant calcule le delta contre la dernière sauvegarde acquittée.
- Les checkpoints caméra/forêt et les lectures gardent leur place dans la file. Les données mutables de checkpoint sont copiées au moment de la demande si celle-ci doit attendre.
- Aucune fusion, suppression ou modification du format de sauvegarde. Une lecture invalide la référence de delta. Une référence expirée provoque un renvoi complet avant l'opération suivante.
- Une panne du worker rejette les opérations acceptées encore en attente, sans les rejouer silencieusement sur un autre stockage.
- Compteurs de longueur de file, maximum, nombre de sauvegardes mises en attente et délai maximal avant envoi.

Test dédié : opérations concurrentes, ordre exact, mutations après capture, checkpoints, lecture, expiration de référence et panne du worker. La file peut accroître le délai avant acquittement ; les premiers envois complets restent synchrones côté transport. Ce correctif vise les envois complets inutiles, non l'ensemble des blocages. La capture n'identifie pas si tous les envois complets proviennent de requêtes concurrentes. Aucune réduction chiffrée n'est garantie.

Prochaines cibles : horizon (55,4 ms streaming, transmission 30,1 ms), occlusion 32 ms, relief 35,9 ms, WebGL 68,5 ms. Pour le pic 3327, plusieurs publications se cumulent sur la même image.

Profil : `v25-ordered-save-deltas`.
