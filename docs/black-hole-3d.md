# Trou noir : volume 3D et lentille gravitationnelle

Le rendu précédent utilisait une lentille en plan face caméra et échantillonnait sa propre silhouette dans le framebuffer. Le noyau pouvait ainsi reprendre la couleur du décor, et la séparation RVB produisait des franges artificielles.

Le nouveau corps possède une sphère noire opaque (écriture de profondeur), un disque d'accrétion de faible épaisseur incliné dans le monde et une enveloppe sphérique de calcul. Le disque présente des filaments en rotation différentielle, une température apparente croissante vers le centre et une asymétrie lumineuse dépendant du point de vue. La lentille calcule les rayons en espace 3D, à partir de la matrice de la caméra ; la déviation suit une approximation de l'équation de lentille, sans séparation des longueurs d'onde. Le disque éloigné est également échantillonné par un rayon courbé approximatif.

La capture du décor exclut temporairement le corps du trou noir, puis le corps réel et la lentille sont dessinés avec la profondeur du monde. Le graphe de scène est restauré même en cas d'erreur. Le pass eau fournit une profondeur valide, y compris sur terrain sec lorsqu'une lentille visible en a besoin. Les échantillons décalés situés devant la lentille sont rejetés. Il ne faut pas dessiner le noyau dans la texture qu'il déforme.

Les cinq niveaux graphiques conservent leurs limites. Les effets excédentaires utilisent deux lots 3D (sphères + anneaux inclinés), jamais un disque face caméra. Deux lentilles non nucléaires au maximum ; aucune nouvelle ombre ni second rendu du monde pour le trou noir. En terrain sec, la capture profondeur ajoute un composite plein écran et peut changer l'anticrénelage ; le coût réel doit être mesuré. Les éléments transparents sans écriture de profondeur et les réflexions miroir simultanées restent des approximations (le corps déplacé n'est pas dans la capture miroir). Le code nucléaire dédié, les dégâts et les recettes ne sont pas modifiés.

Références : [NASA SVS, Black Hole Accretion Disk Visualization](https://svs.gsfc.nasa.gov/13326/) ; [NASA, A Black Hole Visits Baltimore](https://science.nasa.gov/asset/hubble/a-black-hole-visits-baltimore/). Il s'agit d'une approximation temps réel, pas d'une intégration des géodésiques de Kerr.

Tests : tests/black-hole-3d.mjs, tests/optical-effects.mjs, tests/spell-dimensions.mjs, tests/vfx-cinematic-motion.mjs.
