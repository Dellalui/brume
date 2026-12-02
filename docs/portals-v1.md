# Portails V1

## Utilisation

Dans Monde et connexions, cliquer sur Placer un portail, ou choisir Portail dans le catalogue de l'inventaire. Poser l'entité avec l'outil de construction habituel. Sélectionner le portail avec l'inspecteur (ou via la liste des portails dans Monde et connexions). Dans ses propriétés, choisir le monde cible, puis Coordonnées uniques (X/Y, altitude Z facultative) ou Autre portail. La carte actuelle figure dans la liste. Cliquer sur Appliquer le portail. Les coordonnées des mondes finis commencent à 1 ; les mondes infinis utilisent les coordonnées relatives à leur origine. Une altitude vide utilise le sol. Le bouton Créer / lier le retour crée une liaison réciproque, uniquement à la demande. Le bouton Voir la destination déplace uniquement la caméra MJ. Déconnecter ou Supprimer sont disponibles dans l'inspecteur.

Formes : cercle (ellipse si largeur différente de hauteur), arche, porte et faille. Largeur, hauteur, angle et position utilisent les outils ordinaires de l'entité. Teinte, distorsion, intensité, animation, activation, traversée automatique et vue réelle sont configurables dans les propriétés. Les passages historiques gardent leurs réglages et leur activation par clic jusqu'à leur reconfiguration. Les nouvelles entités sont persistantes dans les objets de la campagne, donc dans le stockage existant et l'export JSON, sans migration SQL.

## Traversée

La traversée d'un plan vertical utilise un segment de déplacement et le contour de l'ouverture, avec temporisation anti-rebond dans la simulation de marche. Les personnages passent automatiquement hors combat en mode Jouer (ou en cliquant le portail avec un personnage sélectionné). Une destination par coordonnées est précise à la case ; une liaison résout la position du portail cible à chaque utilisation, avec sortie décalée de son plan. Une destination obstruée ou supprimée ne téléporte pas. Les anciens passages conservent leur recherche de case libre voisine. La suppression depuis l'inspecteur déconnecte les liens entrants ; un lien devenu invalide par une autre destruction est refusé. Un portail ne bloque pas la vue ou les déplacements.

Le multijoueur utilise les mêmes pas de marche et la même temporisation pour les liaisons automatiques au sein de la carte courante. Les destinations secrètes, masquées ou hors carte ne sont pas publiées aux invités. Le changement de monde par traversée automatique est réservé au jeu local dans la V1 ; l'organisation de la session existante est centrée sur la carte active du MJ. Le vol libre MJ traverse aussi les portails actifs en construction et en jeu, sur la même carte ou vers un autre monde, sans déplacer de personnage. La liaison conserve le décalage et l'orientation cohérents avec la vue virtuelle. Une destination par coordonnées place la caméra dans la case choisie, à l'altitude relative à l'ouverture. Une sortie solide ou hors limites est refusée ; un délai anti-rebond de 350 ms évite les traversées répétées. Les projectiles et objets non personnages ne traversent pas automatiquement.

## Paramètres vidéo

Qualité maximale : minimal, basse, équilibrée, haute, ultra. Adaptation automatique activable et FPS cibles 30/50/60. Si activée, le niveau sélectionné est un plafond ; une surcharge soutenue baisse le niveau, la remontée requiert plusieurs secondes de marge. Le calcul se base sur les intervalles réels entre images et le coût CPU précédent, pas sur un délai de téléportation. La limite globale est de deux vues réelles mises en cache (trois en Ultra), sans récursion ni nouvelle passe d'ombres. Un seul rendu supplémentaire est lancé par intervalle de qualité : les portails visibles se partagent cette cadence.

| Qualité | Dimension maximale de texture | Intervalle minimum |
|---|---:|---:|
| Minimal | aucune | surface procédurale |
| Basse | 256 px | 125 ms |
| Équilibrée | 384 px | 83 ms |
| Haute | 640 px | 50 ms |
| Ultra | 896 px | 33 ms |

La bordure est un volume 3D fixe dans le monde, avec une surface de lumière turbulente et une distorsion optique de l'image de destination, sans aberration RVB. Lorsque les conditions le permettent, une caméra virtuelle transformée et un plan de clipping oblique donnent une vue à travers l'ouverture. Cette vue est réservée à la perspective MJ sur une destination proche déjà résidente de la même carte : elle ne charge pas une deuxième carte ni une deuxième région, ne contourne pas le brouillard joueur, et reste une approximation du rendu du décor (eau, transparence, LOD). Les autres portails utilisent automatiquement la surface procédurale. Les invités ont les réglages de qualité des surfaces, mais pas de caméra distante. Le rendu peut être différé au profit d'une explosion. Les métriques portalQuality, portalVisible, portalViewRenders, portalViewFailures, portalViewPixels et portalCpuMs permettent de mesurer le coût ; aucune garantie de FPS n'est annoncée.

## Vérification

tests/portals.mjs, tests/portal-visuals.mjs et tests/portal-fly.mjs. Le correctif V1.1 retire le mot GLSL réservé active et vérifie la présence des pixels de l'ouverture en GLES 3.2 ; les vues utilisent la projection mémorisée à la capture. Le rendu WebGL et la navigation réelle dans le navigateur doivent encore être validés. Aucun changement dans les effets nucléaire et trou noir.
