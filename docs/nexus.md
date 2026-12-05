# Nexus : expérience 01 — mutualisation exacte des résultats de chunks

Historique : expérience initiale sur experiment/nexus, fusionnée ensuite dans main.
Hypothèse : une demande de préparation terrain V5 identique provenant d'une
scène portail ou de la scène principale doit réutiliser le résultat déjà
calculé plutôt que rappeler le worker. Le moteur possède déjà des caches
d'index, des workers et un cache serveur : cette expérience complète ces
mécanismes sans les remplacer.

## Contrat et limites

- Cache partagé par les deux cores du renderer, uniquement dans le laboratoire
  isolé à l'origine, activé par nexus=on. OFF conserve le chemin existant.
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

## Nexus 02 — Lease / Factor / Entropy (prototype)

Les huit valeurs continues restent Float64, les deux identifiants utilisent UInt8 (type eau +1, y compris -1). Pour 324 cellules, 25 920 -> 21 384 octets (-17,5 %), hors métadonnées. Le cache conserve le backing privé ; installNaturalChunk lit directement les valeurs. Les objets rectangles/parois restent clonés, car leur immuabilité générale n'est pas prouvée. Un appel externe à samples reçoit une copie défensive. Pas de SharedArrayBuffer requis. Les buffers sont libérés par le GC après la dernière référence ; le plafond du cache n'inclut pas les leases encore détenus après éviction.

Les demandes simultanées identiques rejoignent un calcul en cours entre les cores. Une annulation retire le consommateur ; un échec ou la destruction du worker propriétaire libère les attentes et autorise un nouveau calcul. Aucun changement des formats de sauvegarde ou de transport serveur. Budget de publication inchangé. Le cache expérimente une éviction par densité de bénéfice (latence worker observée, fréquence bornée, taille et ancienneté), non une politique optimale démontrée. La latence worker inclut les files et ne mesure pas le CPU. Les compteurs nexusCoalesced, nexusJoined, nexusJoinFailures, nexusFlights, nexusLeaseReads, nexusSampleCopies, nexusSampleBytesSaved, nexusWorkerElapsedMs permettent de mesurer les compromis. ON active les trois mécanismes ensemble ; OFF reste le témoin. Les interrupteurs indépendants et les phases Lattice/Delta/Chronos/GPU/Prime restent à développer. Le test ajoute parité bit à bit des échantillons, absence de copie numérique sur installation, échec propriétaire et annulation. Aucun gain matériel présumé. La comparaison Nexus 01 ON (1930 hits / 6276 demandes, pic tas 1,387 Go) reste indicative en l'absence de OFF contrôlé.

## Nexus 03 — Lattice/Delta, première séparation des dépendances

La page naturelle brute est identifiée séparément par coordonnées du chunk et générateur V5 exact. Les variantes d'éditions locales conservent leurs rectangles/parois indépendants, mais partagent une page numérique si toutes les valeurs sont identiques. Une absence de résultat complet peut envoyer une copie de la page naturelle au worker local ; celui-ci prime son cache de cellules et recalcule les seuls dérivés sensibles aux modifications, puis retransfère le buffer. Les copies et transferts restent comptabilisés. L'identité de la graine, les hauteurs, le climat et les règles de collision ne changent pas. Le budget 32 Mio continue à comptabiliser conservativement la page par variante ; nexusPackedSampleBytes compte les pages physiques détenues par le cache, pas les leases évincés. Les compteurs nexusRawSamplePages, nexusRawSampleShares, nexusRawSampleMismatches, nexusSeedCopies et nexusSeedTransferBytes mesurent le mécanisme. Cette phase ne fusionne pas encore les halos entre chunks voisins et ne constitue pas un graphe global de dépendances. Les tests comparent le résultat du worker préalimenté au calcul intégral, vérifient l'isolation du générateur et les évictions. A/B navigateur indispensable : le préchargement ajoute un transfert aller et son coût peut dépasser les calculs évités.

## Nexus 04 — budget temporel coopératif (premier sous-ensemble de Chronos/Prime)

Le renderer expérimental mesure le temps déjà dépensé dans l'image principale avant d'accepter une tranche de préparation d'un portail. L'estimation par classe cold/warming/refresh est mise à jour après exécution. Une demande optionnelle trop tardive est différée, avec une dette plafonnée à 64 ms lors de demandes répétées. Traversée, route et approche imminente passent toujours ; les autres appelants, notamment les failles, gardent la priorité par défaut. La disponibilité, les autorisations, les collisions et la promotion ne changent pas. Une ancienne destination n'est pas exposée lors d'un report de la nouvelle. Le budget est une heuristique CPU coopérative, non un ordonnanceur global et non une garantie de durée WebGL. Les compteurs nexusBudget* mesurent demandes, reports, priorités, dette et coûts. Tests déterministes du budget et de son intégration au pool. Les tests navigateur et la comparaison contrôlée restent indispensables, car ce report peut allonger une préparation non urgente.

## Validation avant fusion

Le workflow de la branche exécute d'abord les quatre programmes ciblés (parité des chunks, workers, budget, portails), puis la suite npm test complète et huit tests Chromium (faible/moyen/élevé/personnalisé × OFF/ON), même macro rapide, sans publication sur Pages. Les reports sont exportés même en cas d'échec. Le rendu logiciel CI n'est pas une référence de FPS. Les tests longs et la mesure matérielle A/B standard restent à effectuer avant de déclarer les gains ou l'architecture complète validés. La fusion dans main est conditionnée à la fin du chantier et aux validations nécessaires.

## Nexus 04 — activation par défaut (2026-12-05)

Sur décision explicite de l'utilisateur, Nexus est activé dans le renderer MJ, invité et laboratoire, sans modification des formats ni des permissions. Le cache est local au renderer et libéré à sa destruction. `nexus=off` dans l'URL du jeu reste le mode témoin ; aucun paramètre de campagne n'est modifié. Les traces identifient le mode réellement utilisé. L'essai standard élevé A/B local a réussi 54/54 étapes dans chaque mode : 5 567 → 4 478 soumissions worker (-19,6 %), 205,69 → 204,38 FPS sur les 7 200 dernières images, pic de tas JS 906 → 1 159 Mo. Ce choix privilégie les économies de travail mesurées ; gain CPU net, mémoire après GC, tests longs et compatibilité en partie réelle restent à établir. La régression du test historique des pages d'annulation est corrigée en construisant réellement les trois tables attendues, y compris les hauteurs de demi-blocs, sans modifier l'assertion de trois reconstructions. Aucun changement de scénario : même macro A/B. Les tests navigateur vérifient le mode du renderer MJ/invité et du laboratoire.

## Trinity 01 — admission sélective et mesure du travail (2026-12-05)

Nexus reste activé par défaut. Trinity limite les nouvelles entrées à usage unique à une probation de 128 entrées : après saturation, une première demande sur huit renouvelle cette fenêtre, une demande répétée peut rejoindre le cache principal. L'historique indicatif est borné à 4 096 empreintes ; une collision d'empreinte ne peut influencer que l'admission, jamais l'identité exacte d'un résultat. Les refus précèdent les copies/compactages. Le choix de victime parcourt au plus 16 entrées anciennes plutôt que 512 ; le budget existant de 32 Mio/512 entrées demeure. Les compteurs nexusAdmission*, nexusProbationEntries et nexusVictimChecks permettent de vérifier les compromis (une baisse du taux de hit reste possible). La télémétrie chunkWork* agrège les soumissions et les résultats des deux cores, ON comme OFF. chunkWorkLocalMs additionne les durées mesurées autour du calcul dans les workers locaux, pas le temps CPU OS ; les latences réseau et transport sont distinguées. `trinity=off&nexus=on` conserve la politique Nexus 04, `nexus=off` reste le témoin sans cache. La macro permanente conserve les mêmes parcours, revisites, éditions et portails pour comparaison contrôlée. Tests de parité sur parcours à usage unique, réadmission, capacité, évictions et mesure des workers natifs. Aucun changement de règles, sauvegardes, permissions ou effets visuels. Aucun gain matériel garanti ; mesurer aussi le taux de hit, la mémoire et les délais de portails. La redistribution globale CPU/GPU et le graphe différentiel restent des travaux futurs.

## Trinity Flow 02 — calcul groupé, transport exact et budget (2026-12-05)

Trinity 01 est conservé. Flow 02 est activé par défaut avec Nexus et Trinity ; `flow=off` revient à Trinity 01, `trinity=off` à Nexus 04, `nexus=off` au témoin. Le champ nexusBuild de la trace identifie le mode effectif. Ada : le worker parcourt le halo brut 18×18 par les neuf chunks propriétaires, conserve les indices de sortie et les valeurs Float64 exactes ; 324 accès à la table de chunks deviennent neuf pour cette seule boucle non préalimentée, sans prétendre réduire d'autant le calcul de génération. Victor : les couleurs Float32 répétées des secteurs d'horizon sont transportées en palette et indices Uint8 si le format est plus petit, sinon RGB brut. Aucun arrondi supplémentaire ; expansion au moment de publier le secteur, pas de changement de couleur ni de shader. Sarah : la préparation facultative de portail tient compte de l'estimation complète plafonnée au budget disponible, plutôt qu'à un quart d'image ; les traversées urgentes et la dette de 64 ms gardent leur passage. C'est coopératif et ne préempte pas WebGL. Compteurs chunkWorkSampleCells, chunkWorkSampleChunkLookups, horizonWorkerPaletteSavedBytes, horizonWorkerPaletteBatches, nexusBudget*. Les mêmes parcours, revisites et portails de la macro permanente restent inchangés pour A/B. Tests de parité du terrain édité, générateurs, limites, workers natifs, palettes et transformations exactes, réutilisation différentielle de secteurs, budget urgent et vieillissement. Aucun changement de sauvegarde, permissions, règles, explosions ou réglages graphiques. Le coût net CPU/GPU, les délais de portail, la mémoire et la stabilité prolongée restent à mesurer ; ce lot ne met pas en œuvre un graphe de dépendances global, un SharedArrayBuffer ou une conservation supplémentaire de scènes.


## Trinity Flow 03 — protection du cache et lissage des portails (2026-12-05)

Flow 02 est la base retenue (946 dépassements de 16,7 ms contre 1 010 OFF, pic de tas JS 1,101 Go contre 1,378 Go OFF, un essai par mode). Flow 03 conserve les palettes exactes et le halo groupé. Les admissions froides ne peuvent plus évincer des entrées promues ; les demandes répétées restent admissibles. Un seul dépassement facultatif forcé par vieillissement est admis par image, hors traversées urgentes ; cela ne préempte pas un appel synchrone et peut augmenter l'attente de certaines préparations. Le préchauffage GPU réutilise les représentants déjà calculés et évite le parcours de premier plan inutile en mode joueur ou retenu. Compteurs nexusAdmissionProtected et nexusBudgetAgedDeferred. `flow3=off` permet de retrouver Flow 02 ; les anciens contrôles restent disponibles. La macro permanente reste identique pour comparaison ; les tests ciblés couvrent admission, parité, progression du budget et restauration GPU. Aucun changement de qualité, sauvegarde, collision ou permission. Les pics relief/occlusion, impacts et ombres restent à traiter séparément. Validation CI et mesures matérielles requises avant toute affirmation de gain.
