# Roadmap native — indépendante du Web

- [ ] N01 : prairie horizontale texturée, vol, streaming borné, stress test, recette visuelle. Code livré pour revue ; compiler, exécuter les tests et valider sur matériel.
- [ ] **N01.2 (P0 architectural) : mondes étendus et compatibilité planétaire.** Valider les repères, identifiants de mondes, coordonnées entières et locales, voisinages de chunks et contrat de données avant de figer les API d'édition de N02. Voir [architecture spatiale](docs/spatial-architecture.md).
- [ ] **N01.3 : preuve de topologie sphérique.** Prototype voxel hybride validé comme direction : grille cubique constante, facettes, gravité radiale et trois rayons. V0.2.0 : code ajouté, CI et recette graphique à vérifier. LOD adaptatif et streaming planétaire à réaliser séparément avant les grandes planètes.
- [ ] N01.4 : LOD volumétrique adaptatif, maillage indexé/compact, transitions de résolution, streaming borné par budget mémoire et visibilité, tests de changement de repère pour les grandes planètes.
- [ ] N01.5 : système planétaire simple (V0.3.0) : Soleil, Lune sans cratères, lumière jour/nuit, rotation et forme oblate réglables, preset Terre. Code et tests ajoutés ; validation graphique et matérielle à confirmer. Voir [astronomie](docs/astronomy.md).
- [ ] N01.5a : référentiels inertiels et rotation effective, rapports Terre–Lune–Soleil, orbite annuelle, coque atmosphérique optionnelle V0.3.1. Vérifier rendu, occultations, repère H et coût de propagation des transforms.
- [ ] N01.5b : rendu solaire émissif, halo et bloom désactivables, réflexion et rotation synchrone lunaire (V0.3.2) ; vérifier captures GPU, phases, occultations et coût HDR/bloom sur matériel de référence.
- [ ] N01.6 (après N01.4) : véritable planète terrestre à rayon en mètres, LOD continu jusqu'à l'échelle des blocs de 1 m, coordonnées locales précises, transitions espace/sol, sans charger toute la surface. Distinguer strictement les miniatures actuelles du terrain métrique.
- [ ] N02 : édition des blocs et colonnes, relief, collisions et persistance.
- [ ] N03 : génération exacte du terrain et biomes, LOD.
- [ ] N04 : végétation, eau, éclairage, ombres.
- [ ] N05 : inventaire, construction et éditeur.
- [ ] N06 : personnages, combat, projectiles, effets.
- [ ] N07 : portails et dimensions, vues distantes.
- [ ] N08 : sauvegardes compatibles, MJ/joueurs et réseau.
- [ ] N09 : recette de parité avec Brume Web, tests longs et performances.
- [ ] N10 : création de planètes par le MJ, rayon et terrain configurables, exploration de surface, persistance, construction/destruction, réseau et stress spécifiques. Exploration continue surface/espace et systèmes multi-planètes : cibles proposées, périmètre à valider.

Les étapes suivantes ne sont pas engagées par cette liste. Aucun changement de la roadmap Web.

### N01.1 — Fluidité et paramètres

- [ ] Valider vol lissé et direct, menu modal, persistance des préférences, streaming incrémental et rendu groupé/par chunk sur Windows. Code ajouté ; validation matérielle et CI à confirmer.

- [ ] N01.3a : vérifier les facettes interpolées et la projection triplanaire V0.2.1 sur les trois rayons, à proximité des pôles et diagonales ; comparer les captures et le frame pacing avec V0.2.0.
