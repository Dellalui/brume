# Refonte visuelle des effets (hors nucléaire)

Objectif : remplacer la superposition de formes géométriques visibles par des signatures lisibles et distinctes, sans modifier la logique de jeu, les recettes enregistrées, les dégâts ou les temporisations. Les douze familles non nucléaires et les recettes composées héritent du nouveau rendu. Les fichiers nuclear-cloud.mjs et nuclear-front.mjs, les réglages nucléaires et leur branche de rendu restent inchangés.

| Famille | Direction visuelle |
|---|---|
| Foudre | Canal irrégulier stable, ramifications fines, cœur blanc et halo progressif, impulsions décroissantes, brève poussière résiduelle. |
| Explosion, feu | Gaz turbulents avec densité intégrée dans les lobes, refroidissement, fumée ascendante et fragments décélérés. |
| Givre | Cristaux facettés, éclats plus fins, condensation basse. |
| Poussière, toxique | Nuages non émissifs et irréguliers, diffusion basse et dérive. La teinte verte est une convention de jeu, pas une propriété de tous les gaz dangereux. |
| Onde de choc, distorsion | Front mince et irrégulier, réfraction du décor lorsque le budget le permet, aucune coque colorée pleine. |
| Arcane, sacré, néant | Filaments, glyphes plus fins, lumière ascendante ou contraction ; interprétations fantastiques. |
| Trou noir | Cœur sombre, disque turbulent, arcs optiques asymétriques, approximation artistique et non simulation de relativité générale. |

Les effets ambiants conservent leur nombre de systèmes, avec des trajectoires affinées pour les flammes, la fumée, la pluie, la neige, la cascade, les gaz, les lucioles. La foudre ambiante n'empile plus un corps de sort générique sur ses décharges. Boucliers et auras utilisent une bordure progressive plutôt qu'une enveloppe dominante.

## Budget

Cinq niveaux de qualité inchangés. Géométrie de foudre persistante durant une décharge. Volume des gaz limité à deux à quatre échantillons par fragment selon la qualité, avec moins de lobes de feu/poussière. Maximum deux lentilles non nucléaires simultanées ; réutilisation de la copie de framebuffer existante. Les effets excédentaires sont des quads instanciés spécifiques aux familles, et les éclairs conservent une ligne irrégulière simplifiée. Aucun éclairage dynamique supplémentaire ni nouvelle carte d'ombres. Les effets restent des approximations temps réel : le coût GPU et l'objectif de 20 ms doivent être validés en navigateur.

## Références (comportement observable, pas paramètres physiques de jeu)

- NWS, [Subsequent Dart Leaders and Return Strokes](https://www.weather.gov/safety/lightning-science-dart-leaders) : canal réutilisé et scintillement de plusieurs décharges.
- NIST, [Plume](https://www.nist.gov/glossary-term/29351) : montée des gaz chauds, des flammes et de la fumée.
- USGS, [Eruption column](https://volcano.wr.usgs.gov/vsc/glossary/eruption_column.html) : colonne ascendante puis diffusion latérale.
- NASA, [Black Hole with Accretion Disk Visualization](https://svs.gsfc.nasa.gov/14619/) : disque lumineux, déviation de la lumière et asymétrie apparente.

Tests : tests/vfx-cinematic-motion.mjs, tests/cinematic-impacts.mjs, tests/vfx-impact-families.mjs et tests/spell-dimensions.mjs. Les tests de données et de géométrie ne remplacent pas la compilation GLSL, la capture WebGL et la validation visuelle en jeu.
