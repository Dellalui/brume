# Affichage, caméras et direction graphique de Brume

**Vision validée le 30 novembre 2026 : mélange voxel/naturel, fluidité sur PC modestes, choix de la vue par chaque joueur et possibilité pour le MJ d'imposer une vue.** Les détails de mise en œuvre ci-dessous sont des exigences proposées, pas des capacités toutes livrées. Voir [VISION.md](../VISION.md), [roadmap](../ROADMAP.md) et [audit initial](audits/2026-11-30.md).

## 1. Direction artistique

- Terrain et construction en volumes lisibles, blocs et formes destructibles. Conserver l'identité voxel sans obliger chaque élément décoratif à ressembler à un cube.
- Forêts, herbes, eau, matières et atmosphère plus naturelles : contours irréguliers, variations de teinte, transparence découpée, ombres cohérentes. Préserver la lecture des silhouettes et des interactions.
- Lumière, météo, jour/nuit et effets doivent servir l'ambiance et la narration, sans masquer les informations nécessaires au jeu.
- L'aspect d'un monde peut dépendre de la campagne ; un changement de réglage graphique ne change pas sa géométrie logique ou ses règles.

## 2. Trois couches indépendantes

| Couche | Décision | Autorité |
| --- | --- | --- |
| Règles / état du monde | Position, tours, actions, collisions, dégâts, objets, météo de campagne | MJ et moteur de règles ; autorité de session pour le futur réseau |
| Visibilité de jeu | Perception, brouillard de guerre, objets découverts, secrets | Règles et permissions du MJ |
| Présentation locale | Caméra autorisée, résolution, LOD, ombres, effets, reflets | Joueur, sauf vue imposée et contraintes explicites de la campagne |

La distance graphique ne doit pas être confondue avec la perception d'un personnage, ni les informations qu'un client reçoit. La visibilité locale actuelle est une présentation, pas une frontière de confidentialité multijoueur. La future autorité de session devra filtrer les données privées avant transmission.

## 3. Vues et droits de caméra

| Situation | Vue et contrôles attendus |
| --- | --- |
| Préparation MJ | Caméra libre, vue tactique, accès aux outils de construction et aux overlays privés. |
| Exploration libre | Première personne privilégiée ; vue troisième personne ou tactique choisie par le joueur selon les vues autorisées. |
| Rencontre tactique | Passage collectif en tour par tour, caméra tactique proposée ; le MJ peut imposer une vue ou autoriser les préférences individuelles. |
| Cinématique ou révélation | Le MJ ou une règle peut imposer un cadrage temporaire ; les commandes incompatibles sont suspendues. |
| Retour à l'exploration | Fin de la contrainte de caméra, reprise de la vue personnelle si elle reste autorisée ; position et état du personnage conservés. |

Exigences proposées : affichage explicite du mode actif, de la contrainte de caméra et du tour ; libération manuelle par le MJ ; rétablissement après changement de scène, annulation et reconnexion. Aucun changement de vue ne doit permettre de jouer hors de son tour, franchir un obstacle ou révéler un secret. La synchronisation de la caméra n'est nécessaire que lorsqu'une vue est imposée, pas pour chaque mouvement de tête.

Le mode exploration et le mode tactique partagent le même état du monde : ne pas réinitialiser les entités ou le terrain lors de la transition. Les règles d'initiative, les actions autorisées et la reprise relèvent du système de règles configurable.

## 4. Politique de qualité graphique

Priorité à une expérience stable et lisible sur une machine modeste. Conserver un réglage manuel avancé, et proposer des presets compréhensibles. La liste suivante est une proposition de présentation, pas le nom des profils actuellement livrés.

| Profil envisagé | Objectif |
| --- | --- |
| Léger (recommandé sur PC modestes) | Réduire les coûts visuels superflus, ombres/reflets et particules, conserver les indicateurs de jeu et une image lisible. |
| Équilibré | Compromis entre qualité de scène et stabilité des images. |
| Haute qualité | Détails et ambiance plus riches, réglages optionnels pour GPU capable. |
| Personnalisé | Choix explicite des réglages et diagnostic des coûts, sans verrouillage arbitraire. |

Pas de changement silencieux d'un horizon choisi ; si une adaptation automatique est ajoutée, elle doit être explicite, désactivable et bornée. Aucun profil ne réduit la portée d'un sort, le nombre de cibles logiques, les collisions ou les actions disponibles. Les zones de danger et effets indispensables à la compréhension du combat doivent rester perceptibles même en qualité minimale. Les options de réduction des flashes, secousses et mouvements de caméra sont à prévoir pour l'accessibilité.

## 5. Niveaux de détail et visibilité

| Distance / usage | Rendu souhaité |
| --- | --- |
| Proche et interactif | Géométrie précise, blocs, arbres et objets manipulables, détails et ombres utiles. |
| Moyen | Maillages simplifiés, regroupement des volumes et des couronnes, textures cohérentes. |
| Lointain | Silhouettes, terrain continu et forêt représentative, imposteurs/LOD si adaptés ; pas de disparition visible brutale. |
| Hors visibilité | Éviter les passes inutiles, conserver l'état logique nécessaire aux règles et à la persistance. |

Conserver le choix d'horizon existant jusqu'à 128 chunks (rayon configuré 2 048 cases, selon mode et limites du monde). Cette capacité n'implique pas que la qualité maximale à cette distance soit garantie sur tous les PC. L'objectif est de réduire les coûts de détail à distance plutôt que supprimer la profondeur de scène. Les changements de LOD et de secteur ne doivent pas créer de trous, déplacer des arbres ou modifier les collisions et targets.

Le code actuel propose horizon, LOD, qualité de forêt, résolution, effets, ombres et reflets. En mode arbres voxel, certains LOD de forêt restent fixes : la gestion visuelle réellement progressive demeure un chantier. Voir [render-detail.mjs](../dist/render-detail.mjs), [biome-vegetation.mjs](../dist/biome-vegetation.mjs), [world-modes.md](world-modes.md) et [foliage-rendering.md](foliage-rendering.md).

## 6. Gestion de l'interface d'affichage

Le plateau est le centre de l'expérience. Les outils courants sont visibles en fonction du rôle et du mode ; les outils avancés sont regroupés et accessibles à la demande. Les zones, targets, trajectoires, patterns, indicateurs de portée, limites de mouvement et obstacles doivent être prévisualisables par le MJ, sans exposer de secrets aux joueurs. Les avertissements, le chargement, l'état du combat et la réussite ou l'échec d'une action sont lisibles sur le plateau sans envahir l'écran.

La progression de développement, elle, est affichée dans le [README](../README.md#avancement-du-projet), par fonctionnalité et cases cochées ; elle n'est pas un réglage du moteur graphique.

## 7. Affichage mobile (seconde étape, conditionnelle)

L'extension mobile devra adapter résolution, densité des interfaces, commandes tactiles et budgets de géométrie, textures, ombres et effets au matériel réellement disponible. Un compagnon léger sans rendu 3D permanent peut compléter une vue partagée sur l'écran du MJ. Une vue 3D individuelle n'est envisagée qu'après validation de la fluidité, de la chauffe, de l'autonomie et de la lisibilité sur appareils réels. Les deux modes conservent les mêmes règles et permissions. Voir [plan mobile et réseau local](mobile-local.md).

## 8. Validation

Comparer des scènes fixes et des parcours d'exploration reproductibles sur une machine de référence modeste et un second matériel. Mesurer les intervalles de frame (p95/p99), temps CPU et GPU si disponible, RAM JS, buffers, temps de chargement, stabilité des ombres et de la silhouette. Ne pas additionner des mesures mémoire qui peuvent se chevaucher.

Les budgets de fluidité doivent être établis après identification du matériel, de la résolution et des réglages de référence. Une cible de 30 FPS stables au minimum pour le parcours de référence, avec 60 FPS souhaitables quand le matériel le permet, est une **proposition à valider**, pas un engagement ni un résultat mesuré. Les captures historiques à 128 chunks ne satisfont pas encore une telle cible de façon démontrée.

Les tests d'acceptation doivent aussi vérifier la cohérence des vues, des permissions, des transitions de mode et de la lisibilité des effets entre les profils. Voir [recette produit](acceptance.md) et [audit](audits/2026-11-30.md).

## Résolution personnelle du rendu 3D

Dans les paramètres Vidéo (F10), ou dans les paramètres d'un joueur invité, sélectionner le mode natif, un coefficient de densité CSS, une résolution standard ou ultralarge (dont 32:9). Le mode Selon la carte conserve le comportement précédent. Le réglage est local et ne modifie pas la campagne.

La taille réelle de la fenêtre de jeu et le devicePixelRatio déterminent la résolution native ; le navigateur ne change pas la résolution physique du moniteur. Les préréglages fixes limitent la largeur et la hauteur du buffer GPU, sans suréchantillonner le viewport ni modifier son ratio. Par exemple, un viewport 2560 × 1440 à DPR 1 en Full HD produit 1920 × 1080 ; un viewport 5120 × 1440 en 3840 × 1080 produit 3840 × 1080. Un préréglage d'un autre ratio est ajusté sans bandes noires ni déformation (5120 × 1440 en Full HD : 1920 × 540). Les limites de taille GPU sont également respectées. Le rendu est agrandi au viewport ; les menus, barres et étiquettes gardent leur propre résolution et leurs coordonnées CSS. Les barres et inventaires restent centrés même en ultralarge ; les panneaux latéraux gardent leurs ancrages habituels. Les dimensions effectives sont visibles dans les diagnostics de rendu.

## Profils personnels et démarrage à froid

Les trois nouveaux profils locaux Faible/Moyen/Élevé modifient uniquement les préférences vidéo personnelles. Chaque option reste modifiable individuellement. Aucun changement de carte, collision ou permission. Le profil Élevé conserve une base proche de V32 ; les choix manuels peuvent dépasser celle-ci. Les ombres progressives à froid sont activées par défaut et désactivables : sur un nouveau foreground, réutilisation de la file d’ombres du moteur, masquage temporaire des ombres non actualisées, au plus une demande d’actualisation par frame en phase de démarrage. Le préchauffage GPU des portails soumet au plus un objet de compilation ou quatre objets d’upload par lot, avec budget indicatif de 1 Mio (un objet indivisible peut dépasser ce budget). Cela ne garantit pas la durée d’un appel WebGL individuel. Les gains sont à mesurer sur les scénarios réels.


### Portails sphériques V6.2

L’horizon distant des sphères est distinct de celui des portes planes (256–512 cases MJ, 64–256 invité selon projection autorisée). Le détail proche reste borné à 64 cases ; LOD de terrain au-delà. Voir l’audit V6.2 pour les limites et mesures à établir.


**V7.0** : la vue des sphères connectées réutilise V6.2, une seule capture active priorisée dans le frustum, aperçu filaire pour les autres et absence de récursion. Voir `linked-spheres.md`.


**V7.1** : les surfaces sphériques permanentes utilisent le réglage de distorsion existant, appliqué à la capture distante avec garde de profondeur, sans nouveau tampon ou nouvelle passe. La collision et le masque restent indépendants. Voir AUDIT.md.


**V7.2** : une sphère permanente sans capture valide ou vue depuis un côté non téléportant affiche une membrane ajourée ; un obstacle réellement confirmé reste noir dans une capture valide. Voir `linked-spheres.md`.


**V7.4** : caméra distante et masque angulaire partagent la transformation rigide des sphères permanentes ; capture proche publiée indépendante de la promotion et conservation stricte d'une vue stationnaire correspondante. Télémétrie `riftVolumeCaptureStatus` et `riftVolumeCaptureError`. Voir AUDIT.md.


**V7.5** : les captures de sphères permanentes MJ réutilisent les effets de projectile et d’impact de la carte distante, sans seconde simulation ni nouveau tampon. Validation graphique à confirmer.


**V7.6** : les sphères d’observation réutilisent le suivi du personnage et l’horizon sphérique ; les effets et passes optiques de la carte distante sont intégrés aux captures permanentes MJ. Les couches d’ambiance sont exclues des projections publiques. Télémétrie `riftVolumeEffectEvents`/`riftVolumeEffectEntries`. Voir AUDIT.md pour les limites de profondeur optique et de validation.
