# Roadmap et avancement de Brume

**Dernière révision du suivi : 2026-11-30.** Baseline fonctionnelle : [`7fc0b8b`](https://github.com/Dellalui/brume/commit/7fc0b8b0cec6bdcf37a315bc7da709fc45c64b38) ; [audit du 30/11/2026](docs/audits/2026-11-30.md) ; [CI de référence : 174/174 et WebGL/Pages OK](https://github.com/Dellalui/brume/actions/runs/46430291531).

Ce document est le registre de référence des tâches. Le [README](README.md#avancement-du-projet) affiche son tableau de bord. Les cases cochées attestent une capacité existante, référencée dans le code ou la CI, et non une recette exhaustive sur toutes les machines. Les cases non cochées sont des livrables proposés, partiels ou non validés. Aucune date de sortie ni estimation de durée n'est engagée. Les IDs sont stables ; une tâche ne compte qu'une fois.

## Vision et définition de l'achèvement

La direction de référence est [VISION.md](VISION.md), issue des réponses du créateur le 30/11/2026. La [gestion de l'affichage](docs/rendering.md) et les [critères de finition](docs/acceptance.md) précisent les exigences de produit. Le but n'est pas de cocher tous les contenus imaginables, mais de permettre au MJ de créer et faire jouer une aventure interactive complète, de l'arrivée au spawn jusqu'à la reprise de la campagne, avec exploration libre et transition collective en tour par tour.

## Comment utiliser le suivi

- **P0** protection des campagnes ; **P1** expérience centrale et fiabilité ; **P2** extension planifiée.
- Une case n'est cochée qu'après livraison et preuve (commit, test, capture ou mesure selon le besoin). Une idée ou un prototype non validé ne compte pas.
- Pour distinguer un travail réellement commencé, ajouter `[EN COURS]` au texte de la tâche ouverte ; `[BLOQUÉ]` si nécessaire, avec une courte raison. Le calcul du pourcentage ne change pas tant que la case reste ouverte.
- Modifier les cases ici, puis lancer `npm run roadmap` ou `node scripts/update-roadmap.mjs` pour recalculer le README. `node scripts/update-roadmap.mjs --check` vérifie la cohérence sans écrire.
- Calcul : tâches cochées / tâches listées, poids identique. Ce n'est pas un pourcentage du temps de développement, de qualité, de complexité ni de préparation commerciale. Le total peut baisser lorsque de nouvelles tâches sont ajoutées.
- Les risques techniques restent suivis par leurs IDs dans [AUDIT.md](AUDIT.md). Les audits datés restent immuables.

## Ordre recommandé

1. R03 : export/import et récupération, avant de multiplier les modifications de campagne.
2. R04/R05 : identités de sorts et cibles, moteur d'événements, zone 3D, première recette jouable.
3. R06/R07 : narration et mise en scène ; R02 : bibliothèque de structures ; R09 : prise en main.
4. R08 : multijoueur et auto-hébergement, avec choix de vue individuel, autorité MJ et synchronisation du passage collectif au tour par tour. R10/R11 continuent en parallèle, sans changer silencieusement l'horizon.

Le parcours de référence ajoute au moteur d'événements le choix de spawn, la transition exploration/tours et la régie de patterns de boss. Le scripting reste facultatif et ne remplace jamais le parcours no-code.

5. R12 : extension mobile et parties physiques sur LAN, dans un second temps après la validation de la session sur ordinateur. Aucun rendu 3D mobile complet n'est promis avant mesure.

La première tranche d'événements doit permettre : « un personnage entre dans une zone » OU « un personnage lance un sort » → résoudre les targets → évaluer des conditions → exécuter des actions en séquence → journaliser, sauvegarder et annuler correctement. Les signaux d'une future fonctionnalité (inventaire, quête, dés, etc.) ne sont activés que lorsque leur système de jeu existe.

## Registre des tâches

<a name="r01"></a>

### R01 | Monde et exploration

Priorité : P1

- [x] **R01-01** Cartes indépendantes, portails et changement de monde. [Preuve](dist/world.mjs)
- [x] **R01-02** Terrain procédural V5, biomes et relief versionnés. [Preuve](dist/terrain-generator.mjs)
- [x] **R01-03** Eau naturelle, météo, jour/nuit et lumière. [Preuve](dist/environment.mjs)
- [x] **R01-04** Caméra libre et exploration à la première personne. [Preuve](dist/navigation.mjs)
- [x] **R01-05** Chargement dans le plateau et streaming des secteurs. [Preuve](dist/world-loading.mjs)
- [ ] **R01-06** Carte globale avec lieux, routes et découverte progressive.
- [ ] **R01-07** Repères de voyage, points d'intérêt et navigation entre lieux.
- [ ] **R01-08** Génération configurable de villages, chemins et donjons.
- [ ] **R01-09** Reprise et message d'erreur lors d'un chargement bloqué (A-010).
- [ ] **R01-10** Points de spawn configurables par campagne, carte ou personnage, arrivée sûre et contrôle MJ.

<a name="r02"></a>

### R02 | Construction et création

Priorité : P1

- [x] **R02-01** Blocs, formes orientables, inventaire et outils de terrain. [Preuve](dist/construction.mjs)
- [x] **R02-02** Sélection de zone, pinceaux et schémas de construction. [Preuve](dist/creative-tools.mjs)
- [x] **R02-03** Annulation/rétablissement et historique d'édition. [Preuve](dist/history.mjs)
- [x] **R02-04** Arbres procéduraux organiques et voxel. [Preuve](dist/voxel-tree.mjs)
- [x] **R02-05** Destruction manuelle des arbres naturels, test de persistance. [Preuve](tests/creative-natural-tree.mjs)
- [ ] **R02-06** Bibliothèque de structures complètes : auberges, villages, ruines, donjons.
- [ ] **R02-07** Import/export de schémas et partage de créations entre campagnes.
- [ ] **R02-08** Édition groupée de structures : duplication, déplacement, rotation, variantes.
- [ ] **R02-09** Assistant de placement et prévisualisation des grandes structures.
- [ ] **R02-10** Tests limites de construction, demi-blocs, secteurs et chevauchements (A-006).

<a name="r03"></a>

### R03 | Campagnes et protection des données

Priorité : P0

- [x] **R03-01** Sauvegarde IndexedDB partitionnée, codec compact et deltas. [Preuve](dist/world-storage.mjs)
- [x] **R03-02** Historique de récupération de sauvegarde invalide. [Preuve](dist/world.mjs)
- [x] **R03-03** Stockage distinct des images personnelles. [Preuve](dist/editor.mjs)
- [ ] **R03-04** [EN COURS] Export portable : JSON versionné du monde actuel et images référencées, extension aux futures ressources/événements et validation réelle des grosses campagnes (A-001). [Implémentation](dist/campaign-transfer.mjs)
- [ ] **R03-05** [EN COURS] Import serveur validé et transactionnel, sauvegarde préalable en cas de remplacement ; aperçu, import autonome et restauration interactive à terminer (A-001). [Implémentation](server/storage.mjs)
- [ ] **R03-06** [EN COURS] Export de secours directement depuis la mémoire, avec tests de panne/quota et images indisponibles (A-001). [Implémentation](dist/campaign-transfer.mjs)
- [ ] **R03-07** Gestion de quota, persistance, types d'erreurs et récupération (A-002).
- [ ] **R03-08** Verrou multi-onglets ou conflit de révision, timeout worker (A-002).
- [ ] **R03-09** Sauvegardes versionnées, duplications de campagne et restauration sur profil neuf.
- [ ] **R03-10** Tests de migration, fichiers invalides et pertes de stockage.
- [ ] **R03-11** [EN COURS] Mode serveur SQLite et fichiers, worker de sauvegarde, révisions et persistance après redémarrage ; valider CI et déploiement local réel. [Tests](tests/sqlite-server.mjs)
- [ ] **R03-12** [EN COURS] Transfert de campagne complète navigateur → serveur et serveur → serveur, sans effacer l'origine ; valider parcours navigateur et volume persistant. [Guide](docs/server-storage.md)
- [ ] **R03-13** [EN COURS] Stockage séparé de plusieurs projets et import autonome vers un nouveau projet, avec reprise et non-régression de la campagne historique. [Tests](tests/project-isolation.mjs)

<a name="r04"></a>

### R04 | Personnages, combat et règles

Priorité : P1

- [x] **R04-01** Personnages, PNJ, ennemis et apparences directionnelles. [Preuve](dist/npc-presets.mjs)
- [x] **R04-02** Déplacement tactique, collision et occupation multi-cases. [Preuve](dist/world.mjs)
- [x] **R04-03** PV, initiative, combat et états corporels. [Preuve](dist/body-condition.mjs)
- [x] **R04-04** Bourses et compteurs économiques personnalisables. [Preuve](dist/character-ledger.mjs)
- [x] **R04-05** Vision individuelle et de groupe, brouillard de guerre. [Preuve](dist/party-vision.mjs)
- [ ] **R04-06** Fiches personnalisables : caractéristiques, compétences, ressources et relations.
- [ ] **R04-07** Inventaire de personnage : objets, quantités, équipement, poids optionnel.
- [ ] **R04-08** Jets de dés et expressions paramétrables, historique et jets privés MJ.
- [ ] **R04-09** États configurables, durée, bonus/malus et conditions de fin.
- [ ] **R04-10** Actions de combat, réactions et règles optionnelles sans système de JDR imposé.
- [ ] **R04-11** Sorts de jeu : identifiant, tags, coût, portée, cibles et résultat distinct du VFX.
- [ ] **R04-12** Transition collective exploration libre → tour par tour, à la demande du MJ ou d'un événement, sans perte de position ni contournement des tours.
- [ ] **R04-13** Fin de rencontre et retour à l'exploration libre, conservation des conséquences et restauration des contrôles.
- [ ] **R04-14** Éditeur de règles de campagne : formules, ressources, initiative, actions autorisées et résolution des résultats entièrement personnalisables.

<a name="r05"></a>

### R05 | Moteur d'événements et targets

Priorité : P1

- [x] **R05-01** Activation manuelle ou au passage sur un bloc, recettes d'effets. [Preuve](dist/block-activation.mjs)
- [x] **R05-02** Projectiles, impacts, collisions et effets destructifs composables. [Preuve](dist/throw-effects.mjs)
- [ ] **R05-03** Registre versionné des événements et variables de campagne, carte, personnage.
- [ ] **R05-04** Bus de signaux métier avec contexte source, cible, position, carte, tags et identifiants.
- [ ] **R05-05** Éditeur MJ no-code : déclencheur, cibles, conditions, actions et répétition.
- [ ] **R05-06** Zones 3D fixes : boîte, cylindre, sphère, polygone, cône, anneau et couloir.
- [ ] **R05-07** Zones mobiles attachées à une entité ou un projectile, altitude et franchissement.
- [ ] **R05-08** Déclencheurs entrée/sortie/traversée/séjour/proximité/position et interaction.
- [ ] **R05-09** Déclencheurs de sorts : préparation, lancement, interruption, réussite, échec et impact.
- [ ] **R05-10** Déclencheurs combat : tour, attaque, dégâts, soin, seuil PV, mort, état.
- [ ] **R05-11** Déclencheurs inventaire, économie, équipement, dés, dialogue et quête.
- [ ] **R05-12** Déclencheurs bloc/structure, portail, découverte, vision, heure, météo, autre événement.
- [ ] **R05-13** Targets dynamiques : source, touché, sélection MJ, entité précise, faction et groupe.
- [ ] **R05-14** Targets spatiales : zone, rayon, cône, ligne, plus proche/éloigné, sélection aléatoire.
- [ ] **R05-15** Targets monde : bloc, colonne, structure, arbre, objet, effet, carte, caméra, variable.
- [ ] **R05-16** Filtres de cibles : tags, type, distance, altitude, visibilité, état, quantité, tri stable.
- [ ] **R05-17** Conditions ET/OU/NON imbriquées : attributs, tags, zone, météo, temps, inventaire, quêtes, dés.
- [ ] **R05-18** Actions sur entités : apparition, disparition, déplacement, téléportation, dégâts, soin, états.
- [ ] **R05-19** Actions monde : placer/détruire/remplacer, porte/coffre, schéma, brouillard et portail.
- [ ] **R05-20** Actions narration : dialogue, quête, caméra, son, météo, lumière, notification, message MJ.
- [ ] **R05-21** Actions règles : dés, ressources, inventaire, variables, combat, appel d'événement.
- [ ] **R05-22** Séquences/parallèle, délai, cooldown, répétitions, une fois, par acteur, réarmement.
- [ ] **R05-23** Prévisualisation des zones et cibles, simulation MJ, approbation manuelle.
- [ ] **R05-24** Journal des exécutions, limites anti-boucle, annulation et comportement sur changement de carte.
- [ ] **R05-25** Tests de traversée rapide, ordre déterministe, cible disparue, récursion, sauvegarde/reprise.
- [ ] **R05-26** Bibliothèque de recettes : piège, embuscade, énigme, boss, réaction magique et cinématique.
- [ ] **R05-27** Patterns de boss et attaques simples : phases, conditions, séquences, zones annoncées, timing de tour, targets et conséquences configurables.
- [ ] **R05-28** Intervention MJ à tout moment : suspendre, déclencher, interrompre ou modifier les patterns et automatismes sans casser l'état de la rencontre.
- [ ] **R05-29** Scripting facultatif sur une API métier commune, validation des opérations, isolation, budgets d'exécution, permissions et confiance explicite pour les scripts importés.

<a name="r06"></a>

### R06 | Narration et régie MJ

Priorité : P1

- [x] **R06-01** Journal et notes de carte, gestion de plusieurs scènes. [Preuve](dist/world.mjs)
- [x] **R06-02** Repères de caméra et palette de commandes. [Preuve](docs/interface.md)
- [ ] **R06-03** Dialogues de PNJ à embranchements, réponses et conditions.
- [ ] **R06-04** Quêtes, objectifs, étapes, récompenses et journal joueur.
- [ ] **R06-05** Documents et indices à révéler, secrets MJ et annotations privées.
- [ ] **R06-06** Relations, factions et réputation avec variables personnalisables.
- [ ] **R06-07** Chronologie de campagne, notes de session et rappels.
- [ ] **R06-08** Rencontres et groupes de PNJ prêts à déclencher.
- [ ] **R06-09** Marchands, échanges et butin configurables.

<a name="r07"></a>

### R07 | Effets, magie et cinématiques

Priorité : P2

- [x] **R07-01** Compositeur d'effets et presets combinables avec chronologie. [Preuve](dist/throw-composer.mjs)
- [x] **R07-02** Trajectoires, impacts destructifs et sons d'impact. [Preuve](dist/throw-effects.mjs)
- [x] **R07-03** Éclairage dynamique, météo et ambiances. [Preuve](dist/environment.mjs)
- [x] **R07-04** Effets visuels et feedback caméra. [Preuve](dist/impact-feedback.mjs)
- [ ] **R07-05** Régie sonore : musique, playlists, ambiance de zone et transitions.
- [ ] **R07-06** Caméra cinématique : points clés, trajectoires, durée et transitions.
- [ ] **R07-07** Chronologie globale : caméra, dialogue, météo, VFX, sons et actions.
- [ ] **R07-08** Bibliothèque partageable de sorts, effets et cinématiques.
- [ ] **R07-09** Séparation explicite du résultat de règle et du rendu visuel (R04/R05).

<a name="r08"></a>

### R08 | Multijoueur et partage

Priorité : P2

- [ ] **R08-01** [EN COURS] Spécification des sessions, rôles, autorité MJ et modèle réseau.
- [ ] **R08-02** [EN COURS] Transport et synchronisation des modifications versionnées, pas des maillages.
- [ ] **R08-03** [EN COURS] Invitation par lien, connexion et attribution de personnage.
- [ ] **R08-04** [EN COURS] Caméra indépendante pour chaque participant et présence.
- [ ] **R08-05** [EN COURS] Permissions côté autorité et filtrage des données secrètes.
- [ ] **R08-06** [EN COURS] Synchronisation mouvement, combat, événements, chat et dés.
- [ ] **R08-07** [EN COURS] Reconnexion, resynchronisation, gestion des conflits et récupération.
- [ ] **R08-08** [EN COURS] Tests multi-clients, latence, abus et compatibilité de version.
- [ ] **R08-09** [EN COURS] Livraison d'une session privée jouable sur deux navigateurs distincts.
- [ ] **R08-10** Choix de vue individuel, autorisation et imposition temporaire par le MJ, restauration de la préférence après libération/reconnexion.
- [ ] **R08-11** [EN COURS] Auto-hébergement de la session complète documenté, sans service ni abonnement obligatoire pour les fonctions centrales.
- [ ] **R08-12** [EN COURS] Accès de démonstration, catalogue de projets par profil, stockage indépendant et partage nominatif révocable sans lien public ; validation des parcours et ACL. [Conception](docs/projects.md)
- [ ] **R08-13** Authentification réelle et gestion des identités, mots de passe/sessions, récupération de compte et rôles de campagne. Ne pas exposer les profils fictifs comme comptes réels.
- [ ] **R08-14** [EN COURS] HUD joueur canvas, paramètres PV/barres, ping partagé et mesure 3D, transitions caméra exploration/combat. [Session privée](docs/play-session.md)

<a name="r09"></a>

### R09 | Interface et prise en main

Priorité : P2

- [x] **R09-01** Interface du plateau, panneaux, modes jouer/construire. [Preuve](dist/index.html)
- [x] **R09-02** Inventaire canvas et raccourcis configurables. [Preuve](dist/canvas-hud.mjs)
- [x] **R09-03** Réglages graphiques et commandes rapides. [Preuve](docs/interface.md)
- [ ] **R09-04** Tutoriel interactif et campagne exemple prête à jouer.
- [ ] **R09-05** Recherche globale : personnages, objets, quêtes, événements et structures.
- [ ] **R09-06** Régie MJ : événements armés, raccourcis, exécution et historique.
- [ ] **R09-07** Accessibilité clavier, focus, contraste, lecteurs d'écran et petit écran (A-010).
- [ ] **R09-08** Documentation utilisateur et préparation d'une partie complète (A-014).
- [ ] **R09-09** Affichage contextuel des modes exploration/tours, tours actifs, contraintes de caméra, zones et targets ; overlays MJ distincts des informations joueur.
- [ ] **R09-10** Parcours débutant sans code et outils avancés/scripting facultatifs, accessibles progressivement sans alourdir les commandes de base.

<a name="r10"></a>

### R10 | Performances et rendu

Priorité : P1

- [x] **R10-01** Géométrie fusionnée et faces packées, secteurs 32/128. [Preuve](dist/voxel-sector-meshing.mjs)
- [x] **R10-02** Workers, caches, publication par secteur. [Preuve](dist/voxel-sector-renderer.mjs)
- [x] **R10-03** Horizon jusqu'à 128 chunks et réglages d'ombres. [Preuve](dist/render-detail.mjs)
- [x] **R10-04** Feuillage voxel en cutout, mipmaps et ombres compatibles. [Preuve](dist/voxel-foliage-texture.mjs)
- [x] **R10-05** Profiler, mémoire et export de diagnostics. [Preuve](dist/performance-trace.mjs)
- [ ] **R10-06** Baseline réelle et reproductible sur PC modeste (A-015).
- [ ] **R10-07** LOD géométrique de forêt à longue distance, horizon préservé (A-004).
- [ ] **R10-08** Pics de publication, effets, ombres et eau (A-005).
- [ ] **R10-09** Mesure mémoire longue durée et budgets en octets (A-007).
- [ ] **R10-10** Silhouettes de feuillage, esthétique et overdraw (A-008).
- [ ] **R10-11** Inventaire textures, réseau et chargement à froid (A-011).
- [ ] **R10-12** Profils graphiques accessibles et contrôle manuel avancé : priorité PC modestes, adaptation explicite si disponible, sans baisse silencieuse de l'horizon.
- [ ] **R10-13** Validation de l'indépendance entre affichage, perception, permissions et règles ; indicateurs de danger lisibles même en qualité minimale.
- [ ] **R10-14** Critères visuels du mélange voxel/naturel et accessibilité des flashes, secousses et mouvements de caméra.

<a name="r11"></a>

### R11 | Qualité, sécurité et livraison

Priorité : P1

- [x] **R11-01** Tests Node, test WebGL packé et contrôle du SHA publié. [Preuve](https://github.com/Dellalui/brume/actions/runs/46430291531)
- [x] **R11-02** Migrations versionnées et validation de sauvegarde. [Preuve](dist/world.mjs)
- [x] **R11-03** Audit technique initial et registre des risques. [Preuve](AUDIT.md)
- [ ] **R11-04** Contrôles candidat, smoke interface complet et chemin de livraison unique (A-003).
- [ ] **R11-05** Tests de cohérence des collisions et révisions entre sous-systèmes (A-006).
- [ ] **R11-06** Modularisation progressive editor/scene, contrats et contrôles statiques (A-009).
- [ ] **R11-07** Validation import, limites de ressources, revue sécurité et dépendances (A-012).
- [ ] **R11-08** Versionnement des releases et décision du propriétaire sur la licence (A-013).
- [ ] **R11-09** Automatisation des captures et seuils de non-régression (A-015).
- [ ] **R11-10** Recette de bout en bout de l'aventure interactive complète sur session auto-hébergée, selon docs/acceptance.md.
- [ ] **R11-11** Publication gratuite et open source : licence choisie par le propriétaire, obligations des ressources tierces vérifiées et documentation de contribution/auto-hébergement.

<a name="r12"></a>

### R12 | Mobile et parties sur table (seconde étape)

Priorité : P2

Extension conditionnelle : après le socle ordinateur et la session locale, sous réserve de mesures de performance. Les modalités précises restent à valider. [Dossier de conception](docs/mobile-local.md).

- [ ] **R12-01** Définir l'expérience mobile et les critères de choix : compagnon léger, vue 3D tactile, navigateur/PWA ou application native ; après le socle ordinateur.
- [ ] **R12-02** Connexion à une session auto-hébergée sur Wi-Fi/LAN : adresse locale, invitation simple, QR code proposé, fonctionnement sans Internet pour les fonctions centrales.
- [ ] **R12-03** Interface responsive et commandes tactiles adaptées aux téléphones et tablettes ; informations MJ/joueur et gestion des vues autorisées.
- [ ] **R12-04** Vue compagnon légère : fiche, ressources, dés, actions, initiative, cibles et informations visibles ; synchronisation avec le plateau partagé.
- [ ] **R12-05** Étudier une vue 3D mobile : budgets graphiques, résolution, LOD, mémoire et lisibilité ; conserver les règles et collisions indépendamment du rendu.
- [ ] **R12-06** Gestion des interruptions mobiles (veille, rotation, changement réseau, reprise) et reconnexion à la session sans perte d'état.
- [ ] **R12-07** Mesurer sur appareils Android/iOS de référence : fluidité, mémoire, chauffe, autonomie et temps de chargement en session prolongée ; décider si la 3D est viable.
- [ ] **R12-08** Recette physique : MJ sur ordinateur, plusieurs mobiles autour de la table, déclencheurs, tours, actions, sauvegarde et reprise sur LAN sans Internet.

## Contrats de conception des événements (R05)

La syntaxe de configuration reste à concevoir. Les points suivants sont des exigences proposées, pas des API déjà disponibles.

| Élément | Rôle |
| --- | --- |
| Déclencheur | Fait métier discret et contextualisé, pas un test de chaque objet à chaque frame |
| Source | Entité ou système à l'origine du fait |
| Target | Sélecteur indépendant du déclencheur ; un objet, un groupe, une zone, une carte, une variable |
| Conditions | Prédicats typés, groupes ET/OU/NON, pas d'évaluation de JavaScript arbitraire |
| Actions | Opérations validées qui utilisent les API du monde, avec résultat explicite |
| Exécution | ID stable, ordre, limite de récursion et budget, horloge adaptée, transaction/undo lorsque pertinent |
| Persistance | Configuration, variables, compteurs, état d'activation, stratégie des actions différées après reprise |

Exemples de recettes : un joueur traverse une zone de pression et ferme un passage ; un sort de feu touche de l'eau et déclenche une réaction visuelle ; un boss meurt et ouvre un coffre ; un jet de dés réussi dévoile un indice. Le MJ contrôle les conséquences de règles indépendamment des VFX. Les événements ne doivent pas déclencher des boucles récursives sans limite, ni contourner les permissions de la future couche multijoueur.

## Historique du suivi

| Date | Modification | Référence |
| --- | --- | --- |
| 2026-11-30 | Création du registre, 37/121 capacités/livrables de la liste cochés au départ | [Audit de référence](docs/audits/2026-11-30.md) |

| 2026-11-30 | Alignement sur la vision du créateur : spawn, exploration/tours, patterns, scripting, caméras, auto-hébergement, affichage et recette. 37/137 tâches cochées ; les nouvelles tâches restent ouvertes | [Vision](VISION.md) · [Critères](docs/acceptance.md) |

| 2026-11-30 | Ajout du chantier R12, mobile et parties physiques sur réseau local, conditionné à la stabilité et aux performances. 37/145 tâches cochées | [Mobile et LAN](docs/mobile-local.md) |

| 2026-11-30 | Ajout du mode serveur SQLite et du transfert portable ; chantiers de migration en cours de validation, aucune case cochée par anticipation | [Guide](docs/server-storage.md) |

| 2026-11-30 | Ajout des profils fictifs, catalogue multi-projets et partage nominatif sans URL ; validation en cours | [Projets](docs/projects.md) |

## Vue Kanban GitHub (optionnelle)

[Onglet Projects du dépôt](https://github.com/Dellalui/brume/projects) : GitHub permet un tableau Board, une vue Table et une vue Roadmap, avec statuts, priorités et champs personnalisés. Le projet peut être nommé « Brume — Avancement » et lié au dépôt. Le fichier ROADMAP.md fonctionne sans compte supplémentaire ni projet externe. Si un tableau Projects est créé plus tard, relier les issues aux IDs ci-dessus et désigner une source de vérité pour éviter un double suivi incohérent.

### Suivi V34 — R02 / R10 (en validation)

Priorité aux nouvelles forêts organiques, profils graphiques stables, publication de l’horizon moyen en étapes et préchargement visuel des portails selon pertinence. Le mode cubique historique est maintenu sans migration. Les critères R10-07 et R10-12 ne sont pas déclarés terminés : validation des trois profils, activation sélective des effets et simulations, publication GPU et mesures de longue durée restent nécessaires.

### Suivi V35 — R01 / R10 (en validation)

Préparation de portail prioritaire, arrivées froides hydrauliques et diagnostics de passage ; couverture de la totalité du catalogue et des failles dans le stress permanent. Validation Chromium, mesures matérielles et anomalie de tempête multijoueur encore ouvertes. Aucune case supplémentaire cochée sans validation.

### Suivi V36 — R01 / R02 / R10 (en validation)

Préparation organique proche et extension d'horizon, garde-fou de sortie, réduction de rasterisation du préchauffage, réinitialisation d'historique limitée aux cartes effectivement éditées sur chemins connus et stockage numérique du profileur. Reste à mesurer les passages, le tas et la RAM, profiler A/B, corriger la tempête multijoueur et les timeouts Chromium ; l'ordonnanceur global, la refonte hydraulique/ombres et l'annulation entièrement incrémentale ne sont pas déclarés terminés.

### Expérience Nexus 01 (branche isolée, non validée)

Mesurer les répétitions de préparation V5 et la rentabilité d'un cache CPU exact commun aux scènes. Contrôle OFF/ON, parité, coût de clonage et mémoire. Ne pas cocher de nouveaux objectifs R10 sans résultats navigateur et matériel. [Protocole](docs/nexus.md).

**Nexus 02 (expérience en validation)** : échantillons exacts compactés, lease privé pour l'installation, fusion des demandes en cours et éviction pondérée par coût/fréquence/taille/âge. Lors de cette phase, le cache était limité au stress lab. Tests de parité et reprise sur échec ajoutés. Mesures A/B, stabilité longue et architecture globale encore à vérifier. Voir [Nexus]( docs/nexus.md).

**Nexus 03 (expérimental)** : pages d'échantillons naturels partagées entre variantes d'édition d'un chunk, préalimentation exacte du worker et lecture de lease résolue une fois par installation. Mesurer les transferts ajoutés et la rentabilité. Le partage des halos entre chunks, le scheduler global et les ressources GPU restent ouverts.

**Nexus 04 (expérimental)** : budget CPU coopératif avant préparation optionnelle d'un portail, estimations mesurées et vieillissement borné ; les traversées urgentes restent prioritaires. Ne pas assimiler cette heuristique au scheduler global ni à la suppression des appels GPU bloquants. Validation A/B requise.

## Nexus 04 — activation par défaut (2026-12-05)

Sur décision explicite de l'utilisateur, Nexus est activé dans le renderer MJ, invité et laboratoire, sans modification des formats ni des permissions. Le cache est local au renderer et libéré à sa destruction. `nexus=off` dans l'URL du jeu reste le mode témoin ; aucun paramètre de campagne n'est modifié. Les traces identifient le mode réellement utilisé. L'essai standard élevé A/B local a réussi 54/54 étapes dans chaque mode : 5 567 → 4 478 soumissions worker (-19,6 %), 205,69 → 204,38 FPS sur les 7 200 dernières images, pic de tas JS 906 → 1 159 Mo. Ce choix privilégie les économies de travail mesurées ; gain CPU net, mémoire après GC, tests longs et compatibilité en partie réelle restent à établir. La régression du test historique des pages d'annulation est corrigée en construisant réellement les trois tables attendues, y compris les hauteurs de demi-blocs, sans modifier l'assertion de trois reconstructions. Aucun changement de scénario : même macro A/B. Les tests navigateur vérifient le mode du renderer MJ/invité et du laboratoire.

## Explosion conventionnelle procédurale (2026-12-05)

La famille visuelle `blast` utilise une boule de feu basse et large, des lobes turbulents, des poussières rouge terre, un front radial irrégulier et les fragments 3D existants. L'identifiant unique de couche d'impact déjà transmis au joueur détermine la variation du noyau, de la turbulence, des proportions et de la poussière. Aucun hasard par image ; les relectures et le pool reproduisent la même graine. Les réglages de forme, dimensions, couleur du feu et durée restent respectés. Aucun changement de destruction, collision, dégâts, permissions, sauvegarde ou recette. Le nucléaire et le feu magique restent inchangés. La plume Quarks générique `blast_blast` est remplacée par les volumes existants ; le front optique est facultatif dès balanced et partage la limite existante de deux effets optiques ordinaires, avec front de poussière même en minimal. Pas de nouvelle texture ni géométrie par image. Les répétitions, salves et le catalogue du stress lab existant exercent déjà les impacts `blast` ; test dédié des graines, du pool et de la parité réseau, test de signature réelle WebGL ajouté. Validation matérielle et visuelle encore requise, notamment terrain irrégulier, charges simultanées et caméra dans l'effet. Les performances n'ont pas encore été mesurées.

## Détonation continue V2 (2026-12-05)

Les impacts sphériques/dômes des familles blast et fire utilisent désormais un volume continu à champ de densité, projection écran conservatrice et test de profondeur au premier échantillon visible, reprenant le principe du nucléaire sans tige ni couronne. Le feu refroidit rapidement, le champ de poussière rouge se propage horizontalement et persiste. Suppression des cartes de feu/fumée et bursts Quarks redondants pour ces impacts seulement ; les fragments, flash et front optique borné restent. Les formes personnalisées en colonne, cône, anneau, disque, cube et les flammes continues conservent leurs effets dédiés. 10–32 pas de densité selon qualité/proximité, aucun changement de gameplay. Les tests existants de particules sont maintenus sur les colonnes, et les nouvelles assertions vérifient le volume continu, son refroidissement et la parité des graines. Macro permanente déjà équipée de salves et des deux recettes. Rendu réel, occlusion partielle et performances matérielles à vérifier ; le raymarching peut être plus coûteux que les cartes remplacées.

## Détonation V3 — volutes divergentes (2026-12-05)

Le disque de densité V2 est remplacé par douze volumes à trajectoire propre (huit externes, quatre internes) et un noyau de feu bref. Les ellipsoïdes ont des hauteurs, rayons, retards, durées et couleurs distincts par graine d'impact. Érosion multi-échelle, gradient analytique, normales des lobes et extinction locale approximée produisent des creux sombres et des épaules éclairées. Le front de pression est plus fin et devance les poussières. Les uniformes sont réutilisés ; aucun nouveau mesh, aucune simulation physique, aucun changement des sauvegardes, règles ou permissions. Les budgets de pas et de réfraction restent inchangés, mais douze tests de densité par pas peuvent accroître le coût GPU. Les tests de trajectoires, luminosité initiale, contraste, couverture de silhouette et expiration renforcent le test WebGL existant. Les captures ne certifient pas le réalisme artistique ni l'adaptation à chaque pente : la poussière reste ancrée au point d'impact et l'occlusion par le terrain demeure approximative. Mesures avant/après et test matériel prolongé restent nécessaires. La macro permanente conserve les tirs classiques et de feu et les salves simultanées.

## Détonation V4 — densité et auto-ombrage (2026-12-05)

Le retour visuel V3 montre une sphère blanche et des nuages trop transparents. V4 superpose les densités des volutes voisines au lieu de prendre leur maximum, augmente leur extinction optique, resserre le départ des lobes et élargit leur recouvrement. Le bruit déformé multi-échelle creuse des replis plus fins ; l'ombrage interne approxime l'atténuation de la lumière par un ou deux échantillons des enveloppes selon la qualité, sans simulation physique. Le cœur reste orange et incandescent, le blanc est local et bref ; le halo sprite est réduit. Le nombre de pas de raymarch et la limite de réfraction restent inchangés, mais l'ombrage ajoute du travail GPU. Les tests existants sont renforcés par la connexité des lobes, l'opacité réelle des pixels, et des captures en contexte de terrain voxel sous un second angle. Aucun changement de règles, permissions, format ou recette ; les salves existantes du stress lab restent le scénario de charge. Le réalisme, l'occlusion partielle et le coût matériel doivent encore être vérifiés. Ce n'est pas une simulation de fumée ni un terrain-following exact.

## Détonation V5 — séparation temporelle et flottabilité visuelle (2026-12-05)

Inspiration infographique : Fedkiw, Stam, Jensen, Visual Simulation of Smoke (SIGGRAPH 2001), https://graphics.stanford.edu/papers/smoke/ ; Nguyen, Fedkiw, Jensen, Physically Based Modeling and Animation of Fire (SIGGRAPH 2002), https://graphics.stanford.edu/~henrik/papers/fire/ . L'animation normalisée utilise une expansion initiale rapide, un noyau incandescent qui s'élève et refroidit, huit lobes de poussière proches du sol qui se tassent et quatre lobes de suie grise ascendants. Les champs optiques de poussière et de fumée sont pondérés séparément ; advection analytique et rotation locale du bruit, sans résoudre les équations des fluides. Le front de pression visuel précède les poussières. Paramètres purement artistiques, aucune prédiction physique de détonation ni changement des dégâts, durée configurée, sauvegardes ou permissions. Les budgets de pas, de ressources et de réfraction restent inchangés. Tests de montée, séparation des hauteurs, refroidissement, expansion et captures WebGL à six instants et deux angles ; les salves du stress lab restent le scénario de charge. Le réalisme en campagne, l'occlusion par le relief et le coût GPU matériel restent à vérifier.

## Détonation V6 — entraînement visuel et volutes continues (2026-12-05)

Le retour V5 révèle un anneau trop symétrique et une masse de fumée détachée. V6 conserve les douze enveloppes, mais échelonne les hauteurs des quatre wakes, déforme latéralement les trajectoires et étend les enveloppes basses de fumée vers les poussières. Chaque lobe mélange deux densités avec une pondération continue, la suie inférieure étant teintée par la terre. Le noyau incandescent est légèrement décentré, le bruit déformé et l'échantillonnage écran moins périodique. Aucune nouvelle passe GPU, mêmes plafonds de raymarch, pas de simulation de fluides ni de changement des règles/permissions/sauvegardes. Les tests de montée conservent la séparation des centres et ajoutent le recouvrement vertical, la variation des hauteurs et le mélange des matières ; le test Chromium mesure la composante opaque principale à 0,8 s et conserve les captures aux six instants et deux angles. L'objectif est artistique, non une prédiction physique. La macro permanente couvre déjà les salves blast/fire ; le coût réel et l'occlusion partielle sur relief restent à mesurer. La connexité verticale est une approximation et ne garantit pas la connexité 3D complète.

## Trinity 01 — admission sélective et mesure du travail (2026-12-05)

Nexus reste activé par défaut. Trinity limite les nouvelles entrées à usage unique à une probation de 128 entrées : après saturation, une première demande sur huit renouvelle cette fenêtre, une demande répétée peut rejoindre le cache principal. L'historique indicatif est borné à 4 096 empreintes ; une collision d'empreinte ne peut influencer que l'admission, jamais l'identité exacte d'un résultat. Les refus précèdent les copies/compactages. Le choix de victime parcourt au plus 16 entrées anciennes plutôt que 512 ; le budget existant de 32 Mio/512 entrées demeure. Les compteurs nexusAdmission*, nexusProbationEntries et nexusVictimChecks permettent de vérifier les compromis (une baisse du taux de hit reste possible). La télémétrie chunkWork* agrège les soumissions et les résultats des deux cores, ON comme OFF. chunkWorkLocalMs additionne les durées mesurées autour du calcul dans les workers locaux, pas le temps CPU OS ; les latences réseau et transport sont distinguées. `trinity=off&nexus=on` conserve la politique Nexus 04, `nexus=off` reste le témoin sans cache. La macro permanente conserve les mêmes parcours, revisites, éditions et portails pour comparaison contrôlée. Tests de parité sur parcours à usage unique, réadmission, capacité, évictions et mesure des workers natifs. Aucun changement de règles, sauvegardes, permissions ou effets visuels. Aucun gain matériel garanti ; mesurer aussi le taux de hit, la mémoire et les délais de portails. La redistribution globale CPU/GPU et le graphe différentiel restent des travaux futurs.

## Trinity Flow 02 — calcul groupé, transport exact et budget (2026-12-05)

Trinity 01 est conservé. Flow 02 est activé par défaut avec Nexus et Trinity ; `flow=off` revient à Trinity 01, `trinity=off` à Nexus 04, `nexus=off` au témoin. Le champ nexusBuild de la trace identifie le mode effectif. Ada : le worker parcourt le halo brut 18×18 par les neuf chunks propriétaires, conserve les indices de sortie et les valeurs Float64 exactes ; 324 accès à la table de chunks deviennent neuf pour cette seule boucle non préalimentée, sans prétendre réduire d'autant le calcul de génération. Victor : les couleurs Float32 répétées des secteurs d'horizon sont transportées en palette et indices Uint8 si le format est plus petit, sinon RGB brut. Aucun arrondi supplémentaire ; expansion au moment de publier le secteur, pas de changement de couleur ni de shader. Sarah : la préparation facultative de portail tient compte de l'estimation complète plafonnée au budget disponible, plutôt qu'à un quart d'image ; les traversées urgentes et la dette de 64 ms gardent leur passage. C'est coopératif et ne préempte pas WebGL. Compteurs chunkWorkSampleCells, chunkWorkSampleChunkLookups, horizonWorkerPaletteSavedBytes, horizonWorkerPaletteBatches, nexusBudget*. Les mêmes parcours, revisites et portails de la macro permanente restent inchangés pour A/B. Tests de parité du terrain édité, générateurs, limites, workers natifs, palettes et transformations exactes, réutilisation différentielle de secteurs, budget urgent et vieillissement. Aucun changement de sauvegarde, permissions, règles, explosions ou réglages graphiques. Le coût net CPU/GPU, les délais de portail, la mémoire et la stabilité prolongée restent à mesurer ; ce lot ne met pas en œuvre un graphe de dépendances global, un SharedArrayBuffer ou une conservation supplémentaire de scènes.


## Prototype — sphère de protection à l’arrivée d’une faille (2026-12-05)

Dans le compositeur de la **Faille de translation**, activer « Sphère de protection à l’arrivée ». Le mode impose le point visé par projectile ; traverser la faille déclenche une sphère fixe, de rayon 10 cases et de durée 25 s par défaut. Les tirs depuis la sphère sont autorisés par défaut, réglables indépendamment. La sortie du propriétaire (caméra libre MJ), le changement de carte/niveau ou l’expiration détruisent le volume. Les héros constituent provisoirement la catégorie alliée ; les déplacements tactiques des ennemis/PNJ sont filtrés, avec possibilité d’évacuer un occupant déjà présent. Les tirs et sorts utilisant la file de projectiles sont interceptés à la frontière ; les impacts destructifs extérieurs ne sélectionnent plus les points protégés. Le contrat de protection couvre aussi le corps à corps, mais le moteur ne possède pas encore de résolution automatique des attaques/PV ; aucune invulnérabilité multijoueur ni protection contre une édition directe du MJ n’est garantie. La sphère active est transitoire et locale au navigateur, non sauvegardée ; les champs facultatifs de recette/portail restent compatibles avec les anciennes données. La faille classique ne change pas. Le rendu utilise un seul maillage translucide, libéré à la fermeture. Le laboratoire `?stress=1&run=0&shield=on` ajoute le scénario `17c5-sphere-tp` dans l’arène ; le mode historique reste inchangé pour comparaison. Le navigateur automatisé accepte `BRUME_STRESS_SHIELD=on`. Les tests unitaires et d’intégration sont découverts par `npm test`. Validation WebGL, multijoueur, attaques de mêlée et mesures de performances restent ouvertes.


## Prototype — portail sphérique immersif (2026-12-05)

Le compositeur Faille de translation propose trois modes exclusifs : classique, bouclier à l’arrivée, portail sphérique immersif. Le troisième lance le projectile vers un point de la carte courante, ouvre autour de la caméra MJ une sphère fixe (10 cases, 25 s après préparation par défaut), et attend un franchissement intérieur→extérieur. La translation conserve le décalage sur la paroi et l’orientation ; les collisions source et destination restent vérifiées, une sortie obstruée est refusée. Échap/clic droit annule sans déplacer la caméra. Le moteur secondaire existant fournit une capture projective réelle de la destination (une vue, plafonnée à environ 30 Hz, résolution selon qualité des portails), partagée entre la surface sphérique extérieure et la projection analytique intérieure sans occultation par le sol source. La reprojection entre captures n’est pas une reconstruction 3D exacte ; des décalages visuels restent possibles en mouvement rapide. Les tirs rayonnés autorisés franchissent la paroi vers la destination par la même translation ; protection entrante et tirs sortants sont indépendants. Les tirs A→B scriptés ne sont pas téléportés. Les protections réutilisent les règles du bouclier local (pas d’invulnérabilité de mêlée/PV ou d’autorité multijoueur). La sphère optique est privée au navigateur MJ, non persistante, ne prend pas en charge les destinations inter-cartes et n’est pas publiée aux autres clients ; les anciens formats et modes restent disponibles. Les collisions de déplacement dans le volume restent celles du monde source jusqu’à la translation, même si celui-ci est masqué optiquement. Les ressources de capture sont libérées à la fermeture. Compteurs riftVolumeCaptures/Active/Pixels. Le laboratoire `?stress=1&run=0&volume=on` ajoute `17c6-portail-spherique`, vérification intérieure/extérieure et traversée ; `shield=on` peut être combiné, macro historique inchangée sans ces options. La CI navigateur de qualité medium exécute les deux options ; les autres qualités conservent le parcours historique. Trois nouveaux programmes testent géométrie/état, projection/restauration GPU simulée et file réelle de projectiles. Le premier est passé localement sur les blobs Git vérifiés. Clonage complet impossible (DNS), intégration, rendu réel, mesures matérielles et stabilité prolongée non encore validés. Deux régressions CI préexistantes identifiées (fixture VM de changement de mode sans fermeture de bouclier ; clés de télémétrie Nexus absentes du contrat de test de matrice) sont corrigées dans les tests sans réduire les assertions de comportement.


## Portail sphérique V2 — continuité locale (2026-12-05)

Le mode immersif conserve désormais le tampon de profondeur du monde source : le shader intérieur calcule l’intersection rayon/sphère et écrit la profondeur exacte de la membrane. Les blocs et surfaces opaques en avant de celle-ci restent visibles, le décor source derrière est occulté par la destination. Le décor n’est ni copié, ni déplacé, ni édité. Les méridiens et parallèles énergétiques sont ancrés à la sphère, plus visibles près de la frontière, avec une indication de distance en cases dans le HUD. Pas de nouvelle capture ni de particules supplémentaires ; la capture existante reste plafonnée à environ 30 Hz. Le passage consomme le segment source jusqu’à la frontière puis traduit et limite le déplacement résiduel avec les fonctions de collision des portails classiques. Le franchissement sphérique est commis dans le même tick, sans verrou de 180 ms, sans warp ni remise à zéro du mouvement ; une destination non prête ou une entrée bloquée retient la caméra côté source. Les autres modes restent inchangés. La capture est libérée également lorsque l’ancien cœur de scène est retenu après promotion. Les protections et règles MJ locales sont inchangées ; pas de synchronisation multijoueur ni d’inter-cartes. La capture distante ne découpe pas encore les objets distants selon le volume de la sphère ; des incohérences d’occlusion distante et de transparence/eau restent à vérifier, ainsi que la reprojection en mouvement rapide. Tests de géométrie exécutés sur les blobs Git vérifiés : succès. Nouveau test de navigation sur voxels, test WebGL2 par lecture de pixels (bloc source proche conservé, bloc extérieur occulté, fermeture restaure la scène), assertions renforcées du scénario 17c6 et du rendu simulé ; ces tests restent à exécuter en CI. Aucun gain FPS ni mesure RAM affirmés.


## Portail sphérique V3 — optique adaptative (2026-12-05)

Le mode immersif conserve la profondeur locale et le franchissement immédiat de la V2. Une seule capture distante, avec champ élargi de 14 % (6 % en minimal), réduit les zones découvertes entre captures ; les rayons hors couverture deviennent progressivement une membrane animée au lieu d’étirer les pixels de bord. La reprojection reste projective sur la paroi, pas une reconstruction 3D à partir de la profondeur distante. La cadence dépend du déplacement et de la rotation : en qualité haute/ultra, intervalle minimal 16 ms en mouvement et 50 ms au repos, rallongé en cas de coût CPU mesuré élevé si l’adaptation est activée. Autres profils : medium 25/66 ms, low 33/83 ms, minimal 50/100 ms. La résolution suit le tampon écran et le plafond matériel, avec grand côté plafonné à 384/768/1024/1600/2048 pixels selon la qualité. Ce sont des limites de configuration, pas des FPS mesurés. Les lignes rectilignes sont remplacées par des courbes énergétiques animées, ancrées à la sphère, plus visibles près de la frontière, sans particules ni capture supplémentaires. L’éclairage des intersections bloc/paroi nécessiterait un traitement de profondeur source supplémentaire : non inclus, tout comme la reprojection exacte en profondeur, les changements de collisions et le multijoueur. La résolution et la cadence accrues peuvent augmenter le coût GPU ; la mesure CPU de soumission ne mesure pas le temps GPU. Compteurs par scène active et export de stress 17c6 : captures, réutilisations, pixels, durée CPU cumulée/max. Test déterministe de politique exécuté localement sur blobs Git vérifiés : succès. Tests de rendu simulé, recadrage WebGL réel et scénario de stress adaptés, CI à exécuter. Correctif séparé sur main 7d298e7 : bloque le clic de tir pendant la traversée (échec du test clavier de V2, 262/263 programmes réussis avant correction). Aucune performance matérielle ni stabilité prolongée validée.


## Portail sphérique V4 — panorama ancré (2026-12-05)

Le retour visuel demande que la destination ne se déplace plus avec la caméra locale. Le mode sphérique utilise maintenant un panorama cubique fixé à la position de destination, avec six axes monde stables. La texture est échantillonnée selon la normale de la membrane, indépendamment de la position de l’observateur. Une seule face est calculée par appel de rendu, avec préparation progressive, cadence de rafraîchissement indépendante du mouvement local et adaptation au coût CPU. Les six faces sont nécessaires avant d’autoriser le franchissement. Lorsque la préparation est temporairement indisponible, les faces déjà valides restent visibles ; une face manquante laisse voir le monde source avec quelques lignes énergétiques plutôt qu’un écran violet opaque. La profondeur locale, la protection et le franchissement continu V2 restent inchangés. Résolution carrée par face plafonnée à 256/384/512/768/1024 selon qualité et limite matérielle, six faces résidentes ; le coût mémoire peut augmenter, les captures initiales sont étalées, aucune mesure GPU/FPS n’est revendiquée. Le panorama ancré n’offre volontairement pas la parallaxe de translation du monde distant ; le passage réel conserve le décalage spatial et peut donc présenter une différence de perspective au franchissement, à vérifier. Pas de modification des blocs, des formats de sauvegarde ou des deux autres modes. Test de politique exécuté localement sur blobs Git identiques : succès. Tests de capture simulée, orientation des six faces, ancrage d’un repère par lecture de pixels WebGL et visibilité pendant préparation ajoutés/adaptés ; scénario 17c6 vérifie les six faces et exporte riftVolumeFaces. Validation complète, performances et longues sessions restent à exécuter. CI V3 : échec distinct de la régression WebGL de l’effet storm (visibilité nulle), non corrigé dans ce lot.


## Portail sphérique V5 — continuité 3D réelle (2026-12-05)

Le mode immersif n’utilise plus la cubemap V4. La caméra distante reçoit une translation constante destination moins centre source, avec projection et orientation identiques à la caméra locale. Les objets distants gardent leurs transformations : la parallaxe de translation est naturelle. Le rendu secondaire est recalculé dans chaque image où la pose change ; une capture immobile peut être réutilisée. Une vue périmée ne sera pas projetée sur une nouvelle pose ; en cas de préparation indisponible la membrane laisse voir le monde source. Le nouveau module rift-sphere-clip reconstruit les positions de fragments depuis la profondeur raster et coupe la géométrie à la sphère distante (extérieur du volume depuis l’intérieur, intérieur depuis l’extérieur), y compris les objets qui chevauchent la paroi. Il conserve les shaders existants via onBeforeCompile et désactive la coupure dans un finally pour les autres rendus ; le fond de scène n’est pas découpé. Profondeur locale et franchissement continu V2 conservés, pas de déplacement/destruction des blocs. Une capture 2D perspective est utilisée comme tampon de rendu de la vraie scène 3D, pas comme panorama fixe. Un seul tampon par portail, plafonds par qualité 384/768/1024/1600/2048 px grand côté, sans surbalayage. Coût CPU/GPU potentiellement plus élevé pendant les déplacements et première compilation des variantes de matériaux ; pas de mesures matérielles disponibles. Cas à valider : shaders particuliers, transparence, eau, ombres, stabilité prolongée, performances et précision aux grandes coordonnées ; pas de multijoueur ni inter-cartes. Le scénario 17c6 vérifie désormais riftVolumeSpatialReady au lieu de six faces et conserve les compteurs. Tests de capture simulée et WebGL par pixels (profondeur locale, coupe distante, objet traversant la sphère, parallaxe proche/lointaine, extérieur et restauration) adaptés. Le programme rift-capture-policy a passé localement sur les blobs Git identiques. Clonage DNS impossible et Chromium local ne fournit pas WebGL2 ; les tests intégrés et graphiques restent à exécuter en CI. Les autres modes restent inchangés.


## Portail sphérique V5.1 — sections solides noires (2026-12-05)

Le découpage sphérique V5 peut laisser apparaître le fond du monde à travers une section de terrain pleine : le shader retire les fragments intérieurs mais ne crée pas de surface de fermeture. Un masque de collision est maintenant échantillonné sur la sphère distante à partir des mêmes volumes de navigation et de la marge caméra de 0,19 case. Les sorties occupées ou hors limites sont opaques et noires, indépendamment de la couleur du décor ; les sorties libres conservent le rendu 3D. Une légère avance de profondeur de 0,002 case limite les conflits à la jonction de la paroi intérieure. La collision réelle reste vérifiée au franchissement, sans dépendre de la texture. Le masque angulaire R8 est indépendant des mouvements de caméra, reconstruit lors d'un changement d'identité/destination/rayon/révision/epoch et libéré à la fermeture. Sa résolution (128 à 512 colonnes selon rayon) est discrète : de petits écarts aux bords d'obstacles et les changements dynamiques non signalés par une révision restent possibles. Aucun traitement ne noircit arbitrairement le ciel ou les zones blanches réellement libres. Compteurs riftVolumeBoundaryBuilds et riftVolumeBoundaryBlocked dans la télémétrie et scénario 17c6. Test d'échantillonnage exécuté localement sur blobs Git identiques : succès. Nouveau test de concordance avec navigation voxel et test WebGL du pixel noir, non exécutés localement (clonage DNS et contexte WebGL2 indisponibles lors des validations précédentes). L'impact sur les performances de construction du masque et les autres artefacts de jonction sont à mesurer ; aucune validation graphique complète revendiquée. Pas de modification des sauvegardes ni des autres modes de TP.


## Portail sphérique V5.2 — niveau du sol et profondeur stable (2026-12-06)

Les captures V5.1 montrent de grands aplats noirs et des bandes à la jonction du terrain. Pour une destination située à moins de 2,5 cases au-dessus d’une surface de support, le mode sphérique conserve désormais la hauteur de la caméra par rapport à son propre sol : la destination reste dans la colonne visée, avec une translation verticale commune au rendu, à la navigation et aux projectiles. La position alignée est vérifiée par les collisions ; si elle est obstruée, si le support est absent ou si la destination est aérienne, la position originale reste utilisée. Les portails classiques ne changent pas. Le shader intérieur calcule le rayon, la frontière et sa profondeur en coordonnées relatives à la caméra plutôt qu’en coordonnées mondiales flottantes. Une tolérance de profondeur côté extérieur de 0,006 à 0,020 case favorise les surfaces locales à la jonction, sans modifier la collision. La capture secondaire fournit également une DepthTexture : une surface distante effectivement rendue au contact de la membrane (tolérance de profondeur vue de 0,19 case) reste visible au lieu d’être recouverte par le masque noir ; un fond vide ou une surface plus éloignée derrière une sortie bloquée restent noirs. Le masque R8 passe à 256–640 colonnes selon le rayon, avec filtrage linéaire et seuil binaire ; les directions longitudinales sont précalculées, pas de dilatation des zones bloquées. Le masque n’est qu’une indication visuelle, le franchissement garde la vérification réelle. La résolution discrète, les changements de relief le long de la frontière et la tolérance optique peuvent encore produire des écarts locaux. Une texture de profondeur et davantage d’échantillons du masque ont un coût potentiel : compteurs riftVolumeBoundaryCpuMs/MaxMs exportés dans 17c6 pour le mesurer. Trois programmes unitaires exécutés localement sur six blobs Git identiques : 3 réussis, 0 échec, 0 ignoré (alignement, échantillonnage, navigation logique de la sphère). Tests d’intégration de support voxel, rendu simulé, lecture de pixels WebGL (surface distante au contact, fond derrière obstacle noir, blocs locaux stables en mouvement) et assertions du stress actualisés, non exécutés localement : DNS GitHub indisponible et Chromium ne crée pas de contexte WebGL2. Pas de mesure matérielle ni de validation visuelle complète ; sauvegardes et autres modes conservés.


## Portail sphérique V5.3 — altitude, continuité optique et persistance optionnelle (2026-12-06)

Le projectile sphérique à portée finie peut désormais ouvrir une destination dans l’air jouable à la fin de sa trajectoire, même au-dessus de la limite des voxels, sans impact artificiel pour les autres projectiles. L’alignement au sol V5.2 n’est appliqué que si les deux poses sont à moins de 2,5 cases de leur support : un lanceur en altitude ne déplace plus une destination terrestre vers le ciel. Les positions et traversées restent soumises aux limites de vol et aux collisions. Une capture indisponible ne rend plus la membrane transparente : un fond énergétique opaque conserve la profondeur locale et évite de révéler le décor source extérieur entre deux captures. Deux réglages facultatifs du compositeur, désactivés pour les anciennes recettes, permettent de transmettre les tirs entrants et de conserver la sphère après franchissement. Les tirs entrants autorisés sont traduits vers la destination au contact de la paroi source, indépendamment de l’autorisation des tirs sortants et de la protection des impacts. Les tirs rayonnés sont pris en charge, pas les trajectoires A→B scriptées ; une traversée par sphère et par projectile évite les boucles. Les effets visibles dans le volume distant sont inclus dans sa capture. La sphère persistante reste à son emplacement source, garde son compteur initial, accepte les franchissements de la paroi depuis ses deux côtés et peut être fermée avec Échap ; il n’existe pas de seconde sphère de retour créée à la destination. Elle reste locale au MJ, sur la même carte, non sauvegardée et fermée lors des changements de mode/carte ou de la suspension du document. La capture n’est pas soumise au GPU quand la sphère est au-delà du plan lointain de la caméra. Le passage physique reste vérifié ; après une première capture prête, les tirs d’une sphère persistante ne dépendent plus d’une interruption optique momentanée. Trois programmes unitaires exécutés localement sur les fichiers vérifiés par empreintes Git : 3 réussis, 0 échec, 0 ignoré (navigation sphérique avec persistance et durée initiale, alignement au sol et altitude, échantillonnage du masque). Tests de file réelle de projectiles, permissions de souris et lecture de pixels WebGL adaptés, non exécutés localement. Le scénario optionnel 17c6 vérifie désormais également un tir aérien à 60 cases et la conservation de la sphère à l’origine ; son temps total n’est donc plus directement comparable à celui de V5.2, la macro sans volume reste inchangée. Aucun gain FPS ni validation graphique complète revendiqués. Le clonage GitHub reste impossible dans l’environnement local (DNS), et les tests WebGL2 doivent passer en CI.


## Portail sphérique V6 — partage réseau et franchissement extérieur (2026-12-06)

Configuration demandée : accès à tous les joueurs autorisés, vue partagée, franchissement extérieur/intérieur, persistance jusqu’à expiration, obstacles en membrane sombre animée. Les recettes sphériques utilisent V6 par défaut ; désactiver le partage restaure la variante privée, et la désactivation de la persistance désactive également le partage. Après la première capture prête, le MJ publie une description sphérique exacte dans un objet portail temporaire, avec le compteur restant et les permissions de projectiles existantes. Les deux modes historiques de TP restent distincts. La sphère reste à l’origine après le départ du lanceur ; aucune seconde sphère de retour n’est créée. Le changement de vue/mode ou la mise en arrière-plan conserve le portail publié jusqu’à expiration, tandis qu’Échap côté MJ peut le fermer ; les changements de carte/campagne suivent le cycle temporaire existant. Les vues des invités sont des projections publiques distinctes fournies par le système des portails classiques (filtrage des groupes, objets secrets et brouillard de guerre, autorisation de visibilité, région limitée). Aucun flux vidéo ni scène privée MJ n’est envoyé. Un changement de carte de projection ou de visibilité invalide la capture, une révocation retire immédiatement la vue locale. Le rendu extérieur V6 conserve les fragments distants au-delà de la première intersection du rayon avec la sphère, l’intérieur conserve le découpage de sortie V5 ; les surfaces bloquées sont assombries avec des lignes énergétiques, en conservant une part de la couleur du décor distant plutôt qu’un aplat noir. Les surfaces locales proches restent prioritaires. Le masque demeure angulaire : il ne reconstruit pas une section texturée exacte de tous les voxels et des artefacts de relief/eau/transparence restent à vérifier. Le passage d’un personnage en déplacement libre est détecté sur le segment balayé de son centre corporel, extérieur→intérieur ou intérieur→extérieur, sans traverser tout le volume ; la translation conserve le déplacement, la hauteur relative et l’orientation, avec contrôle d’occupation aux points d’entrée et d’arrivée. L’hôte rejoue les contrôles selon le mécanisme réseau existant ; le client prédit, mais n’autorise pas sa propre position. Une destination bloquée retient le personnage côté source. La traversée tactique par clic en combat, le transfert inter-cartes, plusieurs sphères actives simultanément sur une même carte et la synchronisation d’un portail retour restent hors périmètre. Les tirs du MJ continuent d’utiliser les permissions de la sphère source même après détachement ; les tirs A→B scriptés ne sont toujours pas translatés. Pas de changement du protocole de commandes ou du format général de sauvegarde ; le serveur et les clients doivent être mis à jour ensemble pour reconnaître les champs ajoutés.

Validation : trois programmes unitaires exécutés localement sur les six blobs Git identiques (rift-shared-sphere, rift-volume, rift-ground-alignment et leurs dépendances) : 3 réussis, 0 échec, 0 ignoré. Géométrie six axes, franchissement tangent/au bord, réglages et durée, protection persistante et alignement vérifiés. Ajout du test rift-shared-network (deux projections, confidentialité, traversées, destination bloquée, expiration), extension de play-session (véritables requêtes HTTP de deux invités, retrait par brouillard et expiration), extension du test WebGL portal-shapes-browser (membrane sombre, profondeur extérieure, capture invitée et révocation) et de 17c6 (publication à l’origine, deux projections indépendantes en altitude). Ces tests intégrés n’ont pas été exécutés localement : DNS GitHub indisponible, dépôt complet non cloné. Pas de validation graphique réelle à deux navigateurs simultanés, pas de mesures avant/après FPS, RAM ou VRAM, ni de test prolongé. Le nombre de captures reste limité à une sphère rendue par caméra et les compteurs V5 sont conservés. Le scénario optionnel 17c6 est étendu ; le parcours sans volume reste inchangé. La fusion dans main est demandée explicitement, avant validation complète si la CI reste en attente.


**V6.1 — correction visuelle en validation** : masque noir et halo extérieur intégrés au shader sphérique, sans nouvelle capture. Validation WebGL, multijoueur et performances encore ouverte (voir AUDIT.md).


**V6.2** : rendu extérieur et horizon des sphères séparés des portes planes (en validation). **V7 proposé** : portails sphériques permanents reliés par identifiants, mêmes cartes ou cartes distinctes, sélection du portail visible, franchissement et autorité réseau adaptés ; voir `docs/linked-spheres.md`. Aucun état de réalisation V7 coché.


**V7.0 — première intégration, en validation** : item dédié, catégorie Déplacement, liaisons permanentes de même rayon, rendu et vol MJ inter-cartes, marche libre locale et vues filtrées. Reste : transit personnage inter-cartes, tirs, pathfinding, validation et mesures. Voir `docs/linked-spheres.md` et AUDIT.md.


**V7.1 — en validation** : transfert de personnages inter-cartes en jeu local, arrivée balayée contrôlée, réglage de distorsion sphérique ; transit des invités inter-cartes et projectiles permanents restent à traiter. Voir AUDIT.md.


**V7.2 — en validation** : modes directionnels, visite 3D MJ corrigée et membrane ajourée en attente ; validation navigateur, transfert invité inter-cartes et projectiles permanents restent ouverts.


**V7.3 (en validation)** : destinations sphériques par coordonnées X/Y/Z ou par lien, sans second objet obligatoire ; voir `docs/linked-spheres.md` et AUDIT.md.


**V7.4 (en validation)** : angles de source/destination appliqués à la vue et au franchissement, conservation conditionnelle du rendu stationnaire, correction de l’altitude automatique du transfert personnage. Voir `docs/linked-spheres.md` et AUDIT.md.


**V7.5 (en validation)** : permissions indépendantes de passage des projectiles et sorts offensifs pour les sphères permanentes ; désactivées par défaut, activables dans l’inspecteur. Voir `docs/linked-spheres.md` et AUDIT.md.


**V7.6 (en validation)** : sphères d’observation de personnages et rendu des explosions/effets distants côté MJ, sans téléportation en observation. Les effets distants des invités restent limités à leur publication autorisée. Voir `docs/linked-spheres.md` et AUDIT.md.
