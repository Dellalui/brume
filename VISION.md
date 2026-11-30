# Vision produit — Les Brumes

**Décisions du créateur, 30 novembre 2026.** Ce document définit l'identité voulue de Brume. Il ne présente pas les fonctions futures comme déjà disponibles. Le [README](README.md) résume cette vision ; la [roadmap](ROADMAP.md) suit les livrables ; les [critères de finition](docs/acceptance.md) permettent d'en vérifier l'achèvement.

## 1. Identité

**Les Brumes est un hybride entre une table virtuelle de jeu de rôle (VTT) et un jeu vidéo RPG : un univers librement explorable, scénarisable par son maître du jeu, qui bascule en jeu tactique lorsque la situation le demande.**

Ce n'est pas une tentative de remplacer le MJ par une intelligence artificielle, ni de créer un MMORPG, ni d'imposer un nouveau système de règles. Les outils numériques doivent enrichir la partie sur table : donner une représentation plus convaincante des lieux et des événements, laisser les personnages se déplacer naturellement et faciliter les tâches répétitives.

Brume s'adresse à **tous les rôlistes**, du débutant qui souhaite préparer sa première scène au MJ expérimenté qui veut créer des mécaniques originales. La profondeur des possibilités ne doit pas rendre les fonctions de base difficiles à utiliser.

## 2. Pourquoi ce projet existe

Le créateur souhaite rendre l'immersion et la création de mondes accessibles sans devoir payer des outils coûteux. Les VTT existants ne sont pas tous payants, mais l'objectif de Brume est de supprimer autant que possible les barrières financières et techniques : un logiciel gratuit, open source et auto-hébergeable, avec une représentation 3D plus expressive et un contrôle local des campagnes.

L'IA accompagne la réalisation du projet et peut aider à démocratiser sa création. La vision ne suppose ni un abonnement à une IA, ni une génération par IA obligatoire pour jouer, ni un service distant imposé. L'éventuelle intégration d'assistants dans le produit est une décision distincte, non prise ici.

L'originalité recherchée n'est pas d'inventer isolément la première personne, le tour par tour ou les déclencheurs. C'est de réunir ces éléments dans un seul atelier cohérent, qui reste utilisable comme une vraie table de jeu.

## 3. Principes non négociables

| Principe | Conséquence produit |
| --- | --- |
| Accessibilité économique | Gratuit et open source à terme ; pas de paiement nécessaire pour les fonctions centrales de création et de jeu. |
| Hébergement libre | Pouvoir héberger Brume chez soi ; garder ses données et transférer ses campagnes. Les ressources et frais éventuels de l'hébergeur restent distincts du prix du logiciel. |
| Fluidité | Privilégier les PC modestes ; la beauté du rendu ne doit pas compromettre la jouabilité. |
| Identité visuelle | Mélange voxel et rendu naturel, lisibilité des volumes, détails organiques et ambiance immersive. |
| Liberté du MJ | Contrôle des scènes, déclencheurs, règles, actions, vues et rythme ; scripting facultatif pour les usages avancés. |
| Liberté du joueur | Choix de la vue et mouvement libre en exploration, dans les règles et permissions fixées par le MJ. |
| Règles ouvertes | Caractéristiques, jets, actions, sorts, états et combat personnalisables ; aucun système de JDR obligatoire. |
| Simplicité | Les tâches fréquentes doivent être réalisables sans code et sans connaître le moteur graphique. |
| Improvisation | Possibilité de suspendre, modifier ou déclencher manuellement les automatismes ; le MJ reste maître de l'histoire. |

L'arbitrage est simple : si une fonction augmente beaucoup la complexité ou le coût matériel sans améliorer une partie, elle ne devient pas un prérequis du produit. Le mode avancé reste disponible sans encombrer le parcours débutant.

## 4. Expérience idéale d'une partie

1. **Préparer un univers.** Le MJ crée ou importe une campagne avec son univers, ses cartes, règles, personnages, lieux, ressources et événements. Il peut aussi partir d'une campagne existante et la modifier.
2. **Accueillir les joueurs.** Les joueurs rejoignent la partie, reçoivent leurs personnages et apparaissent au spawn prévu par le MJ. Ils voient uniquement ce que leur rôle autorise.
3. **Explorer librement.** La première personne est au cœur de l'expérience immersive ; les joueurs peuvent aussi choisir une autre vue autorisée, tactique ou troisième personne. Ils marchent, observent, interagissent, parlent et lancent des actions selon leur personnage et les règles de la campagne.
4. **Détecter un événement important.** Un joueur entre dans une zone, lance un sort, déclenche un piège, rencontre un adversaire ou atteint un objectif. Une règle de campagne ou une action du MJ provoque la transition.
5. **Passer collectivement en tour par tour.** Le MJ ou l'automatisme arrête l'exploration libre pour le groupe concerné, synchronise l'état des participants et active les tours et actions autorisés. Le MJ peut imposer une vue adaptée ; aucune préférence de caméra ne doit contourner les tours.
6. **Jouer la rencontre.** Le MJ déclenche des attaques simples, des séquences d'actions, des patterns de boss, des zones télégraphiées, des réactions et des conséquences. Il garde la possibilité de les interrompre ou de les modifier. Les règles personnalisées décident des résultats ; les effets et l'environnement les rendent visibles.
7. **Revenir à l'exploration.** La rencontre terminée, les modifications du monde, les états, les objectifs et les conséquences restent en place. Le groupe reprend sa liberté de mouvement, la caméra imposée est libérée selon le choix du MJ, et la campagne peut être reprise plus tard.

Le schéma de principe :

```mermaid
flowchart TD
    A["Univers créé ou importé par le MJ"] --> B["Arrivée des joueurs au spawn"]
    B --> C["Exploration libre en temps réel"]
    C --> D{"Événement important ?"}
    D -->|Non| C
    D -->|MJ ou automatisme| E["Transition collective en tour par tour"]
    E --> F["Actions, sorts et patterns de boss"]
    F --> G{"Rencontre terminée ?"}
    G -->|Non| F
    G -->|Oui| H["Conséquences conservées"]
    H --> C
```

Le parcours doit pouvoir fonctionner sur un hébergement personnel. Le mode local déjà présent n'est pas une preuve de multijoueur : sessions réseau, autorité MJ, isolation des informations et synchronisation sont encore à construire.

## 5. Deux couches de création

### Création accessible, sans programmation

Le MJ place des zones et compose des événements : **déclencheur → cibles (targets) → conditions → actions → répétition**. Il utilise des modèles, prévisualise les zones et actions, simule une règle puis décide de l'activer. Il peut produire un combat de boss, une embuscade, une énigme ou une scène narrative sans écrire de script.

Une condition peut vérifier une caractéristique personnalisée, un état, un tag, un objet ou une variable. Une action peut changer le décor, lancer un effet, déplacer une entité, démarrer ou terminer un combat. Les attaques, les sorts et leurs résultats de règles doivent être séparés des effets graphiques.

### Création avancée, scripting facultatif

Le scripting doit étendre les mêmes capacités, pas créer un second moteur ou obliger les utilisateurs à apprendre un langage pour les opérations de base. La proposition technique est une API documentée et limitée, isolée du stockage et du réseau du navigateur par défaut, avec budgets d'exécution, validation des opérations, contrôle MJ et gestion des erreurs. Un script importé ne doit jamais s'exécuter automatiquement sans confiance explicite. Le langage, le format et le mécanisme d'isolation restent à décider après étude technique.

## 6. Direction graphique et affichage

Le monde doit conserver la liberté et la lisibilité du voxel tout en donnant un aspect naturel à la végétation, à l'eau, aux matières, aux ombres et aux atmosphères. Pas de course au photoréalisme au détriment des machines ordinaires.

Le mode de jeu, les informations visibles et le niveau de détail graphique sont indépendants : choisir une caméra ou un réglage de qualité ne change ni les règles, ni les collisions, ni les informations secrètes autorisées. Voir [gestion de l'affichage](docs/rendering.md).

## 7. Quand considérer Brume comme complet ?

La définition donnée par le créateur est : **quand le MJ peut créer et faire jouer une aventure interactive complète**.

Il ne s'agit pas d'attendre l'ajout de toutes les idées possibles. Le jalon de référence est une aventure réellement préparée, importable ou créée, explorée librement, ponctuée d'événements et de rencontres au tour par tour, jouée jusqu'à son terme, puis sauvegardée et reprise sans perte.

Le multijoueur et l'auto-hébergement font partie de l'expérience cible décrite ; un parcours local peut constituer une étape intermédiaire, pas être présenté comme la réalisation intégrale de cette vision. Les [critères de finition](docs/acceptance.md) distinguent cette recette de bout en bout des pourcentages de tâches de la roadmap. La licence du code, les seuils matériels mesurables, la technologie réseau et le langage de scripting ne sont pas encore arrêtés.

## 8. Distribution et gouvernance

L'intention est **gratuit et open source**. Le dépôt est déjà public, et un déploiement statique est possible via GitHub Pages ou Docker/Caddy. La licence de Brume doit encore être choisie et ajoutée par le propriétaire ; la visibilité publique ne constitue pas à elle seule une autorisation open source. Les licences du code tiers, des modèles et des textures doivent être respectées, y compris pour les univers importés.

L'auto-hébergement du futur mode multijoueur doit rester possible sans dépendance exclusive à une plateforme propriétaire. Les éventuels services facultatifs, le modèle de contribution et la gouvernance ne sont pas définis dans ce document.

## 9. Extension mobile et parties autour d'une table

**Décision complémentaire du créateur, 30 novembre 2026 :** proposer dans un second temps une version mobile, si les performances le permettent. Cette extension doit aussi permettre d'utiliser Brume pendant une vraie partie de JDR autour d'une table, avec un hébergement local chez le MJ, sans accès Internet obligatoire pour les fonctions centrales.

La priorité reste l'aventure interactive complète sur ordinateur. Le mobile n'est pas un prérequis à sa première recette et ne doit pas retarder la stabilité du socle. Le projet peut ensuite étudier deux niveaux complémentaires : une vue compagnon légère (fiche, dés, initiative, actions, informations autorisées) et une vue de jeu 3D tactile, sous réserve de tests sur téléphones et tablettes réels. Ces modes sont des pistes proposées, pas une décision sur le format final (site adaptatif, PWA ou application native).

Le MJ héberge la session sur sa machine ou un serveur local. Les joueurs présents se connectent sur le même réseau Wi-Fi/LAN avec l'adresse locale de l'hôte ; `localhost` désigne uniquement l'appareil qui exécute le service. Une invitation locale, éventuellement sous forme de QR code, facilite l'accès sans compte externe obligatoire. L'autorité, les tours, les permissions et la sauvegarde restent communs à tous les clients. Voir [mobile et table locale](docs/mobile-local.md).

Les évolutions sont suivies dans Git, le README est recalculé depuis le registre des tâches, et les audits datés restent consultables. Aucun calendrier de livraison ni promesse de performance chiffrée non testée n'est déduit de cette vision.
