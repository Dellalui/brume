# V7 — Portails sphériques connectés (proposition de conception)
 
Statut : V7.0 partiellement implémentée, non validée. Les limites de la première version figurent ci-dessous. Cette proposition reprend les liens de portail existants, sans créer un nouveau système de sauvegarde.
 
## Comportement recommandé
 
- Objet permanent « Portail sphérique » dans l'inspecteur des portails. Rayon réglable de 1 à 20 cases, centre dérivé de la position de l'objet et hauteur réglable ; pas d'expiration.
- Sélection d'une autre sphère par carte et identifiant d'objet, y compris sur une autre carte. Lien bidirectionnel par défaut, possibilité de déconnecter et de créer une destination de retour depuis l'inspecteur existant.
- Première version : même rayon aux deux extrémités, liaison valide seulement si les deux objets sont actifs et compatibles. Pas de changement d'échelle du personnage ni d'inversion arbitraire de l'orientation. Le point de contact et le mouvement résiduel sont translatés du centre A vers le centre B ; la même règle s'applique en hauteur.
- Franchissement extérieur/intérieur au contact continu de la paroi, avec verrou de transit empêchant la réactivation immédiate de la sphère d'arrivée. Il faut une nouvelle traversée volontaire pour revenir ; une destination occupée arrête le mouvement du côté source.
- Accès visuel MJ/tous/sélection, passage des personnages et projectiles indépendants selon les réglages existants. Aucune permission supplémentaire implicite du fait du lien ; confidentialité et brouillard de guerre applicables des deux côtés.
- Même rendu V6.2, vue perspective distante, fond noir des sections solides et halo. Une seule scène secondaire chaude pour les sphères/portes à proximité ; sélectionner la sphère visible la plus pertinente. Les autres peuvent afficher une membrane de préparation non trompeuse. Limiter la récursion à zéro (pas de fenêtre dans une fenêtre) au départ.
 
## Intégration proposée
 
1. Descripteur permanent distinct des failles temporaires ; conserver la normalisation actuelle de `riftUntil` et la compatibilité des sauvegardes. Calculer le centre de destination depuis l'objet lié et non depuis une copie figée de ses coordonnées.
2. Étendre l'inspecteur et l'aperçu/picking 3D existants. Conserver les liens classiques et les sphères temporaires.
3. Étendre la résolution des destinations et la sélection du rendu : le renderer actuel ne sélectionne que la première sphère temporaire, et la capture MJ suppose la carte source. Résoudre explicitement la carte de destination et conserver les projections publiques filtrées pour les invités.
4. Traversée de personnage et caméra : réutiliser le test balayé de `sphereCrossing`, les contrôles d'occupation de la destination et la promotion atomique du pool de scènes. Pour les cartes distinctes, appliquer le chemin de transition réseau existant au lieu de détourner le mouvement local. Pas de transit tant que la destination n'est pas valide.
5. Les projectiles ont besoin d'une translation spécifique au segment restant, avec anti-boucle et autorité MJ. Ne pas traiter la sphère comme un portail plan ; ne pas réutiliser le bouclier temporaire pour les objets permanents.
 
## Recette et validation
 
- Deux sphères liées à même rayon, sur même carte puis cartes distinctes ; sauvegarder/recharger et déplacer l'une des extrémités.
- Tester les six axes, extérieur/intérieur, tangent, hautes coordonnées, obstacle, sortie de carte, révocation, lien cassé et absence de boucle à la frontière.
- Tester MJ et deux invités ; projection filtrée, changement de permission, reconnexion, transfert inter-cartes, règles de projectiles.
- Ajouter à la carte de stress une paire permanente, un trajet aller-retour répété, des horizons éloignés, des vues concurrentes et changements de qualité. Mesurer le coût, la mémoire et le nombre de scènes/captures ; la version Rust réutilisera les vecteurs JSON des cas de traversée.
 
Décisions proposées sans validation explicite : même rayon, liaison bidirectionnelle par défaut, un seul rendu distant actif, récursion initialement désactivée. Ne pas annoncer V7 comme livrée tant que l'éditeur, le rendu, la traversée réseau et les tests nécessaires ne sont pas réalisés.


## V7.0 — objets sphériques permanents et catalogue (2026-12-06)

Le catalogue créatif comporte désormais `Jeu > Déplacement`, avec un portail plan et un item `Portail sphérique` distinct (rayon initial de cinq cases). La palette de construction classique classe aussi les portails dans Déplacement. Les objets déjà posés et les anciens créneaux restent compatibles. L’inspecteur accepte un rayon de 1 à 20, ou zéro pour un portail plan, et le bouton de liaison aller-retour réutilise les identifiants existants. La destination est calculée depuis le centre actuel de l’objet lié, même entre cartes. Deux rayons identiques sont requis. Les failles temporaires conservent leur expiration et leurs règles.

La vue distante réutilise le shader V6.2 et son horizon étendu, avec une seule scène secondaire ; la sphère visible la plus proche est prioritaire, les autres utilisent un aperçu filaire. Les vues des invités restent filtrées. Le vol libre MJ utilise le franchissement sphérique balayé sur la même carte ou entre cartes ; le déplacement libre des personnages utilise le chemin sphérique existant sur la même carte. Le passage des personnages entre cartes, le clic/pathfinding à travers la sphère et les projectiles/sorts permanents ne sont pas livrés dans V7.0. Les tirs sont explicitement désactivés dans la configuration. Les réglages visuels des portails plans ne pilotent pas tous le shader sphérique ; la récursion et les captures simultanées restent désactivées. Le rayon est modifiable après placement, et les centres utilisent la position et la hauteur des objets. La liaison réciproque est créée explicitement par le bouton de retour.

Tests : `tests/linked-spheres.mjs` couvre les items, la pose, les six axes, la traversée intérieure/extérieure, les liens déplacés et invalides, la traversée locale des personnages et les projections publiques. Le scénario optionnel 17c6 crée une paire permanente à la fin, vérifie la capture et la résolution aller-retour, puis supprime les objets de test. Ces nouveaux tests et les tests WebGL, de performances et de durée restent à exécuter. Ne pas considérer V7 comme complètement validée.


## V7.1 — franchissement des sphères et distorsion optique (2026-12-06)

Les portails sphériques permanents acceptent maintenant une arrivée calculée à partir du segment réellement parcouru, et non une arrivée de porte plane ou un clic. Le centre du personnage, le point de contact et le mouvement résiduel sont translatés vers la sphère liée. Le même calcul est utilisé par la marche libre locale et par le déplacement piloté de l’éditeur ; une sortie occupée ou interdite restaure la position précédente. La destination est testée au contact et le long du segment restant, avec un pas maximal de 0,15 case et un plafond de 128 subdivisions. Les écarts d’arrondi inférieurs à 1e-8 près d’un demi-niveau sont corrigés. Le vol MJ applique une marge directionnelle de 0,0001 case lorsqu’un mouvement finit exactement sur la membrane, pour éviter une activation de retour au mouvement suivant. Les transferts de personnages entre cartes sont activés en jeu local uniquement : une session Joueurs active ou une commande distante ne peut toujours pas changer la carte de toute la session. Les permissions, la collision des projectiles et les failles temporaires restent inchangées. Le clic seul et les itinéraires calculés à travers une autre carte ne déclenchent pas une sphère.

Le réglage existant `Distorsion optique` (0 à 1,5, valeur standard 0,72) agit maintenant aussi sur les sphères permanentes, pour le MJ et les invités. Le décalage d’échantillonnage de la capture augmente au bord de la sphère, est borné et s’annule à zéro ; un contrôle de profondeur empêche de mélanger le ciel et les silhouettes solides lors de ce décalage. Le masque noir, la profondeur locale, la géométrie et les règles de traversée ne sont pas déformés. Aucun tampon, scène ou passage graphique supplémentaire. Les sphères temporaires conservent le rendu précédent en l’absence du paramètre. La distorsion est une simulation optique, pas une réfraction physique du décor extérieur.

Validation : 16 assertions ont été exécutées sur les fonctions JavaScript issues des fichiers de la branche, avec une géométrie de monde simulée (six axes, fin exacte sur la paroi, détection inter-cartes, refus d’arrivée et refus du clic). Tests d’intégration de la mutation des cartes et du dispatcher réel ajoutés ; test de variation pixel WebGL intérieur/extérieur ajouté ; stress `17c6` renforcé pour appeler le chemin réel `tryFlyPortal` à l’aller et au retour (`linkedSphereActualTransit`). Ces tests complets, le multijoueur réel, la stabilité et les mesures de performance n’ont pas été exécutés localement : le terminal ne résout toujours pas github.com. La validation CI reste nécessaire.
