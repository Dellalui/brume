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
