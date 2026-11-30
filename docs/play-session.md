# Session privée de campagne

Première étape du multijoueur sur le serveur Node.js/SQLite. L'atelier MJ et les sauvegardes existants restent en place. GitHub Pages reste autonome : il ne peut pas héberger l'API de partie.

## Ouvrir une partie

1. Démarrer le serveur normal (npm start ou lanceur) et ouvrir un projet appartenant au profil MJ. L'ancienne campagne doit d'abord être importée dans un projet.
2. Ouvrir Joueurs. Créer une invitation nominative par joueur. Le lien contient un jeton aléatoire individuel dans son fragment, jamais la clé serveur. Copier et transmettre le lien en privé. La régénération invalide l'ancien lien.
3. Le joueur ouvre le lien. Tant qu'aucun héros de la carte active ne lui est attribué, il n'obtient aucun état du monde ni permission d'action.
4. Le MJ attribue un personnage de type héros (un invité par personnage). Il peut retirer l'attribution, révoquer ou renouveler le lien.
5. Le joueur dispose d'un menu Déplacement, Ping, Mesure et Paramètres. Exploration première personne : ZQSD/WASD/flèches, souris capturée par clic, espace pour sauter, Ctrl pour courir et Maj pour s’accroupir. Échap libère la souris ; clic droit maintenu permet de regarder sans capture. En combat, clic sur une destination proche ; seuls les déplacements du personnage dont c'est le tour sont acceptés. Le MJ choisit les participants et le tour suivant dans son menu existant.
6. La transition première personne / vue tactique est interpolée sur 650 ms, sans délai d'application des permissions. Le MJ conserve sa caméra indépendante. Les pings sont partagés sur la carte active, filtrés par la perception ; mesure locale en 3D, avec convention actuelle 1 case = 1,5 m.
7. Le MJ règle les PV, les barres personnalisées et les noms. Les réglages de personnage existants (showHealth et visibilité de chaque barre) restent prioritaires ; le joueur peut masquer davantage ses propres barres. Les valeurs cachées ne sont pas incluses dans le flux joueur. Les autres personnages visibles sont rendus avec leurs apparences et positions.
8. Arrêter la session depuis Joueurs ou fermer l'éditeur. Les invitations et paramètres restent dans SQLite ; la présence, les pings et le monde live sont temporaires. Après une coupure, rouvrir Joueurs pour reprendre.

## Réseau local

Mode admin de test : npm run start:demo, uniquement 127.0.0.1:8081. Deux onglets sur le même PC suffisent pour tester. Ne pas ouvrir ce mode au LAN.

Serveur normal sur le LAN, avec une clé d'hôte forte et un réseau de confiance :

PowerShell : définir $env:BRUME_HOST = '0.0.0.0' puis npm start.

Linux : BRUME_HOST=0.0.0.0 npm start.

Renseigner dans Joueurs l'adresse réellement joignable par les autres appareils, par exemple http://192.168.1.10:8080 (remplacer par l'IP de l'hôte). Autoriser le port uniquement sur le réseau privé si nécessaire. localhost désigne toujours la machine du joueur, pas celle du MJ. Ne pas publier cette version de démonstration sur Internet ; pas de TLS intégré, profils MJ fictifs et liens de type capacité.

## Architecture et limites de cette étape

- Invitation persistante : data/projects/play.sqlite ; seul le hash SHA-256 du jeton aléatoire est stocké. Les routes de gestion utilisent la session du propriétaire existante. Les routes invité n'autorisent ni lecture/écriture des sauvegardes, ni édition, ni accès aux autres cartes. Révocation côté serveur à chaque requête ; les invitations sont des secrets partageables, pas des identités vérifiées.
- Une fenêtre MJ active par campagne. Le serveur conserve une photographie de la carte en mémoire et transmet la géométrie publique seulement à sa nouvelle version, puis des états de personnages légers. Les invités ne reçoivent ni scripts, ni notes, ni inventaires, ni fiches, ni objets marqués secrets ou groupes masqués. Les acteurs hors portée, derrière un obstacle ou dans le brouillard sont exclus des états ; filtrage des images par références autorisées. Le rendu conserve sa perception locale. **Limite :** les données du terrain public (dont la graine procédurale et les zones de brouillard) restent inspectables par un invité attribué. Ce prototype ne garantit pas la confidentialité intégrale des zones inexplorées.
- Pas de second écrivain SQLite pour les joueurs. Les intentions bornées et authentifiées sont relues par le MJ ; son moteur de collision traite la marche et le pathfinding. Les pas de marche sont calculés à 60 Hz en temps simulé avec le même moteur chez le joueur et le MJ. Le MJ confirme les numéros de pas exécutés avec sa photographie des acteurs, indépendamment de ses rafraîchissements graphiques. Le MJ enregistre le résultat par son mécanisme de sauvegarde normal. Les gestes de combat avancés, attaques, sorts, interactions, événements réseau, chat, dés, passage automatique de carte et synchronisation des éditeurs ne sont pas encore implémentés. Le MJ doit réattribuer un héros en cas de changement de carte. L'initiative ne définit pas encore un budget universel de mouvement.
- Transport HTTP : synchronisation MJ cadencée par le serveur (20 ms minimum), états des joueurs actifs et envoi des lots de commandes visés toutes les 20 ms (une seule requête en vol par flux ; 250 ms pour les joueurs en attente). Interpolation des autres personnages sur 16 à 40 ms, sans redémarrage sur une pose identique. Le budget de 60 pas simulés/s reste inchangé ; les paquets de marche ont un plafond distinct de 60 requêtes/s, les autres actions restent limitées à 12/s. Objectif de réactivité d'environ 60 ms côté MJ sur un réseau rapide, hors surcharge et hors garantie de latence de bout en bout. Prédiction locale à pas fixe, réconciliation des pas acquittés et correction progressive des petits écarts. La file contient au maximum 90 pas non acquittés ; pas de pose ou de durée fournie par le client. Le serveur borne la quantité de simulation au temps réel et les doublons sont idempotents. Le MJ doit rester actif ; une suspension complète du navigateur ou une coupure prolongée arrête la prédiction. Aucun débit ou gain FPS garanti ; tests LAN réels et grosses campagnes encore nécessaires. Les réglages d'affichage sont locaux et ne peuvent pas augmenter les droits.
- La persistance des invitations ne rend pas les liens publics : ne les communiquez qu'aux personnes invitées. Les exportations de campagne restent portables, sans les invitations ni les secrets de session propres au serveur.

- Présentation réseau : la vue MJ interpole les poses reçues sans modifier les coordonnées de simulation ni les sauvegardes. Les effets de carte et les impacts visuels (projectiles et explosions) sont publiés à part, filtrés par niveau, brouillard et visibilité ; aucune destruction n’est simulée chez l’invité. La barre arcanique reprend les neuf emplacements, les ressources, la bourse visible et l’état du corps du personnage attribué ; les données personnelles des autres personnages restent privées. Le niveau de détail (LOD) et la qualité des effets sont des réglages locaux, le niveau du personnage est en lecture seule.

- Protocole live v3 : redémarrer le serveur SQLite et recharger les deux clients après mise à jour. Le flux conserve les impacts jusqu’à la fin de leur animation et avance également dans un onglet MJ masqué ; un contact à la surface d’un voxel peut être affiché au point visible le plus proche, sans publier un point occulté ni traverser le brouillard. Les couches très brèves ont une durée réseau minimale de 250 ms.
