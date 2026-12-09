# Audit natif — étape 01 (2026-12-09)

## Périmètre
Nouvelle prairie native indépendante, sans modifier le runtime Web. Références lues : chunk-index, navigation, blocks, surface-textures, provenance des matériaux, workflow Web. Texture Grass004 originale réutilisée.

## Choix et limites
Bevy 0.15.3 choisi pour le socle PBR/wgpu, version explicite pour stabiliser les API. Le noyau pur Rust est indépendant du renderer. Le terrain plat n'a ni modifications ni stockage ; hauteur 0, caméra limitée à 1,7–160 unités. Horizon par défaut ±12 chunks, cinq charges. Un seul mesh, matériau et texture, réutilisation d'entités, origine flottante. Mipmaps produites au lancement (filtrage de l'image sRGB simplifié), pas de mélange stochastique Web à cette étape. Pas de comparaison FPS équivalente possible sans exécution graphique et scène identique.

## Tests
12 tests unitaires écrits : bornes/coordonnées, cinq charges, immobilité, bandes de streaming, diagonale, saut, redimensionnement/bords, origine flottante, déplacement/altitude, orientation/entrée invalide, géométrie/UV, stress déterministe. Un exécutable de stress et le mode de vol automatique sont inclus. Aucune compilation ou mesure matériel effectuée dans l'environnement d'auteur dépourvu de Cargo ; la CI et le PC de référence doivent fournir les preuves. Ne pas considérer les tests comme réussis avant leur exécution.

## Critères d'acceptation
- Compilation native réussie, tests purs réussis.
- Rendu réel de la texture, sol continu, caméra fluide, horizon sans fentes pendant vol et changement d'origine.
- Aucun accroissement permanent du nombre de chunks/entités à charge fixe ; compteur de recyclage augmente.
- Bench CPU planner et test graphique long, mesure de mémoire réelle et de FPS sur machine de référence.
- Aucun changement des sauvegardes ou de main ; aucune fusion.

## V0.1.1 — saccades perçues malgré ~100 FPS

Observation utilisateur : le déplacement semble saccadé malgré le compteur. Pas de trace de frame pacing ou mesure matérielle avant modification ; la cause précise n'est pas établie. La CI core de a92cafc a terminé avec succès (tests et stress CPU).

Hypothèses issues de la lecture du code : FPS moyennés sans percentiles ; parcours F6 à pas entiers ; calcul complet de la couverture aux frontières ; rebase possible en oscillant à la frontière de 64 chunks ; coût ECS/rendu des centaines d'instances ; présentation non synchronisée sur certains écrans. Correctifs : temps réel, intégration continue indépendante du FPS, interpolation F6, streaming par bandes, rebase à hystérésis, rectangle plat groupé avec mode historique A/B, menu et diagnostics d'intervalles d'image.

Tests supplémentaires écrits : 3 réglages, 5 mouvement, 2 diagnostics, 3 streaming/géométrie et 1 test ECS de clic menu. Exécution à vérifier dans la CI ; pas de benchmark graphique réalisé ici. Ne pas confondre deux triangles géométriques résidents avec une mesure de draw calls. F6 et les cinq charges restent disponibles ; la scène est volontairement limitée à la prairie. Aucun changement de sauvegarde, réseau ou main.

Les traces refusent les réglages non mesurés ; les compteurs CPU sont remis à zéro au changement de profil. Le rectangle de rendu est recréé uniquement quand ses dimensions changent afin de recalculer la boîte englobante Bevy.

## Décision de périmètre — planètes (2026-12-09)

Le créateur demande que la possibilité de créer des planètes devienne un critère majeur de l'architecture native. Le code courant reste limité à une grille horizontale de 262144 unités, coordonnées de chunks i32, positions globales f64 et rendu relatif f32. Le rendu adaptatif n'est pas encore implémenté. Le contrat proposé est documenté dans [architecture spatiale](docs/spatial-architecture.md), et la roadmap priorise la validation du socle avant N02. Cette intervention est exclusivement documentaire : aucun code, test, workflow, sauvegarde ou résultat de performance n'a été changé. Les décisions de projection, de format, de rayon et de gravité ne sont pas encore validées en exécution.

## V0.2.0 — premier prototype voxel hybride

Décision explicite : remplacer la piste cube-sphère pour la matière par la grille cartésienne à pas constant et la surface à facettes. Prairie et réglages précédents conservés. La CI du commit 273e785 a terminé avec succès (noyau, stress plat, tests viewer et compilation Windows).

Nouveaux modules : planet.rs (classification octree, maillage déterministe, champ radial, vol), planet_view.rs (worker permanent, canal borné, installation et ressources de scène), stress_planet.rs (CPU). Menu à quatre cartes, navigation radiale, diagnostics/export séparés. Le rayon par défaut est 64 unités ; deux autres préréglages R32 et R128. Chute libre G et vol assisté sont des choix de prototype. Pas de corps physiques, pas de collisions par facette, pas de construction, pas de stockage.

Un calcul indépendant JavaScript reproduisant les cellules et les coupes, exécuté pendant cette intervention, a compté 80/296/1184 chunks frontière et 115368/461520/1846704 triangles respectivement pour R32/R64/R128. La petite sphère R16 donne 28632 triangles et zéro arête non-manifold (chaque arête non orientée utilisée deux fois). Ce sont des contrôles de référence, pas l'exécution des tests Rust ni une mesure de GPU. Les données sommet non indexées représentent théoriquement 15,8/63,4/253,6 Mio, hors ressources GPU/CPU supplémentaires, allocation et texture. La R128 est une charge de stress, pas un objectif de production.

Neuf tests purs écrits (bornes, grille, octree équivalent au scan, déterminisme, fermeture, gravité, tours, espace, chute) et deux tests viewer (sélection menu et annulation de génération). Le stress CPU des trois tailles teste les comptes exacts, la géométrie et les invariants de mouvement pendant 216000 ticks. Aucune exécution Rust locale, absence de Cargo. La CI de cette version doit établir les résultats. Aucune performance GPU ou RAM mesurée. La scène conserve toute sa surface après chargement : pas de streaming/LOD adaptatif ni d'exploration souterraine. Voir [détails et recette](docs/hybrid-planets.md). Aucun changement de main.

## V0.2.1 — irrégularités visuelles de surface

Captures R64 fournies par le créateur : terrasses concentriques et motifs de damier visibles selon l'orientation. HUD : 100 FPS moyens mais 1 % low de 33 FPS, p95 30,28 ms, p99 30,44 ms, max 30,97 ms. 296/296 chunks, 461520 triangles ; la correction visuelle ne traite pas à elle seule les intervalles d'image. CI V0.2.0 vérifiée : core et Windows réussis.

Le code précédent coupait les arêtes à 50 % et projetait les UV sur un axe sélectionné par la normale de la facette, avec éclairage par normale plate. Révision : interpolation signée à 85 %, 15 % de biais au milieu conservé, ordre canonique des arêtes, shader embarqué à trois projections en espace du corps et lumière mêlant normale radiale et facette (22 %). Aucun changement de taille de cellule, classification, nombre de triangles, caméra, gravité ou prairie. Les pourcentages sont des choix esthétiques réversibles, non des mesures. Un test de régression de l'erreur quadratique radiale est ajouté et le test de fermeture est adapté aux nouvelles positions en gardant les comptes et les contraintes de normales. CI à vérifier, shader GPU et captures réelles non validés ici ; les lectures de texture supplémentaires peuvent avoir un coût. Les mesures de la capture initiale ne sont pas un benchmark comparatif.

Contrôle indépendant R16 exécuté : 28632 triangles, zéro arête ouverte, écart radial max 0,123 unité, erreur RMS de coupe réduite d'environ 84,4 %. Ajout d'un scénario GPU opt-in (capture réelle R32, contrôle de couverture herbe, image exportée) et workflow graphique séparé, exécutés par la CI après publication, pas localement. Le contrôle ne certifie pas l'esthétique ou les coutures à tous les angles.

## V0.3.0 — système planétaire simple

Demande validée : Soleil sans déformation éclairant, Lune sans cratères en orbite sans lumière propre, rotation et aplatissement intégré à la génération, preset Terre 1:1 pour les paramètres (pas le rayon réel), temps modulable. Ajout du noyau astronomy, des réglages persistants, du menu à onglets, des entités sphériques et de la DirectionalLight, du terminateur dans le matériau triplanaire, du champ voxel oblate et de l'altitude adaptée. Le rayon terrestre complet reste hors périmètre. Forme recalculée seulement à la reprise ; la caméra est réinitialisée, l'horloge conservée. La rotation accélérée du temps ne change pas l'aplatissement. Voir [astronomie](docs/astronomy.md).

CI précédente V0.2.1 : core et Windows réussis ; graphique en échec avant rendu, dépendance libxkbcommon-x11 absente (logs vérifiés). Ajout du paquet manquant au workflow, sans supprimer ni assouplir le contrôle de couverture, et extension à une capture nocturne. Ajout de 9 tests purs et 1 test de menu ; tests sphériques historiques conservés. Stress CPU de 7 scénarios, dont 3 Terre et 1 déformation extrême. Compilation et tests de cette nouvelle version à vérifier dans la CI ; pas de mesure GPU/RAM locale ni de comparaison avant/après sur le PC de référence. L'architecture garde la surface entièrement résidente ; aucun progrès LOD revendiqué. Aucun changement de main ni des sauvegardes Web.

Contrôle indépendant exécuté (JavaScript, même champ signé, coupes et conversions f32, arêtes quantifiées au 1/100000) sur R16 : f=0, 28632 triangles ; f=3353 ppm, 28608 triangles ; f=150000 ppm, 25952 triangles. Zéro arête ouverte/non-manifold dans les trois cas. Écart radial maximal respectif 0,123 / 0,130 / 0,139 unité. Ces résultats ne remplacent pas les tests Rust ni le rendu GPU. Cargo et rustc absents de l'environnement local.

### Correctif de compilation V0.3.0 — littéraux de résolution

Le créateur signale quatre avertissements `float_literal_f32_fallback` lors de la compilation Windows (src/main.rs, résolution de fenêtre). Les quatre littéraux sont désormais explicitement typés f32 ; les résolutions 800×450 (smoke) et 1280×720 (normal) restent identiques. Aucun changement de comportement ni de dépendance. Les workflows de compilation et le smoke existants constituent les contrôles de non-régression adaptés ; pas de nouveau test fonctionnel pour cette correction de typage. Compilation locale non exécutée, outil Rust indisponible ; résultat CI à confirmer.

## V0.3.1 — référentiel spatial et correction du ciel

Captures utilisateur V0.3.0 : ciel uniformément bleu, Lune en croissant très faible, manque de distinction entre rotation réelle et animation du ciel. Le code confirme des astres repositionnés autour de la caméra et un ClearColor piloté par l'angle solaire. V0.3.1 remplace ce comportement par des coordonnées héliocentriques f64 et des offsets géocentriques inertiels à rapports physiques, un parent de terrain réellement tournant, un shader qui échantillonne la texture dans le repère du corps, une orbite annuelle circulaire et une orbite lunaire indépendante. Mode H non tournant en altitude. La couleur uniforme est supprimée, coque atmosphérique limitée optionnelle (désactivée par défaut), faible lumière cendrée purement visuelle. Aucun rayon terrestre métrique ni vol interplanétaire annoncé. Orbites cinématiques, pas N-corps ; gravité simplifiée et LOD non résolus. Les choix 100 km/8 km, seuil H R/4 et hystérésis R/5, plancher de luminance et coque désactivée par défaut sont des choix de prototype.

CI V0.3.0 : core et Windows réussis. Graphique Linux lancé mais couverture herbe 3,79 % (échec du seuil 15 %) ; la caméra R32 initiale à altitude 12 et inclinaison -0,4 ne cadrait qu'une bande à l'horizon. Fixer la pose du scénario de rendu à -1,05 rad sans abaisser le seuil ; maintien du test jour/nuit et ajout de la comparaison coque/vide. Cinq nouveaux tests écrits (3 noyau, 2 viewer), stress CPU renforcés sur les distances et transformations. Pas de compilation ou GPU locale ; les nouvelles CI établiront les résultats. Aucune mesure avant/après de FPS/RAM, aucune modification de main ou des sauvegardes Web.

Calcul numérique indépendant exécuté (JavaScript, 216000 poses) : erreur maximale de retour repère corps/inertiel 2,59e-14 unité, de maintien de pose 1,68e-14 unité. Référence R64 : distance Soleil 1501106,628 u, rayon 6980,847 u ; distance Lune 3857,176 u, rayon 17,434 u ; jour solaire moyen théorique 86399,991 s. Intersection de coque testée depuis l'intérieur et l'extérieur ; rayon s'éloignant sans intersection, rayon entrant arrêté à la surface. Ce ne sont ni des tests Rust exécutés ni une mesure de FPS. Le bouton du preset est renommé Ref. Terre pour ne pas assimiler les miniatures à une Terre de résolution métrique.

## V0.3.2 — Soleil émissif et Lune synchrone

Retour utilisateur : disque solaire peu lumineux, réflexion lunaire insuffisante, verrouillage gravitationnel requis. Choix délégués : matériau céleste personnalisé, halo additif à profondeur normale et bloom HDR léger désactivables, Lune sans cratères avec axe +Z constamment dirigé vers la Terre, éclairage solaire par fragment, lumière cendrée dépendante de la phase. Faible éclairage réfléchi du sol nocturne ajouté sans source autonome. Gains visuels (0,018/0,012), absence de libration/éclipses et halo de cinq rayons sont des choix de prototype. Pas de changement du rayon ni des distances, pas de régression volontaire des cartes ou de l'atmosphère. Préférences anciennes compatibles. CI graphique V0.3.1 réussie ; nouvelle CI à vérifier. Trois tests nouveaux (2 noyau, 1 viewer), stress CPU renforcés sur chaque tick, quatre captures GPU supplémentaires sans suppression des précédentes. Pas d'exécution Rust/GPU locale ni de comparaison de FPS/RAM. La charge du HDR/bloom est à mesurer. Branche main non modifiée.

Contrôle numérique indépendant exécuté sur 216000 poses orbitales : erreur maximale d'orientation de la face lunaire vers la Terre nulle au calcul, erreur d'orthonormalité 5,75e-16, variation du pôle 1,19e-16. Phases visibles : nouvelle 0, quartier 0,501285, pleine 1. Gain réfléchi maximal 0,012 en pleine Lune, pratiquement nul à la nouvelle Lune ; lumière cendrée maximale 0,018 à la nouvelle Lune. Ces résultats JavaScript confirment les formules de référence, pas l'exécution des tests Rust ou GPU.
