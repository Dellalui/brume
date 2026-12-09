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
