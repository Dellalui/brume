# Portails (V1 à V2)

Les sections initiales décrivent les réglages et l'historique V1/V1.2 ; la section V2 en fin de page remplace leurs restrictions de résidence et de franchissement MJ.

## Utilisation

Dans Monde et connexions, cliquer sur Placer un portail, ou choisir Portail dans le catalogue de l'inventaire. Poser l'entité avec l'outil de construction habituel. Sélectionner le portail avec l'inspecteur (ou via la liste des portails dans Monde et connexions). Dans ses propriétés, choisir le monde cible, puis Coordonnées uniques (X/Y, altitude Z facultative) ou Autre portail. La carte actuelle figure dans la liste. Cliquer sur Appliquer le portail. Les coordonnées des mondes finis commencent à 1 ; les mondes infinis utilisent les coordonnées relatives à leur origine. Une altitude vide utilise le sol. Le bouton Créer / lier le retour crée une liaison réciproque, uniquement à la demande. Le bouton Voir la destination déplace uniquement la caméra MJ. Déconnecter ou Supprimer sont disponibles dans l'inspecteur.

Formes : cercle (ellipse si largeur différente de hauteur), arche, porte, faille, fissure, déchirure, lentille, bulle organique et brèche cristalline. Largeur, hauteur, angle et position utilisent les outils ordinaires de l'entité. Teinte, distorsion, intensité, animation, activation, traversée automatique et vue réelle sont configurables dans les propriétés. Les passages historiques gardent leurs réglages et leur activation par clic jusqu'à leur reconfiguration. Les nouvelles entités sont persistantes dans les objets de la campagne, donc dans le stockage existant et l'export JSON, sans migration SQL.

## Traversée

La traversée d'un plan vertical utilise un segment de déplacement et le contour de l'ouverture, avec temporisation anti-rebond dans la simulation de marche. Les personnages passent automatiquement hors combat en mode Jouer (ou en cliquant le portail avec un personnage sélectionné). Une destination par coordonnées est précise à la case ; une liaison résout la position du portail cible à chaque utilisation, avec sortie décalée de son plan. Une destination obstruée ou supprimée ne téléporte pas. Les anciens passages conservent leur recherche de case libre voisine. La suppression depuis l'inspecteur déconnecte les liens entrants ; un lien devenu invalide par une autre destruction est refusé. Un portail ne bloque pas la vue ou les déplacements.

Le multijoueur utilise les mêmes pas de marche et la même temporisation pour les liaisons automatiques au sein de la carte courante. Les destinations secrètes, masquées ou hors carte ne sont pas publiées aux invités. Le changement de monde par traversée automatique est réservé au jeu local dans la V1 ; l'organisation de la session existante est centrée sur la carte active du MJ. Le vol libre MJ traverse aussi les portails actifs en construction et en jeu, sur la même carte ou vers un autre monde, sans déplacer de personnage. La liaison conserve le décalage et l'orientation cohérents avec la vue virtuelle. Une destination par coordonnées place la caméra dans la case choisie, à l'altitude relative à l'ouverture. Une sortie solide ou hors limites est refusée ; la traversée liée conserve exactement la transformation de la vue (seul un biais numérique de 0,00001 évite la réentrée au plan). Les projectiles directionnels franchissent les portails actifs, conservent leur vitesse, leur portée restante et leur direction transformée. La collision solide avant le plan est prioritaire. La traînée redémarre à la sortie et un impact hors carte est appliqué et sauvegardé sur sa carte cible sans déplacer le MJ. Les objets non personnages ne traversent pas automatiquement.

## Paramètres vidéo

Qualité maximale : minimal, basse, équilibrée, haute, ultra. Adaptation automatique activable et FPS cibles 30/50/60. Si activée, le niveau sélectionné est un plafond ; une surcharge soutenue baisse le niveau, la remontée requiert plusieurs secondes de marge. Le calcul se base sur les intervalles réels entre images et le coût CPU précédent, pas sur un délai de téléportation. La V1.2 ne réutilise plus une ancienne pose de caméra. Les ouvertures retenues sont calculées avec la perspective courante à chaque image, par projection oblique recadrée sur le rectangle visible. Les textures ne sont que des cibles réutilisables, pas des flux vidéo à fréquence indépendante. Deux ouvertures simultanées (trois en Ultra), sans récursion ni nouvelle passe d'ombres. En qualité adaptative Basse ou Minimale, une seule ouverture prioritaire reste en vue réelle : les autres gardent leur surface animée afin de réduire le nombre de parcours de scène, et pas seulement le nombre de pixels. En mode adaptatif, le niveau minimal conserve une vue à 128 px si le plafond utilisateur n'est pas Minimal.

| Qualité | Dimension maximale du rectangle | Fréquence |
|---|---:|---|
| Minimal manuel | aucune | surface procédurale |
| Minimal adaptatif | 128 px | chaque image |
| Basse | 256 px | chaque image |
| Équilibrée | 384 px | chaque image |
| Haute | 640 px | chaque image |
| Ultra | 896 px | chaque image |

La bordure est un volume 3D fixe dans le monde, avec une surface de lumière turbulente et une distorsion optique de l'image de destination, sans aberration RVB. Lorsque les conditions le permettent, une caméra virtuelle transformée et un plan de clipping oblique donnent une vue à travers l'ouverture. Cette vue est réservée à la perspective MJ sur une destination proche déjà résidente de la même carte : elle ne charge pas une deuxième carte ni une deuxième région, ne contourne pas le brouillard joueur, et reste une approximation du rendu du décor (eau, transparence, LOD). Les autres portails utilisent automatiquement la surface procédurale. Les invités ont les réglages de qualité des surfaces, mais pas de caméra distante. À l'approche de l'ouverture, la bordure et la distorsion s'effacent progressivement, le clipping du plan proche ne masque plus l'ouverture, et la bordure se reforme après le passage. Une explosion peut réduire la résolution en mode adaptatif, sans différer volontairement la vue. Les métriques portalQuality, portalVisible, portalViewRenders, portalViewFailures, portalViewPixels et portalCpuMs permettent de mesurer le coût ; aucune garantie de FPS n'est annoncée.

## Vérification

tests/portals.mjs, tests/portal-visuals.mjs et tests/portal-fly.mjs. Le correctif V1.1 retire le mot GLSL réservé active et vérifie la présence des pixels de l'ouverture en GLES 3.2 ; les vues utilisent la projection mémorisée à la capture. Le rendu WebGL et la navigation réelle dans le navigateur doivent encore être validés. Aucun changement dans les effets nucléaire et trou noir.

La projection recadrée est équivalente à une vue spatiale pour une ouverture plane, mais n'est pas un moteur stencil récursif : les destinations non résidentes et les autres cartes restent en surface procédurale. Les paramètres de qualité réduisent le coût des pixels, pas nécessairement celui des objets et triangles. La fréquence réelle dépend des performances de la machine. Nouveaux tests : tests/portal-projectiles.mjs et régressions de projection et de seuil dans tests/portal-visuals.mjs et tests/portal-fly.mjs.


## V2 : espaces résidents et rotation directe

Le passage MJ est traité comme un changement de repère local : le segment de mouvement est divisé au plan de l'ouverture. La collision est vérifiée d'abord jusqu'au plan source, puis uniquement sur la partie restante transformée dans l'espace cible. Aucun déplacement intermédiaire n'est effectué dans la distance séparant les deux portes. Une destination par coordonnées définit également un plan virtuel, et non un centre où recaler l'œil. Une collision après le plan peut raccourcir la partie restante ; une sortie entièrement obstruée est refusée.

Une seule scène secondaire peut préparer un autre monde ou une région distante de la même carte. Elle réutilise le pipeline réel de terrain, relief, objets, végétation et horizon avec le même WebGLRenderer. Sa zone détaillée est limitée à 32 cases de rayon (plus les marges normales des secteurs) et son horizon à 64–128 cases selon la qualité, sans copie de la campagne ni deuxième contexte WebGL. La préparation commence à proximité d'un portail actif ou lorsqu'une ouverture prioritaire demande une vue réelle. La géométrie est rafraîchie indépendamment du rendu à chaque image. La vue réelle utilise la projection transformée courante et les maillages de cette scène. Les ombres dynamiques, les effets optiques secondaires et la récursion ne sont pas rendus dans cette scène secondaire.

Si la scène cible est prête, contient la zone d'arrivée et correspond exactement à la révision/époque attendue, les deux contextes sont échangés : la caméra conserve ses touches de mouvement et son verrouillage souris, sans couverture de chargement. L'ancien contexte est réutilisable pour le retour, puis libéré après 15 s d'inactivité (au prochain rendu). En cas de chargement froid, de révision obsolète ou d'erreur, le chargement normal reste le repli sûr. Les horizons V5 peuvent grandir par étapes après le passage. Le premier préchargement peut encore occasionner un pic CPU ; il faut mesurer le comportement en jeu.

En sélectionnant un portail dans l'inspecteur de construction (souris libre), un anneau vert apparaît autour de son axe vertical. Glisser sur l'anneau modifie son orientation en direct ; Maj quantifie à 15 degrés. Le champ Orientation du portail permet aussi une valeur exacte. La rotation est une seule opération d'historique et de sauvegarde. Les portails restent verticaux : pas de roulis ou d'inclinaison arbitraire dans cette version.

La continuité de déplacement et le préchargement sont actuellement réservés à la caméra MJ. La marche des personnages et le protocole invité restent sur les règles de traversée existantes. Il ne s'agit pas d'une géométrie stencil récursive complète : le rendu est une projection recadrée de géométrie résidente avec clipping. Les tests de la scène partagée et les performances réelles en navigateur sont à valider.

## Correctif de stabilité intermonde

Le vol MJ attend côté source si la destination n'est pas prête, et le portail en cours de franchissement est prioritaire pour le préchargement. Les shaders V2 et le compositeur d'eau d'origine sont conservés. Le rendu stencil natif et le masque analytique au seuil introduits dans la PR #98 ont été retirés du moteur après un signalement de perte du contexte WebGL sous ANGLE/D3D11. Le laboratoire autonome reste disponible dans `experiments/spatial-v3.html`. La validation du stencil sur matériel réel devra précéder toute réactivation.

## Stabilisation du changement de monde (ANGLE/D3D11)

Le préchargement ne bloque plus indéfiniment le vol MJ : après deux secondes de pression continue au même seuil, Brume charge la carte normalement à la position et orientation transformées si la promotion n'est pas possible. Le seuil d'attente conserve un centimètre de recul lorsque le segment le permet. Relâcher les touches, changer de destination ou reculer annule l'attente. Lors d'un chargement à froid, la scène secondaire est libérée et le préchargement reprend après la préparation de la scène principale. La sauvegarde complète d'un franchissement à chaud passe par la file existante. Les deux fonctions de shader signalées par ANGLE (échantillonnage de surface et brouillard manuel) ont désormais un résultat initialisé et une seule instruction de retour, sans changement de la recherche de brouillard ni du nombre d'échantillons de texture. Cette modification vise X4000 ; sa disparition sur le pilote D3D11 de l'utilisateur reste à vérifier. Aucun stencil ni gl_FragDepth ajouté.

## Réutilisation du monde quitté et budget de capture

La révision de rendu suit désormais la carte, et non le changement d'espace. Une scène de retour prête, inchangée et encore résidente conserve sa région et son horizon déjà publiés au lieu d'être reconstruite en aperçu de 32 cases. Sa variante d'ombres déjà rendue est conservée pendant la capture, sans mise à jour des ombres. Un changement de révision ou de réglages invalide cette réutilisation. La limite existante de deux scènes et l'expiration de la scène secondaire restent en place. Le changement de carte à chaud ne réinitialise plus les instantanés du terrain de toute la campagne. En qualité adaptative, la vue principale reste prioritaire et les vues supplémentaires sont interrompues si le coût CPU de préparation/capture dépasse un quart du budget de l'image. Le profilage distingue les durées de préparation et de capture ainsi que les réutilisations et arrêts de budget. Aucun nouveau shader ; la première compilation GPU et les vraies transitions à froid restent à mesurer sur le GPU de l'utilisateur.


## Orientation spatiale des ouvertures

Le portail dispose d’une orientation Y et d’une inclinaison X (-90 à +90 degrés), modifiables dans l’inspecteur et au moyen de deux anneaux. Une sortie par coordonnées possède également une inclinaison. La même transformation rigide relie la vue, les segments de déplacement et les projectiles ; en vol MJ, l’orientation de la caméra est conservée à travers le passage, roulis compris. Le personnage conserve sa gravité et les règles de placement sur grille. Le shader de bulle et la résidence des mondes restent ceux de la PR #102. L’interaction distante et la présentation des effets traversants nécessitent des tests d’intégration supplémentaires.


### Visée et casse à travers une ouverture

La visée de construction et l’inspecteur utilisent le rayon transformé par l’ouverture effectivement rendue. Un obstacle avant le portail gagne ; la distance restante est mesurée après la sortie. Les résultats portent la carte de destination et la casse agit sur cette carte sans changer la carte active. Les groupes verrouillés restent protégés, l’annulation conserve un instantané de la campagne et le cache de la destination est invalidé. La sélection distante dispose d’un inspecteur dédié et d’un contour dans la vue capturée (Alt conserve la sélection locale). La construction directe (blocs, portes, objets, arbres, schémas) et le pinceau de terrain réutilisent les outils de la carte cible. Le contour de prévisualisation est dessiné dans la capture et la pose utilise la direction transformée. Les outils de brouillard, cadres, pipette et sélection de zone restent locaux ; pas de récursion dans les ouvertures non rendues. Le rayon physique n’imite pas la réfraction optique décorative transitoire.


### Effets dans les deux cartes

La simulation des projectiles n’avance qu’une fois par image ; les événements visuels sont distribués par carte, y compris les débris des impacts distants. La capture utilise un ensemble de particules et de lentilles indépendant de la caméra principale. Les effets optiques lisent les dimensions réelles et la couleur linéaire de la cible de rendu ; la lentille gravitationnelle conserve un budget de deux effets optiques visibles et reste disponible en qualité minimale. Les effets audio, les dégâts et le tremblement ne sont pas déclenchés une seconde fois. Les effets optiques restent à valider sur WebGL2 matériel avec portails inclinés, effets simultanés et changement de carte.


### Stabilité de l’ouverture et du terrain distant

La projection de l’ouverture utilise la matrice modèle-vue relative à la caméra, et son polygone est découpé au voisinage du plan proche avec un tampon GPU fixe. Le shader de bulle ne révèle pas le monde source si la capture est indisponible. Une capture distante n’est publiée qu’une fois la géométrie prête ; une marge de terrain de 16 cases autour de la sortie évite une capture locale au bord de la résidence. L’horizon secondaire reste borné à 64–128 cases et sa taille ne varie plus avec les paliers de qualité des captures. Les tests de précision à 500 000 unités et les tests de refus d’une scène incomplète couvrent ces changements. Les captures utilisateur doivent encore être reproduites en WebGL2 réel.


### Redressement de la caméra MJ après franchissement

La première image conserve la transformation rigide exacte de l'ouverture, puis la caméra MJ rétablit progressivement la verticale du monde de destination (180–480 ms selon le roulis). Le redressement ne change ni la direction du regard ni la position, fonctionne sans touche enfoncée et ne modifie pas les portails, les projectiles ou les personnages. Le rendu revient à son régime normal dès la fin de la transition. Les anciennes sauvegardes contenant un roulis résiduel sont également redressées lors du premier affichage MJ.


### Vue autorisée par personnage

Le MJ choisit dans les propriétés de chaque portail : MJ uniquement, tous les personnages (par défaut), ou personnages sélectionnés. La permission suit l’identité du personnage, y compris si le MJ en prend le contrôle. Elle ne modifie pas les conditions de traversée. Une vue autorisée utilise une projection publique bornée autour de la sortie et un seul contexte secondaire par image ; les groupes cachés, secrets, objets dans le brouillard et données privées des personnages sont filtrés. La visibilité source est contrôlée par une ligne de vue et la distance de rendu du personnage ; la capture est limitée à 64 unités. Les mondes procéduraux conservent les paramètres de génération nécessaires au rendu, comme la carte publique normale : ce n’est pas un mécanisme anti-reconstruction du terrain naturel. Les effets distants transitoires ne sont pas inclus dans cette première publication joueur.

En session en ligne (protocole 8), le serveur authentifie l'invitation et reconstruit les vues autorisées depuis le personnage attribué. Seules les cartes de destination référencées sont synchronisées du MJ vers le serveur (maximum huit), les acteurs distants sont actualisés séparément à 4 Hz, et le client ne reçoit que deux instantanés autorisés proches au maximum, versionnés pour éviter de répéter leur géométrie. Un retrait d'autorisation supprime la vue au prochain état et interdit les nouvelles requêtes d'images réservées à celle-ci. Une donnée déjà reçue ne peut pas être effacée d'un navigateur non fiable. Le serveur, le MJ et les invités doivent tous utiliser la même version du protocole.

L'éclairage et la météo sont synchronisés avec les acteurs, sans reconstruire ni retransmettre les instantanés de géométrie à chaque variation de l'heure du monde.


### Contours cohérents et nouvelles silhouettes

Les neuf silhouettes utilisent une équation de masque commune à la détection de passage, au ciblage et à la réfraction. Les formes polygonales (fissure, déchirure, brèche cristalline) partagent leurs profils de sommets entre JavaScript et le shader ; les autres utilisent des profils analytiques. Le rayon normalisé vaut 1 sur le contour. Le bord lumineux et la courbure de la bulle sont calculés avec ce même rayon, même aux coins d'une porte, au lieu de prendre une distance elliptique indépendante. Le réglage Épaisseur du bord lumineux (0,015–0,2, par défaut 0,075) est conservé dans la configuration du portail. Aucun cadre 3D, halo séparé, texture de masque ou nouvelle passe de rendu n'est ajouté ; le quad recadré près de la caméra garde ses tampons fixes. Les anciennes formes et les permissions de visibilité sont conservées. Les variantes sont déterministes, sans graine personnalisée ; le contour de construction est la silhouette réelle, pas son rectangle englobant. La distorsion optique est décorative et ne dévie pas les rayons physiques.

Les nouveaux portails sont visibles par tous les personnages par défaut, sous réserve du brouillard et des secrets. Les droits enregistrés des anciens portails restent inchangés. Alt + molette sur un portail équipé change sa forme, avec silhouette dans la barre rapide et dans le menu. Le clic de sélection MJ utilise une enveloppe légèrement agrandie ; Alt + clic inspecte la destination. Le franchissement et les projectiles conservent le masque exact.


### Chargement GPU progressif et visibilité par défaut

Le profil du 3 décembre 2026 (594 images, P50 16,6 ms, P99 74,2 ms, maximum 756,1 ms) montre 740,4 ms dans WebGL + ombres au retour et 471 / 148 ms pour deux captures distantes avec géométrie déjà résidente. Les sauvegardes observées prennent moins de 1 ms. Le nouveau préchauffage GPU soumet de petits lots de programmes Three.js, vérifie leur disponibilité sur les images suivantes, puis effectue les premiers transferts/dessins par lots dans une cible temporaire de 32 × 32. Le contexte et les lumières réels sont conservés. Une ouverture n'affiche pas un tampon périmé : la vue réelle apparaît progressivement (180 ms) après préparation. La promotion d'une carte froide attend aussi les variantes de shaders du rendu principal, avec un délai de secours borné à 8 s quand cette préparation est active. Les ombres de destination sont initialisées une par une pendant la transition, le rayon préparé étant conservé 1,5 s avant l'extension normale de l'horizon. Les appels GPU individuels restent indivisibles : le budget est un budget de soumission, pas une garantie de 60 FPS. Les compteurs portalGpuWarmSlices, portalGpuCompileBatches, portalGpuUploadBatches, portalGpuWarmMs et portalGpuWarmMaxMs permettent de mesurer les nouveaux coûts.

Une configuration sans droit explicite est désormais publique ; les valeurs explicites MJ uniquement et personnages sélectionnés restent prioritaires. La portée de l'ouverture côté joueur suit la distance de rendu configurée pour son personnage, au lieu du seuil fixe de 32 cases, avec les mêmes contrôles de brouillard, d'occlusion et de secrets. La projection distante reste limitée à deux vues, et le rayon de la destination reste borné. Les anciens 'mj' déjà sauvegardés par les versions précédentes ne peuvent pas être distingués des choix volontaires ; ils ne sont pas modifiés automatiquement.

Le préchauffage GPU soumet au maximum un objet représentatif à compiler par image, puis des lots de transferts adaptatifs de huit objets et 2 Mio au maximum (un objet indivisible peut dépasser cette limite). Les lots sont réduits lorsqu'une soumission précédente dépasse 4 ms. Les ombres restent cadencées jusqu'à la fin de leur file, même si la transition dure plus de 2,5 s.

Correction du test `high-refresh-scheduler.mjs` : suppression d'une accolade surnuméraire dans son état de simulation. Les assertions de cadence native, coalescence et arrêt à l'inactivité sont inchangées.


### Plusieurs portails visibles

Le budget adaptatif limite les nouvelles captures par image, non les textures visibles. Jusqu'à quatre ouvertures à l'écran conservent chacune leur dernière capture complète, avec la matrice de projection locale et le rectangle d'origine. Les mises à jour tournent entre les vues, la traversée imminente restant prioritaire. Une vue différée est réaffichée sur sa membrane sans étirer les bords de la texture ; elle n'est pas une nouvelle perspective 3D et ne permet pas de modifier des objets distants avant actualisation. La révocation, la désactivation, le changement de carte, de côté, de destination, de transformation ou de révision invalident immédiatement la capture. Les ouvertures hors sélection ne conservent pas de tampon. Le mode minimal manuel conserve son comportement sans vue réelle.

La mémoire géométrique reste limitée à une scène secondaire. Pour des destinations différentes, la préparation garde son propriétaire jusqu'à disponibilité puis pendant 900 ms, avec rotation après 8 s maximum hors franchissement prioritaire. Les anciennes captures valides restent visibles pendant la préparation de la suivante. `portalCachedViews` distingue les images conservées des captures réellement calculées sur l'image courante. La cadence effective des vues dépend donc du budget et de la complexité des destinations.


### Fenêtre 3D, téléportation simple et permissions

La fenêtre dynamique publie le premier rendu dont la géométrie et les ressources de capture sont prêtes ; les variantes GPU nécessaires au premier plan continuent leur préparation séparément. La traversée et les interactions distantes exigent toujours la disponibilité complète. Les captures différées ont une marge de projection et une couverture adoucie ; une capture largement incomplète n'est pas affichée par morceaux. En mode adaptatif sous surcharge, les effets du portail conservent leurs particules mais peuvent éviter la passe de distorsion optique supplémentaire. La qualité réelle reste dépendante de la machine.

Dans l'inspecteur MJ, désactiver la fenêtre 3D supprime son préchargement. Le vol MJ téléporte alors à la destination sous la couverture de chargement, même dans la même carte. Le passage des personnages, des projectiles et des sorts offensifs est indépendant, autorisé par défaut et configurable. Un tir interdit se dissipe au plan ; le compositeur de projectiles permet de choisir projectile ou sort offensif, avec projectile comme valeur historique. Les permissions de vision existantes restent distinctes.

Le menu contextuel MJ d'un personnage propose le suivi caméra en troisième personne. Le dégagement visuel est activé au démarrage du suivi, modifiable via le menu contextuel ou le réglage de lisibilité ; la caméra de suivi MJ peut conserver son recul à travers les obstacles lorsque cette option est active. Aucun changement de collision du personnage ou de vision des invités.


### Portails d'observation et suivi MJ sans contrôle

Le suivi MJ en troisième personne est une observation en lecture seule : pas de clic de déplacement, de glisser-déposer, de commande de mouvement, d'orientation ou de franchissement du personnage. Clic droit pour orbiter, Échap ou le bouton de sortie pour quitter. Les déplacements effectués par le joueur connecté restent indépendants.

Dans l'inspecteur d'un portail, **Type de destination → Observer un joueur / PNJ** sélectionne une caméra en troisième personne qui suit le personnage, y compris lors d'un changement de carte. L'ouverture est une véritable fenêtre 3D : un plan incliné mobile suit le personnage et transforme la pose du spectateur comme un portail spatial. La position du personnage et celle de sa fenêtre sont lissées ensemble à chaque rendu, l'azimut reste stable lorsque le personnage se tourne. La scène résidente se rafraîchit séparément, sans reconstruire le monde à chaque pas. Le dégagement visuel optionnel agit dans la scène d'observation, jamais sur la scène physique ni les collisions. Le mode observation est non traversable et n'autorise aucun tir ou édition à distance.

L'accès est MJ uniquement lors de l'activation du mode ; le MJ peut ensuite choisir tous les personnages ou une liste de personnages autorisés. Les vues des invités utilisent les projections publiques existantes (pas de cible secrète, de groupe caché ni de cible dans le brouillard). Une révocation invalide la capture, même si le personnage n'a pas bougé. Les portails spatiaux et les téléportations simples conservent leur fonctionnement. Le moteur conserve sa limite de deux scènes résidentes ; l'observation utilise la scène secondaire et ne peut pas être promue en scène jouable.


### Franchissement en troisième personne

Un clic sur la surface d'une brèche spatiale sélectionne son ouverture, et non le terrain visible derrière. Le chemin est calculé vers une case praticable à hauteur du passage. À l'arrivée, l'ouverture et la destination sont revérifiées : le passage a lieu seulement si le personnage atteint le seuil et si l'arrivée et les permissions sont toujours valides. Une fenêtre d'observation reste non traversable. Le mode sans vue distante conserve son chargement au franchissement. Les déplacements de personnages ne sont pas des modifications de terrain et ne doivent pas invalider systématiquement les scènes résidentes.

La session locale permet les passages vers une autre carte. Pour les invités réseau, le clic tactique fonctionne dans la carte active ; le protocole actuel associe tous les invités à la carte publiée par le MJ et ne permet pas de franchissement individuel inter-cartes sans changement d'architecture de session. Le serveur ne reçoit qu'un identifiant de portail, jamais une destination de téléportation arbitraire, et contrôle le tour, la visibilité, les droits et l'arrivée.

Une scène d'observation conserve une région bornée plus large et ne renouvelle la préparation statique d'une scène prête qu'environ toutes les 750 ms. Le rendu de perspective reste indépendant de cette cadence. La priorité de préparation d'une scène prête est conservée au moins quatre secondes en l'absence de passage imminent ou de mouvement du spectateur. Les retraits de personnages autorisés invalident les captures publiques immédiatement ; les ajouts ne relancent pas le fondu initial.

Un clic à travers une fenêtre spatiale visible peut maintenant ajouter un deuxième trajet calculé depuis l'arrivée réelle. Les marqueurs de la seconde carte sont dessinés dans la capture du portail et ne débordent pas sur la scène de départ. Le franchissement est indépendant du deuxième trajet : ciel, vide, obstacle, destination masquée ou mode sans vue donnent un trajet limité au seuil. Le trajet restant est recalculé après le chargement pour éviter les obstacles apparus entre-temps. Ce prolongement est réservé à la session locale, sans étendre les droits des invités réseau.

Les auras ont une passe de transparence dédiée en présence d'eau naturelle. La profondeur des solides est copiée une fois sur le GPU juste avant le premier rendu d'eau ; les filaments et particules d'aura sont ensuite composités après l'eau, en testant cette profondeur plutôt que celle du liquide. Les murs et le relief continuent donc de masquer les auras. Les explosions conservent leur traitement d'occlusion. Les lots d'aura et d'ambiance se partagent le budget de particules existant ; aucun second rendu complet du monde n'est ajouté. Le chemin de rendu de secours sans copie de profondeur GPU conserve son comportement antérieur pour l'eau naturelle.
