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

## V28 — lancement autonome et arène (fixture 2 / macro 2)

Le bouton **Lancer le stress test** est présent sur l'accueil Mes projets, avant et après connexion. Il ouvre l'éditeur de test et déclenche la macro automatiquement après initialisation. `?stress=1&run=0` reste disponible pour visiter manuellement les cartes. Le bouton Relancer le test recharge une fixture neuve. La caméra suit des positions fixes, avec un rythme minimal en temps réel : un PC rapide ne doit plus expédier les déplacements en quelques dixièmes de seconde. La progression et le nom de l'étape restent affichés.

Cinquième carte : arène 96×96 avec portail aller-retour, enceinte, éclairage, piliers destructibles indépendants. En standard, 24 explosions toutes les 2 secondes (4 toutes les 1 seconde en rapide), effets de météore, plasma, tempête électrique et onde de pression. Le moteur doit réellement supprimer chaque cible et soumettre des effets visuels. Les salves de quatre disposent de leurs propres mesures, avec les cinq pires images conservées même après rotation de la trace. Les délais réels peuvent s'allonger sous forte charge, sans rattrapage en rafale. Le profil rapide utilise également un rendu 0,5× et la qualité équilibrée des portails pour la validation logicielle Chromium. Le standard conserve le rendu et la qualité antérieurs. Les données V27 et V28 ne constituent pas le même benchmark.

Utiliser **Résumé JSON** en priorité : la trace brute de 7200 images peut dépasser 150 Mo. Le résumé inclut les échecs par étape, les tirs réellement déclenchés, les cibles détruites, les délais et les cinq pires images de chaque étape. Le test Chromium vérifie aussi le bouton d'accueil et le nombre de tirs. Le stockage de campagne reste isolé.

Constat utilisateur (trace V27 du 3 décembre, 21:38 UTC) : 7200 images toutes en phase initialisation, aucun impact visuel ni projectile ; 209,99 FPS en moyenne, P99 12,8 ms, maximum 640,6 ms sur la carte d'eau (628,8 ms WebGL/ombres). Il s'agissait d'une visite des cartes et non du parcours automatisé. La CI navigateur précédente avait dépassé 420 secondes ; sa cause précise n'est pas établie.

## V29 — même point, menu d'origine et validation des impacts

Le menu Mes projets conserve sa présentation historique : un simple bouton Stress test s'ajoute à la connexion et aux actions du projet. L'ancien assistant de campagne serveur dispose lui aussi de boutons Mes projets et Stress test, sans import forcé. Aucun changement de route ni de stockage de campagne. Dans le menu F10 de l'éditeur, l'entrée de stress reste accessible en Vidéo et dans les actions générales du MJ.

La trace V28 (3 décembre, 21:49 UTC) a parcouru les 29 étapes (28 réussies), tiré les 24 explosions et validé la relecture des cinq cartes. Le contrôle final des impacts lisait les statistiques de scène alors que le compteur impactVisualSubmissions est maintenu par l'éditeur : faux négatif corrigé en exposant ce compteur réel dans l'adaptateur. Blocages relevés sur les résumés par étape : 5489 ms pendant la tempête (5296,8 ms WebGL/ombres), 1682 ms forêt, 1167,8 ms projectile/portail, 752,6 ms première salve. Les 7200 dernières images ne représentent pas l'ensemble du parcours.

En plus des 24 cibles indépendantes, une cible dédiée de 27 blocs permet deux scénarios à position et caméra fixes : 24 impacts non destructifs espacés de 500 ms (effets superposés, aucune modification du terrain) et 12 impacts destructifs espacés de 2 s, avec reconstruction réelle des blocs avant le tir suivant. Rapide : 4 impacts indépendants, 4 VFX fixes, 2 destructifs, soit 10 tirs d'arène ; standard : 60 tirs d'arène. Les tirs sont limités et cadencés sans rafale de rattrapage après un blocage. Le résumé conserve le détail des reconstructions, les soumissions visuelles, le nombre de tirs attendus/réels et les temps de chaque étape. Les contrôles Node exercent le véritable moteur de projectile et la géométrie des cibles, y compris les tirs au même point.

## V30 — cartes procédurales vierges et streaming distant

La V29 a réussi 31/31 scénarios et 60/60 tirs d'arène (trace utilisateur du 3 décembre 21:57 UTC, 41 208 images, aucune erreur). Pics par scénario : forêt streaming 1683,1 ms (sol 851,1 ms, horizon 738,7 ms), circuit de portails 701,6 ms, construction 481,8 ms, tempête 286,2 ms, reconstruction répétée 146,7 ms et VFX fixe 44,4 ms. Les 7200 dernières images seules ne sont pas représentatives du parcours complet. Le déploiement V29 a également échoué sur un contrôle multijoueur (persistance du déplacement invité), après 238/238 tests Node réussis ; ne pas assimiler cet échec à une régression prouvée du laboratoire.

Les cinq cartes et leurs scénarios restent présents. Deux cartes V5 vierges s'ajoutent : forêt à arbres voxel (même seed que la forêt éditée), continents/relief/eau avec arbres organiques (seed atlas). Aucun bloc ou sol édité au départ. Les régions sont sélectionnées par le véritable échantillonneur naturel non mis en cache et conservées dans le manifeste : départ sec, région sèche distante et région distincte sèche/aquatique. Le profil standard traverse 1536 cases à 128 cases/s cibles, revient sur la même route à 192 cases/s, puis effectue trois sauts de plus de 4096 cases sans attendre la génération entre deux. Le profil rapide conserve les sauts mais raccourcit le vol continu à 192 cases. Cadence minimale et poses fixes ; aucun rattrapage en rafale, vitesse réellement atteinte dans le rapport. Le retour ne garantit pas que les chunks soient encore en cache.

Chaque monde comporte entrée, vol, retour, sauts, contrôle de publication du chunk central, excavation, placement, explosion pendant un vol, annulation/rétablissement et relecture réelle des modifications. L'atlas ajoute un vol en tempête au-dessus d'un site aquatique généré. La macro standard compte 44 scénarios (1 cycle), 60 tirs d'arène + 2 tirs procéduraux suivis. La sonde de rendu ne modifie aucun comportement du moteur : elle distingue le chunk demandé, la caméra effectivement rendue, le descripteur sol publié et la préparation en attente. L'horizon en attente est mesuré sans assimiler sa disponibilité à une vérification pixel à pixel. Les résumés signalent la troncature éventuelle d'une étape. La validation Chromium rapide couvre ces mêmes catégories ; le benchmark GPU physique reste à réaliser.

## V31 — comparaison à scénario identique

Fixture et macro 4 inchangées. Le moteur prépare le premier horizon V5 via worker, y compris lors d'un saut distant ou d'une restauration d'historique ; une couverture de chargement protège la transition jusqu'au premier plan exact. Les scènes promues depuis un portail retrouvent le budget de workers du premier plan. La sonde ne considère pas les images d'attente comme caméra rendue. Mesurer les temps CPU, les attentes de publication et les positions sans terrain en plus des FPS. Le rendu GPU, les portails non générés et le découplage proche/lointain restent à traiter.

## V32 — priorité au terrain pendant le déplacement

Macro et fixture 4 identiques. Les tâches voxel obsolètes sont annulées lors d'un saut, les expansions lointaines peuvent céder à un recentrage au même rayon, et les préparations proches/lointaines se chevauchent. Les compteurs de cancellation, recentrage et préparation détaillée des portails doivent être comparés au rapport V31, en particulier les centres publiés, le temps de publication après le dernier saut et le pire intervalle. Les FPS calculés sur les callbacks de chargement ne sont pas un substitut à la disponibilité de la scène.

## Profils graphiques indépendants de la charge (V33)

Le lancement depuis Mes projets ouvre la configuration avant la macro. La charge quick/standard conserve les fixtures et les trajectoires précédentes ; les trois profils graphiques sont indépendants de cette charge et ne simulent pas trois matériels physiques. Pour les comparer, garder le même profil de charge, les mêmes cycles, le même navigateur et la même fenêtre. Choisir Personnalisée pour modifier chaque réglage avant Démarrer. Les paramètres sont transportés dans l’URL du laboratoire et restent isolés de la campagne normale. Un lien explicite run=1 conserve le lancement automatique. Sans graphics, les liens historiques conservent leurs réglages de base, avec l’ordonnancement des ombres désormais activé par défaut.

| Réglage | Faible | Moyenne | Élevée (base proche V32) |
| --- | --- | --- | --- |
| Résolution CSS | 0,5 | 0,75 | Auto |
| Horizon | 16 | 32 | 64 |
| Portails | Bas adaptatif | Équilibré adaptatif | Ultra fixe |
| Ombres | 128 | 256 | 512 |
| Reflets (intensité) | 50 % | 75 % | 100 % |
| LOD forêt | Bas | Normal | Normal |
| Clusters (exp.) | Adaptatif | Off | Off |

Le rendu de décor réfléchi reste désactivé dans les trois presets, comme dans la trace standard V32 ; il peut être activé dans Personnalisée. Les rapports incluent la configuration réellement appliquée au démarrage, les 1 %/0,1 % low (inverse de la moyenne des images les plus lentes, au moins une image), le nombre d’intervalles mesurés et les seuils de 200/500/1000 ms par étape. Un résumé tronqué reste signalé. Les 1 % low de plusieurs étapes ne doivent pas être moyennés pour fabriquer un résultat global.

CI : quick sur les trois profils et un scénario personnalisé, via Chromium/SwiftShader. Déclenchement manuel avec charge standard pour la matrice complète. Exemple local : BRUME_STRESS_WORKLOAD=standard BRUME_STRESS_GRAPHICS=low npm run test:stress. La CI valide la fonctionnalité, pas une cible de FPS sur un PC physique. Les mesures de matériel réel et d’usure restent à effectuer.

## V34 — Comparaison organique et historique

Le laboratoire propose Arbres organiques (défaut, fixture brume-stress-5) ou Blocs historiques (diagnostic, fixture brume-stress-4 ; URL trees=blocks). Les graines et les sept cartes sont conservées. Macro brume-macro-5 : recherche déterministe d’une colonne libre avant construction et marqueur, validation des collisions, mêmes tirs et contrôles de sauvegarde attendus. Ne pas comparer directement des traces de fixtures différentes. Les trois profils utilisent désormais des groupes fixes de 128 cases. Les tests de performance réels restent nécessaires ; aucun résultat n’est déduit des seules limites théoriques.

## V35 — catalogue complet et failles

Macro brume-macro-6. Les 44 scénarios et 62 tirs standard précédents sont conservés. Cinq scénarios supplémentaires parcourent les 25 recettes de lancer hors faille (vrai rayon, vrai impact, attente de fin et compteur de soumission, destruction désactivée pour isoler les VFX). Cinq autres scénarios couvrent la Faille de translation : purement visuelle (expiration réelle), impact, portail lié, carte et coordonnées. Les quatre passages utilisent le franchissement normal du MJ et attendent une arrivée prête. Les portails temporaires sont supprimés via l'expiration normale, avec horloge avancée uniquement pour le nettoyage isolé des quatre longues failles ; le cas visuel valide l'expiration en temps réel. Les tests de permissions existants demeurent nécessaires, la macro ne simule pas un client joueur. Les compteurs catalogShots et riftsPassed sont séparés du compteur historique shotsFired. Chaque passage fournit handoff, waitingFrames, waitMs et readyMs. La matrice Chromium couvre les quatre configurations et conserve ses contrôles ; le plafond global augmente de cinq minutes pour la nouvelle charge, sans modifier les seuils de chaque étape. Les performances comparables doivent utiliser la même fixture et le sous-ensemble des anciennes étapes.

## V36 — même macro, mesure moins intrusive

Le scénario brume-macro-6 et ses 54 étapes, 62 tirs, 25 recettes et cinq failles sont conservés pour permettre une comparaison. Les compteurs numériques des frames sont stockés en vecteurs Float64 à disposition partagée, sans réduction de précision ni suppression de compteurs ; les exports restent des objets JSON ordinaires. Le résumé ne reconstruit pas les 7200 dictionnaires de compteurs, et la capture figée garde les vecteurs jusqu'à un export complet. traceStorage indique les octets des vecteurs seuls, le nombre enregistré/conservé et la troncature ; summaryWindow.actualSeconds indique la durée réellement conservée. Ces octets ne mesurent ni le tas total ni la VRAM. Le test unitaire couvre les changements de disposition, l'éviction, le clone et l'export JSON. Les essais prolongés A/B avec et sans profileur restent nécessaires.

### CI V36 : surveillance du rendu logiciel

Le 4 décembre 2026, les quatre jobs quick ont atteint le plafond de 900 s alors que les frames continuaient. Le watchdog Node distingue désormais le plafond global, l'inactivité (180 s), une étape inchangée (600 s en quick, 1800 s en standard) et une sonde Chromium sans réponse (60 s). Les sondes sont séquentielles ; les frames attestent de l'activité, pas de l'achèvement d'une étape.

Budgets initiaux en minutes (à calibrer sur des runs complets, ce ne sont pas des objectifs FPS) :

| Charge | Low | Medium | High | Custom |
| --- | ---: | ---: | ---: | ---: |
| quick | 40 | 55 | 90 | 40 |
| standard | 180 | 240 | 300 | 180 |

La CI automatique conserve les quatre profils quick ; le déclenchement manuel standard conserve les quatre profils à 54 étapes (62 tirs). Quick compte 49 étapes (12 tirs), avec les mêmes catégories de scénarios. Les deux vérifient exactement l'ordre et l'identité des étapes, les 25 recettes et cinq failles, ainsi que les assertions existantes. Aucune réduction de résolution, d'horizon ou d'effets. Les plafonds du job et de l'étape Actions laissent du temps au diagnostic et au nettoyage. Un timeout, un statut non réussi, une erreur navigateur ou un rapport absent font échouer le job. Un diagnostic de secours est écrit atomiquement pendant la surveillance ; il ne constitue jamais un rapport complet.

Variables optionnelles en secondes : `BRUME_STRESS_TIMEOUT_SEC`, `BRUME_STRESS_IDLE_SEC`, `BRUME_STRESS_STAGE_SEC`, `BRUME_STRESS_PROBE_SEC`. Les plafonds externes Actions restent applicables. Test du watchdog : `node tests/stress-watchdog.mjs`.

## Nexus 01 (historique de l'expérience)

Sélecteur Nexus OFF/ON, URL nexus=off/on, identifié dans les métadonnées et le rapport. Même macro et mêmes profils, aucune modification des campagnes. [Protocole de comparaison](nexus.md).

**Nexus 02 (expérience en validation)** : échantillons exacts compactés, lease privé pour l'installation, fusion des demandes en cours et éviction pondérée par coût/fréquence/taille/âge. Lors de cette phase, le cache était limité au stress lab. Tests de parité et reprise sur échec ajoutés. Mesures A/B, stabilité longue et architecture globale encore à vérifier. Voir [Nexus]( nexus.md).

**Nexus 03 (expérimental)** : pages d'échantillons naturels partagées entre variantes d'édition d'un chunk, préalimentation exacte du worker et lecture de lease résolue une fois par installation. Mesurer les transferts ajoutés et la rentabilité. Le partage des halos entre chunks, le scheduler global et les ressources GPU restent ouverts.

**Nexus 04 (expérimental)** : budget CPU coopératif avant préparation optionnelle d'un portail, estimations mesurées et vieillissement borné ; les traversées urgentes restent prioritaires. Ne pas assimiler cette heuristique au scheduler global ni à la suppression des appels GPU bloquants. Validation A/B requise.

## Nexus 04 — activation par défaut (2026-12-05)

Sur décision explicite de l'utilisateur, Nexus est activé dans le renderer MJ, invité et laboratoire, sans modification des formats ni des permissions. Le cache est local au renderer et libéré à sa destruction. `nexus=off` dans l'URL du jeu reste le mode témoin ; aucun paramètre de campagne n'est modifié. Les traces identifient le mode réellement utilisé. L'essai standard élevé A/B local a réussi 54/54 étapes dans chaque mode : 5 567 → 4 478 soumissions worker (-19,6 %), 205,69 → 204,38 FPS sur les 7 200 dernières images, pic de tas JS 906 → 1 159 Mo. Ce choix privilégie les économies de travail mesurées ; gain CPU net, mémoire après GC, tests longs et compatibilité en partie réelle restent à établir. La régression du test historique des pages d'annulation est corrigée en construisant réellement les trois tables attendues, y compris les hauteurs de demi-blocs, sans modifier l'assertion de trois reconstructions. Aucun changement de scénario : même macro A/B. Les tests navigateur vérifient le mode du renderer MJ/invité et du laboratoire.

## Explosion conventionnelle procédurale (2026-12-05)

La famille visuelle `blast` utilise une boule de feu basse et large, des lobes turbulents, des poussières rouge terre, un front radial irrégulier et les fragments 3D existants. L'identifiant unique de couche d'impact déjà transmis au joueur détermine la variation du noyau, de la turbulence, des proportions et de la poussière. Aucun hasard par image ; les relectures et le pool reproduisent la même graine. Les réglages de forme, dimensions, couleur du feu et durée restent respectés. Aucun changement de destruction, collision, dégâts, permissions, sauvegarde ou recette. Le nucléaire et le feu magique restent inchangés. La plume Quarks générique `blast_blast` est remplacée par les volumes existants ; le front optique est facultatif dès balanced et partage la limite existante de deux effets optiques ordinaires, avec front de poussière même en minimal. Pas de nouvelle texture ni géométrie par image. Les répétitions, salves et le catalogue du stress lab existant exercent déjà les impacts `blast` ; test dédié des graines, du pool et de la parité réseau, test de signature réelle WebGL ajouté. Validation matérielle et visuelle encore requise, notamment terrain irrégulier, charges simultanées et caméra dans l'effet. Les performances n'ont pas encore été mesurées.

## Détonation continue V2 (2026-12-05)

Les impacts sphériques/dômes des familles blast et fire utilisent désormais un volume continu à champ de densité, projection écran conservatrice et test de profondeur au premier échantillon visible, reprenant le principe du nucléaire sans tige ni couronne. Le feu refroidit rapidement, le champ de poussière rouge se propage horizontalement et persiste. Suppression des cartes de feu/fumée et bursts Quarks redondants pour ces impacts seulement ; les fragments, flash et front optique borné restent. Les formes personnalisées en colonne, cône, anneau, disque, cube et les flammes continues conservent leurs effets dédiés. 10–32 pas de densité selon qualité/proximité, aucun changement de gameplay. Les tests existants de particules sont maintenus sur les colonnes, et les nouvelles assertions vérifient le volume continu, son refroidissement et la parité des graines. Macro permanente déjà équipée de salves et des deux recettes. Rendu réel, occlusion partielle et performances matérielles à vérifier ; le raymarching peut être plus coûteux que les cartes remplacées.

## Détonation V3 — volutes divergentes (2026-12-05)

Le disque de densité V2 est remplacé par douze volumes à trajectoire propre (huit externes, quatre internes) et un noyau de feu bref. Les ellipsoïdes ont des hauteurs, rayons, retards, durées et couleurs distincts par graine d'impact. Érosion multi-échelle, gradient analytique, normales des lobes et extinction locale approximée produisent des creux sombres et des épaules éclairées. Le front de pression est plus fin et devance les poussières. Les uniformes sont réutilisés ; aucun nouveau mesh, aucune simulation physique, aucun changement des sauvegardes, règles ou permissions. Les budgets de pas et de réfraction restent inchangés, mais douze tests de densité par pas peuvent accroître le coût GPU. Les tests de trajectoires, luminosité initiale, contraste, couverture de silhouette et expiration renforcent le test WebGL existant. Les captures ne certifient pas le réalisme artistique ni l'adaptation à chaque pente : la poussière reste ancrée au point d'impact et l'occlusion par le terrain demeure approximative. Mesures avant/après et test matériel prolongé restent nécessaires. La macro permanente conserve les tirs classiques et de feu et les salves simultanées.

## Détonation V4 — densité et auto-ombrage (2026-12-05)

Le retour visuel V3 montre une sphère blanche et des nuages trop transparents. V4 superpose les densités des volutes voisines au lieu de prendre leur maximum, augmente leur extinction optique, resserre le départ des lobes et élargit leur recouvrement. Le bruit déformé multi-échelle creuse des replis plus fins ; l'ombrage interne approxime l'atténuation de la lumière par un ou deux échantillons des enveloppes selon la qualité, sans simulation physique. Le cœur reste orange et incandescent, le blanc est local et bref ; le halo sprite est réduit. Le nombre de pas de raymarch et la limite de réfraction restent inchangés, mais l'ombrage ajoute du travail GPU. Les tests existants sont renforcés par la connexité des lobes, l'opacité réelle des pixels, et des captures en contexte de terrain voxel sous un second angle. Aucun changement de règles, permissions, format ou recette ; les salves existantes du stress lab restent le scénario de charge. Le réalisme, l'occlusion partielle et le coût matériel doivent encore être vérifiés. Ce n'est pas une simulation de fumée ni un terrain-following exact.

## Détonation V5 — séparation temporelle et flottabilité visuelle (2026-12-05)

Inspiration infographique : Fedkiw, Stam, Jensen, Visual Simulation of Smoke (SIGGRAPH 2001), https://graphics.stanford.edu/papers/smoke/ ; Nguyen, Fedkiw, Jensen, Physically Based Modeling and Animation of Fire (SIGGRAPH 2002), https://graphics.stanford.edu/~henrik/papers/fire/ . L'animation normalisée utilise une expansion initiale rapide, un noyau incandescent qui s'élève et refroidit, huit lobes de poussière proches du sol qui se tassent et quatre lobes de suie grise ascendants. Les champs optiques de poussière et de fumée sont pondérés séparément ; advection analytique et rotation locale du bruit, sans résoudre les équations des fluides. Le front de pression visuel précède les poussières. Paramètres purement artistiques, aucune prédiction physique de détonation ni changement des dégâts, durée configurée, sauvegardes ou permissions. Les budgets de pas, de ressources et de réfraction restent inchangés. Tests de montée, séparation des hauteurs, refroidissement, expansion et captures WebGL à six instants et deux angles ; les salves du stress lab restent le scénario de charge. Le réalisme en campagne, l'occlusion par le relief et le coût GPU matériel restent à vérifier.

## Détonation V6 — entraînement visuel et volutes continues (2026-12-05)

Le retour V5 révèle un anneau trop symétrique et une masse de fumée détachée. V6 conserve les douze enveloppes, mais échelonne les hauteurs des quatre wakes, déforme latéralement les trajectoires et étend les enveloppes basses de fumée vers les poussières. Chaque lobe mélange deux densités avec une pondération continue, la suie inférieure étant teintée par la terre. Le noyau incandescent est légèrement décentré, le bruit déformé et l'échantillonnage écran moins périodique. Aucune nouvelle passe GPU, mêmes plafonds de raymarch, pas de simulation de fluides ni de changement des règles/permissions/sauvegardes. Les tests de montée conservent la séparation des centres et ajoutent le recouvrement vertical, la variation des hauteurs et le mélange des matières ; le test Chromium mesure la composante opaque principale à 0,8 s et conserve les captures aux six instants et deux angles. L'objectif est artistique, non une prédiction physique. La macro permanente couvre déjà les salves blast/fire ; le coût réel et l'occlusion partielle sur relief restent à mesurer. La connexité verticale est une approximation et ne garantit pas la connexité 3D complète.
