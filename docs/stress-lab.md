# Banc de stress Brume — fixture 1 / macro 1

Ouvrir l'éditeur avec **?stress=1** (ou Paramètres > Vidéo > Banc de stress isolé). Le bouton Démarrer à neuf recharge l'onglet, reconstruit les quatre cartes et lance le scénario. L'onglet est distinct de la campagne normale, y compris si Brume utilise un serveur. Aucun projet, token, base de campagne ou image personnelle n'est lu. Le stockage IndexedDB utilise un nom brumes-stress-v1 unique et une suppression au départ de la page, au mieux (la fermeture brutale peut laisser une base de test). Les réglages vidéo et les signets du laboratoire restent en mémoire.

## Cartes

- Hub fini 64×64 : 3 destinations distantes, 2 portails locaux, cible de projectile derrière la sortie, lumières et héros.
- Forêt infinie V5, graine fixe, arbres en blocs, 180625 clés de sol éditées en standard, zone d'arrivée dégagée.
- Chantier 160×128 : exactement 48000 voxels en standard, hauteurs et matériaux alternés, verre, blocs lumineux, lumières.
- Bassins 96×96 : sources d'eau, lave isolée, digue, demi-blocs, creusements et reflets.

Le profil rapide conserve les mêmes liens avec 4608 voxels de chantier et 4721 clés de sol. Horizon 16 au lieu de 64. Ne pas comparer ses FPS au standard.

## Macro

20 scénarios numérotés (avec option 3 cycles de portails), vitesse de parcours définie par les points et le nombre d'images, pas par des coordonnées d'écran : démarrage, vues multiples, portail local aller-retour, projectile à travers le portail, forêt/streaming, creusements et impact, chantier et explosions, construction/annuler/refaire, eau/digue/reflets, tempête, traversées répétées, sauvegarde et relecture réelle. Les portails utilisent le franchissement et l'attente de l'éditeur, les impacts la file de projectiles, les écritures le worker IndexedDB. Les positions de caméra sont pilotées directement pour la reproductibilité, pas par clavier synthétique. Les délais de publication sont bornés et les échecs sont enregistrés; les autres étapes peuvent continuer sur une carte chargée explicitement.

Le résumé JSON inclut résultats par étape, erreurs JS/promesses/contexte WebGL, P50/P95/P99/max, images lentes, maxima par phase, compteurs, profil, résolution et données de la fixture. La trace JSON ajoute la trace native et les pics (anneau borné à 7200 images, troncature signalée). Les identifiants de frames sont globalement uniques dans le laboratoire même lors d'une promotion de scène, pour associer les mesures GPU au bon cœur de rendu.

Pour comparer deux révisions : même profil, même nombre de cycles, même machine, navigateur, taille de fenêtre, résolution, aucun autre onglet lourd. Ne pas toucher à l'éditeur pendant la macro; masquer l'onglet ou redimensionner la fenêtre l'arrête. Les exports sont suspendus pendant la macro, puis le rapport est figé. Les budgets de lag sont des diagnostics, pas des échecs universels dépendant de la machine. Une transition froide doit être mesurée séparément. Les checks fonctionnels ne sont pas une preuve d'absence de tous les bugs : pas de LAN/multijoueur, pas de test d'usure de plusieurs heures ni de validation pixel à pixel de chaque image. La carte d'eau teste les sources explicites, pas une preuve systématique de toutes les frontières de réservoir naturel.

## Exécution

- Éditeur : /dist/?stress=1 ; lancement direct standard : /dist/?stress=1&run=1 ; rapide : /dist/?stress=1&profile=quick&run=1.
- npm test : fixture déterministe, liens et collision des portails, charges exactes, résumé et arrêt.
- npm run test:stress : macro rapide réelle sous Chromium/Playwright (BRUME_CHROMIUM ou BRUME_CHROMIUM_MODULE si nécessaire), rapport brume-stress-browser.json. Ce test logiciel est fonctionnel et ne mesure pas les FPS du GPU physique; il dispose d'un workflow indépendant, déclenchable manuellement dans GitHub Actions et lors d'une modification du laboratoire. Le déploiement Pages n'attend pas cette macro logicielle. Le rapport est archivé même si un scénario échoue.
