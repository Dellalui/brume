# Brume Rust natif — branche indépendante

**Branche : `rust-native-no-merge`. Ne jamais fusionner cette branche vers `main`.**

Base Web de référence lors de la création : `1970e8cdfda0a1621ae47ebb533f3d3e0a871cb3`.

## Isolation permanente

- `main` reste la version Web de Brume et conserve ses propres publications.
- Tous les travaux du portage natif restent sur cette branche. Aucune PR de fusion vers `main`, aucun merge ni cherry-pick du portage vers la version Web.
- Les sources Web présentes ici constituent une référence de comportement et de compatibilité. Ne pas les supprimer avant d'avoir établi les preuves de parité nécessaires.
- Aucun déploiement Web depuis cette branche. Vérifier les workflows avant de modifier la chaîne de livraison.
- Cette règle est une convention de développement, pas une protection GitHub imposée par le serveur.

## Objectif

Reproduire intégralement les fonctionnalités, l'éditeur, l'interface, le monde, le rendu, les effets, les portails, la simulation, les permissions, le multijoueur et les sauvegardes de Brume Web en Rust natif. Optimiser sans retirer de fonctionnalités ni diminuer silencieusement la qualité visuelle.

Le prototype Macroquad de laboratoire n'est pas la référence de parité. L'architecture native reste à valider avant implémentation majeure.

## Exigence d'évolution : planètes

La version native doit pouvoir évoluer vers des mondes planétaires sphériques configurables, en plus des cartes planes existantes. Direction approuvée : voxel hybride, grille cubique cartésienne constante en profondeur et cellules de surface à facettes. Ne pas imposer une déformation radiale des blocs. Préparer l'architecture spatiale avant de figer les interfaces d'édition, de génération et de stockage. Voir [architecture spatiale et critères de validation](native/docs/spatial-architecture.md). Cette extension ne constitue pas un engagement à modifier main ni à porter toutes les fonctions spatiales immédiatement.

## Validation

Appliquer le protocole de tests de Brume : cas de référence Web/Rust déterministes, compatibilité des campagnes, tests graphiques et multijoueur, carte de stress, sessions prolongées et mesures avant/après sur la même machine. Distinguer tests écrits, tests exécutés et résultats mesurés. Un portage n'est déclaré complet qu'après vérification de la parité fonctionnelle.
