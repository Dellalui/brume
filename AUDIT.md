# Journal des audits techniques de Brume

Ce document est l'index permanent des audits. Chaque audit est un instantané daté, lié à un commit précis, avec ses preuves et limites. Il ne faut pas écraser un ancien rapport pour faire disparaître un problème : ajouter un nouveau rapport et mettre à jour le suivi.

## Historique

| Date (Europe/Paris) | Révision auditée | Rapport | Validation connue |
| --- | --- | --- | --- |
| 2026-11-30 | [`7fc0b8b`](https://github.com/Dellalui/brume/commit/7fc0b8b0cec6bdcf37a315bc7da709fc45c64b38) | [Audit initial complet](docs/audits/2026-11-30.md) | [174/174 programmes, WebGL et Pages OK](https://github.com/Dellalui/brume/actions/runs/46430291531) |
| 2026-12-02 | [`be44ff9`](https://github.com/Dellalui/brume/commit/be44ff9e2df6ae64a49a54ecb57b7185d702a6c0) | [Audit de performance à qualité constante](docs/audits/2026-12-02.md) | [191/191, WebGL et Pages OK](https://github.com/Dellalui/brume/actions/runs/46711378126), performance matérielle non mesurée |
| 2026-12-02 | [`847576e`](https://github.com/Dellalui/brume/commit/847576e01c5c08f0c90211ca9d3fdc1cbf1afd10) | [Retour par portail](docs/audits/2026-12-02-02.md) | 7 programmes ciblés réussis, mesure matérielle en attente |

## Suivi des priorités

Ces états décrivent le dernier audit, pas nécessairement le code futur. Un constat passe à « corrigé et vérifié » uniquement avec un commit et une preuve.

| ID | Priorité | Sujet | Dernier état documenté |
| --- | --- | --- | --- |
| A-001 | P0 | Export/import complet et récupération des campagnes | En cours : [mode serveur et JSON portable](docs/server-storage.md), validation réelle et limites restantes |
| A-002 | P1 | Quotas, erreurs IndexedDB, écritures concurrentes | En cours : conflits de révision serveur, quotas/erreurs mode autonome à traiter |
| A-003 | P1 | Cohérence du déploiement et contrôles navigateur avant main | Ouvert |
| A-004 | P1 | Coût géométrique de la forêt à 64–128 chunks | Mode voxel fixe confirmé au 02/12; mesure actuelle nécessaire |
| A-005 | P1 | Pics CPU/GPU, publication des secteurs et impact d'une édition | Publication voxel et wet path synchrones. [Portails](docs/audits/2026-12-02-02.md) : isoler préchargement, interface et extension de région. |
| A-006 | P1 | Cohérence terrain, visée, collisions et persistance | À renforcer |
| A-007 | P1 | Mémoire longue durée et coûts cachés des caches | Budgets locaux présents; comptabilité globale et plateau à mesurer |
| A-008 | P2 | Qualité visuelle du feuillage et ombres | À mesurer |
| A-009 | P2 | Modularisation editor/scene et contrats de révision | Ouvert |
| A-010 | P2 | Robustesse du chargement et accessibilité de l'interface | Ouvert |
| A-011 | P2 | Ressources, poids des textures et démarrage à froid | À mesurer |
| A-012 | P1 | Sécurité des données importées, dépendances et pipeline | Ouvert |
| A-013 | P2 | Versionnement, licences, livraison reproductible | Ouvert |
| A-014 | P2 | Lisibilité des capacités VTT et frontières MJ/joueur | Ouvert |
| A-015 | P1 | Banc de performance reproductible et non-régression | Ouvert; priorité de l'audit du 02/12 |
| A-016 | P1 | Invalidation des ombres par état exact | À mesurer |
| A-017 | P1 | Eau, reflets et résidence des cibles | À mesurer |
| A-018 | P1 | Coût GPU des volumes VFX et du ciel | À mesurer |
| A-019 | P2 | Travail répété CPU et réseau/visibilité serveur | À mesurer |
| A-020 | P2 | Coordination et transferts des workers | À mesurer |

P0 : protection des données ou blocage majeur à traiter avant de nouveaux travaux risqués. P1 : risque important pour la fiabilité, la sécurité ou l'expérience. P2 : amélioration planifiée. P3 : entretien non urgent. La priorité n'est pas une preuve d'exploitabilité ou de panne.

## Ajouter un audit

1. Relever le SHA de main et la dernière révision effectivement publiée. Lire le dernier rapport.
2. Copier [le modèle](docs/audits/TEMPLATE.md) dans `docs/audits/AAAA-MM-JJ.md` (suffixe `-02`, etc. si plusieurs audits le même jour).
3. Distinguer preuves de CI, lecture du code, observations utilisateur et mesures reproduites. Noter les machines, paramètres, scénarios, limites.
4. Reprendre les IDs existants pour suivre les problèmes ; ajouter de nouveaux IDs si nécessaire. Pour chaque fermeture : commit, test, mesure ou reproduction.
5. Ajouter une ligne à cet index, actualiser la table de suivi et le lien « dernier audit » du [README](README.md).
6. Vérifier les liens et ne publier ni campagne personnelle ni secret. Les rapports restent dans Git, sans modifier inutilement le runtime.

Faire un nouvel audit après les changements importants de moteur ou de stockage, et comparer les mêmes scénarios plutôt que les seuls FPS instantanés.

### Suivi V33 (proposition de correction)

- A-005/A-016 : réduction du lot de préchauffage des portails et étalement des ombres de démarrage à froid ; vérification navigateur et comparaison matérielle requises. Ne pas considérer les pics WebGL résolus avant mesure.
- A-015 : matrice graphique faible/moyenne/élevée/personnalisée, charge indépendante, métadonnées et percentiles bas. CI fonctionnelle, pas de seuil FPS universel. A-007/A-017/A-020 restent ouverts ; aucune preuve de plateau RAM/VRAM.

### V34 — Forêt organique et travail visuel sélectif (en validation)

A-004 : génération cubique suspendue pour les nouvelles cartes, moteur historique conservé. A-005 : préchargement lointain hors vue restreint. A-015 : fixture organique et recherche de cible libre, mode historique reproductible. A-016 : horizon moyen progressif. Les échecs CI V33 (timeout Chromium et visibilité tempête multijoueur) ainsi que le plantage faible rapporté restent à reproduire et valider ; aucune clôture sans résultats.

### V35 — portails et recettes de lancer (en validation)

A-005/A-016 : pic de traversée 1680,3 ms, dont liquides 641,3 ms ; préparation distante 235,3 ms. Priorités de préparation, attente bornée et cache hydraulique exact à froid étendu au premier plan MJ libre. A-015 : 25 recettes et cinq modes de faille supplémentaires, diagnostics de passage. Aucune conclusion de performance ou de résolution complète des bugs visuels avant traces et tests.

### V36 — portails progressifs et mémoire (en validation)

A-005/A-016 : trace V35 14,64 s de disponibilité forêt, 1095 ms de blocage répété ; premier horizon organique réduit, garde-fou de terrain et préchauffage raster minimal. A-007/A-015 : pic tas 2,97 Go ; compteurs compacts sans perte, réinitialisations ciblées de l'historique et moins d'allocations d'entrées temporaires lors de restauration. Aucune conclusion de fuite ou de gains sans mesure. Les tests fonctionnels Chromium et l'anomalie tempête restent ouverts.

### Nexus 01 — hypothèse de mutualisation (branche expérimentale)

A-005/A-007/A-020 : cache LRU exact des résultats de chunks entre cores, comptabilité estimée et mesures de lookup/stockage. Les gains sont inconnus ; la mémoire supplémentaire et les clonages pourraient annuler les économies. Tests de parité et microbenchmark, A/B matériel requis. [Protocole](docs/nexus.md).

**Nexus 02 (expérience en validation)** : échantillons exacts compactés, lease privé pour l'installation, fusion des demandes en cours et éviction pondérée par coût/fréquence/taille/âge. Lors de cette phase, le cache était limité au stress lab. Tests de parité et reprise sur échec ajoutés. Mesures A/B, stabilité longue et architecture globale encore à vérifier. Voir [Nexus]( docs/nexus.md).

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

## Trinity 01 — admission sélective et mesure du travail (2026-12-05)

Nexus reste activé par défaut. Trinity limite les nouvelles entrées à usage unique à une probation de 128 entrées : après saturation, une première demande sur huit renouvelle cette fenêtre, une demande répétée peut rejoindre le cache principal. L'historique indicatif est borné à 4 096 empreintes ; une collision d'empreinte ne peut influencer que l'admission, jamais l'identité exacte d'un résultat. Les refus précèdent les copies/compactages. Le choix de victime parcourt au plus 16 entrées anciennes plutôt que 512 ; le budget existant de 32 Mio/512 entrées demeure. Les compteurs nexusAdmission*, nexusProbationEntries et nexusVictimChecks permettent de vérifier les compromis (une baisse du taux de hit reste possible). La télémétrie chunkWork* agrège les soumissions et les résultats des deux cores, ON comme OFF. chunkWorkLocalMs additionne les durées mesurées autour du calcul dans les workers locaux, pas le temps CPU OS ; les latences réseau et transport sont distinguées. `trinity=off&nexus=on` conserve la politique Nexus 04, `nexus=off` reste le témoin sans cache. La macro permanente conserve les mêmes parcours, revisites, éditions et portails pour comparaison contrôlée. Tests de parité sur parcours à usage unique, réadmission, capacité, évictions et mesure des workers natifs. Aucun changement de règles, sauvegardes, permissions ou effets visuels. Aucun gain matériel garanti ; mesurer aussi le taux de hit, la mémoire et les délais de portails. La redistribution globale CPU/GPU et le graphe différentiel restent des travaux futurs.

## Trinity Flow 02 — calcul groupé, transport exact et budget (2026-12-05)

Trinity 01 est conservé. Flow 02 est activé par défaut avec Nexus et Trinity ; `flow=off` revient à Trinity 01, `trinity=off` à Nexus 04, `nexus=off` au témoin. Le champ nexusBuild de la trace identifie le mode effectif. Ada : le worker parcourt le halo brut 18×18 par les neuf chunks propriétaires, conserve les indices de sortie et les valeurs Float64 exactes ; 324 accès à la table de chunks deviennent neuf pour cette seule boucle non préalimentée, sans prétendre réduire d'autant le calcul de génération. Victor : les couleurs Float32 répétées des secteurs d'horizon sont transportées en palette et indices Uint8 si le format est plus petit, sinon RGB brut. Aucun arrondi supplémentaire ; expansion au moment de publier le secteur, pas de changement de couleur ni de shader. Sarah : la préparation facultative de portail tient compte de l'estimation complète plafonnée au budget disponible, plutôt qu'à un quart d'image ; les traversées urgentes et la dette de 64 ms gardent leur passage. C'est coopératif et ne préempte pas WebGL. Compteurs chunkWorkSampleCells, chunkWorkSampleChunkLookups, horizonWorkerPaletteSavedBytes, horizonWorkerPaletteBatches, nexusBudget*. Les mêmes parcours, revisites et portails de la macro permanente restent inchangés pour A/B. Tests de parité du terrain édité, générateurs, limites, workers natifs, palettes et transformations exactes, réutilisation différentielle de secteurs, budget urgent et vieillissement. Aucun changement de sauvegarde, permissions, règles, explosions ou réglages graphiques. Le coût net CPU/GPU, les délais de portail, la mémoire et la stabilité prolongée restent à mesurer ; ce lot ne met pas en œuvre un graphe de dépendances global, un SharedArrayBuffer ou une conservation supplémentaire de scènes.


## Prototype — sphère de protection à l’arrivée d’une faille (2026-12-05)

Dans le compositeur de la **Faille de translation**, activer « Sphère de protection à l’arrivée ». Le mode impose le point visé par projectile ; traverser la faille déclenche une sphère fixe, de rayon 10 cases et de durée 25 s par défaut. Les tirs depuis la sphère sont autorisés par défaut, réglables indépendamment. La sortie du propriétaire (caméra libre MJ), le changement de carte/niveau ou l’expiration détruisent le volume. Les héros constituent provisoirement la catégorie alliée ; les déplacements tactiques des ennemis/PNJ sont filtrés, avec possibilité d’évacuer un occupant déjà présent. Les tirs et sorts utilisant la file de projectiles sont interceptés à la frontière ; les impacts destructifs extérieurs ne sélectionnent plus les points protégés. Le contrat de protection couvre aussi le corps à corps, mais le moteur ne possède pas encore de résolution automatique des attaques/PV ; aucune invulnérabilité multijoueur ni protection contre une édition directe du MJ n’est garantie. La sphère active est transitoire et locale au navigateur, non sauvegardée ; les champs facultatifs de recette/portail restent compatibles avec les anciennes données. La faille classique ne change pas. Le rendu utilise un seul maillage translucide, libéré à la fermeture. Le laboratoire `?stress=1&run=0&shield=on` ajoute le scénario `17c5-sphere-tp` dans l’arène ; le mode historique reste inchangé pour comparaison. Le navigateur automatisé accepte `BRUME_STRESS_SHIELD=on`. Les tests unitaires et d’intégration sont découverts par `npm test`. Validation WebGL, multijoueur, attaques de mêlée et mesures de performances restent ouvertes.


## Prototype — portail sphérique immersif (2026-12-05)

Le compositeur Faille de translation propose trois modes exclusifs : classique, bouclier à l’arrivée, portail sphérique immersif. Le troisième lance le projectile vers un point de la carte courante, ouvre autour de la caméra MJ une sphère fixe (10 cases, 25 s après préparation par défaut), et attend un franchissement intérieur→extérieur. La translation conserve le décalage sur la paroi et l’orientation ; les collisions source et destination restent vérifiées, une sortie obstruée est refusée. Échap/clic droit annule sans déplacer la caméra. Le moteur secondaire existant fournit une capture projective réelle de la destination (une vue, plafonnée à environ 30 Hz, résolution selon qualité des portails), partagée entre la surface sphérique extérieure et la projection analytique intérieure sans occultation par le sol source. La reprojection entre captures n’est pas une reconstruction 3D exacte ; des décalages visuels restent possibles en mouvement rapide. Les tirs rayonnés autorisés franchissent la paroi vers la destination par la même translation ; protection entrante et tirs sortants sont indépendants. Les tirs A→B scriptés ne sont pas téléportés. Les protections réutilisent les règles du bouclier local (pas d’invulnérabilité de mêlée/PV ou d’autorité multijoueur). La sphère optique est privée au navigateur MJ, non persistante, ne prend pas en charge les destinations inter-cartes et n’est pas publiée aux autres clients ; les anciens formats et modes restent disponibles. Les collisions de déplacement dans le volume restent celles du monde source jusqu’à la translation, même si celui-ci est masqué optiquement. Les ressources de capture sont libérées à la fermeture. Compteurs riftVolumeCaptures/Active/Pixels. Le laboratoire `?stress=1&run=0&volume=on` ajoute `17c6-portail-spherique`, vérification intérieure/extérieure et traversée ; `shield=on` peut être combiné, macro historique inchangée sans ces options. La CI navigateur de qualité medium exécute les deux options ; les autres qualités conservent le parcours historique. Trois nouveaux programmes testent géométrie/état, projection/restauration GPU simulée et file réelle de projectiles. Le premier est passé localement sur les blobs Git vérifiés. Clonage complet impossible (DNS), intégration, rendu réel, mesures matérielles et stabilité prolongée non encore validés. Deux régressions CI préexistantes identifiées (fixture VM de changement de mode sans fermeture de bouclier ; clés de télémétrie Nexus absentes du contrat de test de matrice) sont corrigées dans les tests sans réduire les assertions de comportement.
