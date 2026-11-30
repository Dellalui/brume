# Critères de finition et recette produit

**30 novembre 2026 — traduction opérationnelle de la [vision du créateur](../VISION.md).** Les tests et seuils détaillés sont des propositions de recette à valider avec le créateur et des utilisateurs. Aucune case ouverte n'est considérée comme livrée sur la seule base de ce document.

## 1. Définition du produit abouti

Brume est considéré comme abouti pour sa première aventure interactive complète lorsque le MJ peut **créer ou importer un univers, préparer une partie, accueillir des joueurs au spawn, leur laisser explorer librement, déclencher un passage collectif en tour par tour, orchestrer un combat avec attaques et patterns de boss, revenir à l'exploration et reprendre la campagne sauvegardée**.

Une partie locale constitue un jalon utile. La cible complète inclut des joueurs distincts sur une session auto-hébergée, puisque l'expérience souhaitée leur attribue des caméras individuelles et des commandes propres. Pas besoin d'attendre tous les contenus, presets ou extensions imaginables pour reconnaître que ce parcours fonctionne. Pas de déclaration de produit complet avant une recette de ce parcours.

## 2. Critères communs à toute fonctionnalité

Une tâche de la [roadmap](../ROADMAP.md) peut être cochée si le livrable annoncé existe et que sa preuve est liée (commit, test, mesure ou validation pertinente). Pour déclarer une fonctionnalité **complète** au sens produit, les critères suivants doivent également être satisfaits selon son périmètre :

1. Le parcours nominal est utilisable depuis l'interface ou l'API prévue ; les erreurs sont explicites, sans perte silencieuse.
2. Les modes MJ/joueur, permissions et changements de carte sont cohérents lorsqu'ils s'appliquent.
3. L'état nécessaire est sauvegardé, restaurable, migrable et annulable lorsque l'action est réversible.
4. Les interactions avec les autres sous-systèmes sont testées : règles, terrain, cibles, visibilité, temps et réseau selon le cas.
5. L'interface de base est utilisable sans script ; les options avancées restent facultatives.
6. Les tests de non-régression et le déploiement concerné réussissent ; les effets sur la fluidité sont mesurés si pertinents.
7. La documentation utilisateur et les limites sont à jour ; aucune dépendance payante obligatoire n'est introduite pour le cœur du jeu.

Les cases cochées historiquement attestent les capacités déjà présentes, pas forcément l'intégralité de ces critères sur chaque machine. Le pourcentage du README = nombre de tâches cochées / tâches listées, à poids égal. **100 % signifie que le périmètre listé est coché, pas une certification du produit ni une absence de bugs.** La recette suivante reste le contrôle de bout en bout.

## 3. Conditions de finition par chantier

| Chantier | Finition vérifiable |
| --- | --- |
| [R01 Monde](../ROADMAP.md#r01) | Créer/importer un monde, choisir un spawn sûr, explorer plusieurs lieux et cartes ; reprendre sans trou ou perte de position ; gérer un échec de chargement. |
| [R02 Construction](../ROADMAP.md#r02) | Poser, modifier, déplacer, détruire et réutiliser une structure ; édition persistante et undo cohérent, quel que soit le LOD. |
| [R03 Campagnes](../ROADMAP.md#r03) | Archive portable avec données et ressources ; réimport sur une origine/profil neuf ; sauvegarde échouée récupérable ; migration et restauration vérifiées. |
| [R04 Règles et combat](../ROADMAP.md#r04) | Configurer ses propres caractéristiques, actions, jets, tours, coûts et conséquences ; passage collectif exploration/tours puis retour sans perte d'état. |
| [R05 Événements](../ROADMAP.md#r05) | Créer sans code une zone et une réaction à un sort, cibler les entités ou volumes, appliquer conditions/actions, déclencher une attaque ou un pattern ; contrôler, journaliser et reprendre les automatismes. Extensions avancées via scripting facultatif et borné. |
| [R06 Narration](../ROADMAP.md#r06) | Préparer une rencontre, des choix de dialogue et des objectifs, révéler les indices autorisés, adapter la scène pendant une partie. |
| [R07 Mise en scène](../ROADMAP.md#r07) | Composer une attaque, un effet et une séquence cinématique compréhensible ; annuler ou interrompre ; ne pas confondre résultat de jeu et rendu. |
| [R08 Multijoueur](../ROADMAP.md#r08) | Au moins un MJ et deux joueurs sur des navigateurs distincts pour le scénario de recette proposé ; autorité de session, invitations, caméras individuelles et imposables, secrets filtrés, tours synchronisés, reconnexion. |
| [R09 Interface](../ROADMAP.md#r09) | Un MJ débutant prépare et lance l'aventure sans programmation ni paramètres du moteur obligatoires ; joueurs autonomes en exploration et combat ; commandes et overlays compréhensibles. |
| [R10 Affichage](../ROADMAP.md#r10) | Identité voxel/naturelle lisible ; profils adaptés au matériel ; scène de référence fluide, horizon conservé selon réglage, aucune différence de règles/collisions ; [protocole graphique](rendering.md). |
| [R11 Qualité](../ROADMAP.md#r11) | CI, tests navigateur, livraison traçable, licence de projet explicite, documentation d'auto-hébergement et restauration ; pas de dépendance payante imposée au cœur du jeu. |

## 4. Scénario de référence : une aventure complète

Proposition de campagne de démonstration neutre vis-à-vis des règles : un village, un chemin en forêt, un temple et un boss. Noms, univers et contenu pourront être remplacés. Le scénario vise à tester la mécanique, pas à imposer une direction narrative.

| Étape | Action et résultat attendu | État au 30/11/2026 |
| --- | --- | --- |
| A | Le MJ importe ou crée le monde, les règles, les personnages et les ressources. Aucun script nécessaire. | Partiel |
| B | Le MJ héberge la session et invite deux joueurs ; chaque personnage apparaît au spawn prévu. | À construire |
| C | Les joueurs explorent librement en première personne ou autre vue autorisée ; position et visibilité cohérentes. | Socle local existant, réseau à construire |
| D | Une zone détecte un joueur qui entre ou traverse ; une règle distincte détecte un sort lancé et résout les targets. | À construire sur les activations existantes |
| E | Un événement important (ou le MJ) engage collectivement le mode tour par tour ; aucun déplacement libre ne contourne l'initiative ; vue imposée possible. | À construire sur le combat existant |
| F | Le MJ déclenche une attaque simple, puis un pattern de boss avec phases, zone annoncée, cibles et conséquences selon les règles ; peut modifier ou interrompre. | À construire |
| G | Le boss est vaincu ou le MJ termine la rencontre ; les conséquences et objectifs restent ; chacun retrouve une vue autorisée et l'exploration. | À valider de bout en bout |
| H | Fermeture, restauration sur profil neuf, reconnexion et poursuite de l'aventure ; état et ressources conservés. | À construire / valider |
| I | Répéter sur une configuration modeste, avec réglages adaptés ; vérifier fluidité, lisibilité, secrets et absence de perte de données. | Non mesuré |

Pour chaque étape, enregistrer le SHA, le scénario, la configuration, les résultats et les incidents. Toute étape échouée est corrigée ou explicitement limitée avant déclaration d'achèvement. La validation repose sur une partie réelle ou une recette de bout en bout instrumentée, pas sur un nombre de fichiers ni la seule suite Node.

## 5. Jalons sans dates imposées

- **Socle portable** : protection des campagnes et import/export ; sécurisation de la base existante.
- **Aventure locale interactive** : règles configurables, zones, sorts, targets, transition exploration/tours et patterns simples, démonstration jouable par un MJ.
- **Aventure partagée auto-hébergée** : sessions, permissions et synchronisation, caméras par joueur et imposées, retour/reprise, scénario complet réussi.
- **Extensions** : bibliothèque d'univers, scripting avancé, contenu et fonctionnalités supplémentaires. Une extension décidée comme indispensable au scénario de référence doit être intégrée aux critères avant clôture, pas cochée par anticipation.

- **Extension conditionnelle mobile/table locale** : après le socle ordinateur et la session auto-hébergée, tester un MJ sur ordinateur et des joueurs sur téléphones/tablettes connectés au réseau local, y compris sans accès Internet. Vérifier la lisibilité, les commandes tactiles, les tours, les permissions, la reconnexion, les sauvegardes et la tenue des performances sur une partie prolongée. La 3D mobile est conditionnée aux mesures ; un compagnon léger est une option proposée. Ce jalon n'est pas requis pour déclarer la première aventure ordinateur complète. [Recette mobile](mobile-local.md).

Aucun jalon n'est daté ni déclaré atteint ici. Les décisions du créateur sont consignées dans [VISION.md](../VISION.md) ; les audits datés enregistrent les preuves et les problèmes techniques.
