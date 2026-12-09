# Les Brumes

**Un hybride entre VTT et jeu vidéo RPG, gratuit, open source et auto-hébergeable à terme.**

Les Brumes (Brume) rapproche la liberté d'exploration d'un RPG de la maîtrise narrative et tactique d'un VTT. Le maître du jeu (MJ) crée ou importe son univers, le fait vivre avec des règles et des événements personnalisables, et garde le contrôle de la partie. Le projet s'adresse à tous les rôlistes, avec un mélange voxel et rendu naturel et une priorité à la fluidité sur PC modestes. La gratuité, l'open source et l'auto-hébergement constituent la direction de distribution ; la licence propre au projet et le mode multijoueur restent à finaliser.

[**Ouvrir Les Brumes**](https://dellalui.github.io/brume/) · [Historique des audits techniques](AUDIT.md) · [Dernier audit · retour par portail](docs/audits/2026-12-02-02.md)

## Identité et raison d'être

Brume est né de la volonté de rendre les univers de JDR plus immersifs et les outils de création accessibles sans coût logiciel imposé ni hébergement obligatoire. L'IA accompagne le développement du projet ; jouer et créer ne doivent pas dépendre d'un service d'IA payant.

**La partie idéale :** les joueurs apparaissent au spawn et explorent librement, notamment en première personne. Un événement important ou le MJ fait passer le groupe au tour par tour. Le MJ peut lancer une attaque, un pattern de boss ou une séquence d'événements, imposer temporairement une vue, puis rendre la liberté de mouvement aux joueurs. L'univers et les règles restent personnalisables. Les automatismes assistent le MJ, sans lui retirer son autorité.

| Pilier | Direction voulue |
| --- | --- |
| Jouabilité | Exploration libre et transition collective vers le combat tactique |
| Création | Événements et targets sans code, scripting facultatif pour aller plus loin |
| Règles | Entièrement personnalisables, sans système de JDR obligatoire |
| Affichage | Voxel et rendu naturel ; fluidité sur PC modestes ; vue individuelle choisie ou imposée par le MJ |
| Accessibilité | Simple à utiliser, gratuit et open source, hébergeable chez soi |

[Vision produit complète](VISION.md) · [Gestion de l'affichage](docs/rendering.md) · [Critères de finition](docs/acceptance.md)

### Extension prévue : mobile et parties physiques

Dans un second temps, si les performances sur appareils mobiles sont satisfaisantes, Brume proposera une expérience adaptée aux téléphones et tablettes. Le MJ pourra héberger une partie chez lui et les joueurs présents autour de la table pourront rejoindre la session depuis le réseau local, sans service distant obligatoire. La vue compagnon légère et le rendu 3D tactile sont deux pistes à évaluer, sans conditionner la première version complète sur ordinateur. [Plan mobile et réseau local](docs/mobile-local.md).

## Quand Brume sera-t-il complet ?

Lorsque le MJ pourra **créer et faire jouer une aventure interactive complète**, depuis l'arrivée au spawn jusqu'à la résolution d'une rencontre et la reprise d'une campagne sauvegardée. La cible comprend des joueurs distincts et un hébergement personnel ; le socle local actuel n'est pas encore cette expérience multijoueur. La [recette de référence](docs/acceptance.md#4-scénario-de-référence--une-aventure-complète) décrit les étapes à valider. Les pourcentages ci-dessous suivent les tâches, pas la recette de bout en bout : 100 % de cases cochées ne garantit pas à lui seul un produit terminé.

## Avancement du projet

[**Roadmap détaillée et cases à cocher**](ROADMAP.md) · [Onglet Projects](https://github.com/Dellalui/brume/projects) · [Audit technique](AUDIT.md)

<!-- ROADMAP:START -->

**37 / 151 tâches cochées · 25 % du périmètre listé.** `■■□□□□□□□□`

Les pourcentages comptent les livrables cochés, à poids égal : ni estimation du temps restant, ni taux de finition global du produit. Le périmètre évolue. « Partiel » indique un socle existant, pas un travail actuellement en cours.

| Chantier | Priorité | Avancement | Tâches | État | Prochain livrable ouvert |
| --- | --- | --- | ---: | --- | --- |
| [Monde et exploration](ROADMAP.md#r01) | P1 | `■■■■■□□□□□` **50 %** | 5/10 | Partiel | Carte globale avec lieux, routes et découverte progressive. |
| [Construction et création](ROADMAP.md#r02) | P1 | `■■■■■□□□□□` **50 %** | 5/10 | Partiel | Bibliothèque de structures complètes : auberges, villages, ruines, donjons. |
| [Campagnes et protection des données](ROADMAP.md#r03) | P0 | `■■□□□□□□□□` **23 %** | 3/13 | En cours | [EN COURS] Export portable : JSON versionné du monde actuel et images référencées, extension aux futures ressources/événements et validation réelle des grosses campagnes (A-001). [Implémentation](dist/campaign-transfer.mjs) |
| [Personnages, combat et règles](ROADMAP.md#r04) | P1 | `■■■□□□□□□□` **36 %** | 5/14 | Partiel | Fiches personnalisables : caractéristiques, compétences, ressources et relations. |
| [Moteur d'événements et targets](ROADMAP.md#r05) | P1 | `□□□□□□□□□□` **7 %** | 2/29 | Partiel | Registre versionné des événements et variables de campagne, carte, personnage. |
| [Narration et régie MJ](ROADMAP.md#r06) | P1 | `■■□□□□□□□□` **22 %** | 2/9 | Partiel | Dialogues de PNJ à embranchements, réponses et conditions. |
| [Effets, magie et cinématiques](ROADMAP.md#r07) | P2 | `■■■■□□□□□□` **44 %** | 4/9 | Partiel | Régie sonore : musique, playlists, ambiance de zone et transitions. |
| [Multijoueur et partage](ROADMAP.md#r08) | P2 | `□□□□□□□□□□` **0 %** | 0/14 | En cours | [EN COURS] Spécification des sessions, rôles, autorité MJ et modèle réseau. |
| [Interface et prise en main](ROADMAP.md#r09) | P2 | `■■■□□□□□□□` **30 %** | 3/10 | Partiel | Tutoriel interactif et campagne exemple prête à jouer. |
| [Performances et rendu](ROADMAP.md#r10) | P1 | `■■■□□□□□□□` **36 %** | 5/14 | Partiel | Baseline réelle et reproductible sur PC modeste (A-015). |
| [Qualité, sécurité et livraison](ROADMAP.md#r11) | P1 | `■■□□□□□□□□` **27 %** | 3/11 | Partiel | Contrôles candidat, smoke interface complet et chemin de livraison unique (A-003). |
| [Mobile et parties sur table (seconde étape)](ROADMAP.md#r12) | P2 | `□□□□□□□□□□` **0 %** | 0/8 | À faire | Définir l'expérience mobile et les critères de choix : compagnon léger, vue 3D tactile, navigateur/PWA ou application native ; après le socle ordinateur. |

<!-- ROADMAP:END -->

**Priorité immédiate :** sécuriser les campagnes (export/import, récupération), puis développer les événements no-code, les zones et les targets. Les prochaines fonctionnalités restent indépendantes du système de règles de JDR.

La vue est recalculable depuis les tâches de `ROADMAP.md` avec `npm run roadmap`. Pour un vrai Kanban glisser-déposer, GitHub Projects peut être lié au dépôt ; ce document n'affirme pas qu'un tableau Projects a déjà été créé.

## Fonctionnalités

- Campagnes à plusieurs cartes, passages et modes de vision MJ, personnage et groupe.
- Cartes finies, mondes procéduraux étendus, relief, biomes, forêts, eau, météo et cycle jour/nuit.
- Construction voxel et formes orientables, inventaire, schémas, outils de terrain, historique des actions.
- Arbres procéduraux organiques ou en blocs, collisions, destruction manuelle et impacts.
- Personnages et apparences, déplacements, combat, brouillard de guerre, éclairage, effets et projectiles composables.
- Caméra libre et exploration à la première personne, interface intégrée au plateau 3D.
- Réglages graphiques et profilage local des performances avec export JSON des diagnostics.

Ces fonctionnalités ne constituent pas une promesse de multijoueur synchronisé. La vision du joueur est une fonction de présentation locale, pas une frontière de sécurité entre comptes.

## Session privée avec joueurs invités (prototype SQLite)

Depuis un projet dont vous êtes propriétaire, ouvrir **Joueurs** dans l’éditeur MJ. Créer un lien personnel par invité, puis attribuer un héros de la carte active. Les invités attendent sans recevoir le monde jusqu’à l’attribution. Déplacements, présence, ping, mesure 3D, ressources et transition exploration/combat sont synchronisés par le MJ. Aucun droit de construction ou de sauvegarde n’est donné aux invités. Révoquer ou régénérer les liens à tout moment. [Guide réseau, limites et permissions](docs/play-session.md).

## Connexion de démonstration et projets

L'accueil ouvre **Mes projets** : profils fictifs Alice et Bob, mot de passe `demo`. Chaque projet a son stockage indépendant. Créer un monde vierge, une campagne de démonstration ou importer un JSON. Le propriétaire peut accorder ou retirer l'accès d'édition à l'autre profil, sans lien public d’édition. Les invitations joueur sont distinctes et disponibles uniquement sur le serveur SQLite. Sur Pages, il s'agit d'une simulation locale dans le même navigateur ; sur le serveur, la clé de l'hôte reste obligatoire et les droits des projets sont contrôlés par l'API. Pas de véritables comptes ni de jeu simultané. L'ancienne campagne reste accessible depuis l'accueil. [Documentation des projets](docs/projects.md).

## Lancement local (serveur SQLite ou mode autonome)

Prérequis : navigateur moderne compatible WebGL2, Node.js 24 pour le mode serveur et les tests, Python 3 pour le mode statique et les archives.

### Lanceurs Windows et Linux avec mise à jour Git

Après avoir cloné le dépôt avec Git et installé Node.js 24 LTS, utiliser le lanceur depuis n'importe quel terminal (ou double-cliquer sur `lancer.cmd` pour le serveur normal) :

| Mode | Windows | Linux |
| --- | --- | --- |
| Serveur SQLite normal | `lancer.cmd` | `./lancer.sh` |
| Test SQLite (code admin) | `lancer.cmd --demo` | `./lancer.sh --demo` |
| Sans mise à jour | `lancer.cmd --offline` | `./lancer.sh --offline` |
| Test hors ligne | `lancer.cmd --demo --offline` | `./lancer.sh --demo --offline` |

Sous PowerShell, préfixer le nom par `./` ou `.\`. Sur Linux, `sh lancer.sh` fonctionne aussi si le fichier n'a pas le droit d'exécution (archive ZIP). Les lanceurs vérifient Node.js et `node:sqlite`, puis récupèrent `origin/main` et avancent uniquement en fast-forward. Aucun reset, stash ou nettoyage automatique ; si la branche est différente, l'arbre de travail modifié, les commits divergents ou Git inaccessible, le lancement avec mise à jour est refusé. `--offline` démarre explicitement les fichiers présents, y compris depuis une archive sans Git. Les données de campagne restent hors de Git. Arrêter l'ancien serveur et exporter/sauvegarder les campagnes avant chaque mise à jour : le lanceur n'effectue pas de migration ni de sauvegarde automatique. Les mises à jour sont appliquées au démarrage, jamais en cours de partie. [Détails](docs/server-storage.md#lanceurs-avec-mise-à-jour-git).

### Mode serveur SQLite (nouveau)

```bash
git clone https://github.com/Dellalui/brume.git
cd brume
npm start
```

Ouvrir http://127.0.0.1:8080/, choisir un profil de démonstration et saisir la clé créée dans `data/access-token`. Créer ou importer un projet. Le serveur stocke le catalogue dans `data/projects/catalog.sqlite` et chaque projet dans `data/projects/<id>/` ; la campagne historique reste dans `data/brume.sqlite` et `data/images/`. Aucun paquet npm d'exécution n'est requis. Variante Docker : `docker compose up -d --build`, puis `docker compose exec brume cat /app/data/access-token` dans un terminal privé. Le volume `brume-data` conserve les données.

### Test SQLite avec le code admin

```bash
npm run start:demo
```

Ouvrir http://127.0.0.1:8081/ ; profils Alice/Bob, mot de passe `demo`, code serveur `admin` prérempli. Le mode de test écoute uniquement sur localhost, refuse les requêtes proxifiées et utilise `data/demo-admin/` sans ouvrir la base normale. Ne pas l'utiliser pour des données réelles ou l'exposer à Internet. Le mode `npm start` conserve sa clé forte.

Si le port HTTP est occupé (`EADDRINUSE`), le serveur s'arrête avec un diagnostic sans tuer le processus déjà présent. Vérifier si une instance Brume est déjà ouverte sur ce port. Si le port appartient à un autre service, définir `PORT` avant le lancement (PowerShell : `$env:PORT='8082'; .\lancer.cmd --demo`, Linux : `PORT=8082 ./lancer.sh --demo`). Ouvrir alors l'adresse affichée au démarrage. Ne pas lancer deux serveurs sur le même dossier de données. Le port du cluster PostgreSQL optionnel est indépendant du port HTTP.

### Mode autonome (navigateur, toujours disponible)

GitHub Pages et le serveur statique ne possèdent pas de base serveur ; ils conservent IndexedDB. Pour migrer depuis Pages, ouvrir **Cartes → Exporter la campagne (.json)**, puis importer ce fichier dans le mode serveur. L'origine du site change : les données du navigateur ne sont pas directement accessibles entre domaines ou ports.

```bash
git clone https://github.com/Dellalui/brume.git
cd brume
python3 -m http.server 8080
```

Ouvrir [http://localhost:8080/](http://localhost:8080/). Ne pas ouvrir directement les modules depuis le système de fichiers : ils utilisent notamment les workers et les ressources servies en HTTP.

## Architecture

Les sources actives se trouvent directement dans `dist/`. Il ne s'agit pas d'un dossier généré à partir d'un autre répertoire de sources.

| Domaine | Points d'entrée |
| --- | --- |
| Démarrage et interface | [bootstrap.mjs](dist/bootstrap.mjs), [editor.mjs](dist/editor.mjs), [canvas-hud.mjs](dist/canvas-hud.mjs) |
| Modèle de monde | [world.mjs](dist/world.mjs), [blocks.mjs](dist/blocks.mjs), [terrain-generator.mjs](dist/terrain-generator.mjs) |
| Rendu et streaming | [scene.mjs](dist/scene.mjs), [horizon-scheduler.mjs](dist/horizon-scheduler.mjs), [surface-sectors.mjs](dist/surface-sectors.mjs) |
| Forêt et géométrie voxel | [biome-vegetation.mjs](dist/biome-vegetation.mjs), [voxel-sector-meshing.mjs](dist/voxel-sector-meshing.mjs), [voxel-sector-renderer.mjs](dist/voxel-sector-renderer.mjs) |
| Construction et impacts | [construction.mjs](dist/construction.mjs), [creative-tools.mjs](dist/creative-tools.mjs), [throw-effects.mjs](dist/throw-effects.mjs) |
| Persistance autonome | [world-storage.mjs](dist/world-storage.mjs), [world-save-client.mjs](dist/world-save-client.mjs), [history.mjs](dist/history.mjs) |
| Persistance serveur | [server/index.mjs](server/index.mjs), [server/storage.mjs](server/storage.mjs), [server-storage-client.mjs](dist/server-storage-client.mjs) |
| Transfert portable | [campaign-transfer.mjs](dist/campaign-transfer.mjs), [guide serveur SQLite](docs/server-storage.md) |
| Diagnostic | [performance-trace.mjs](dist/performance-trace.mjs), [performance-panel.mjs](dist/performance-panel.mjs) |

JavaScript natif (ES modules), Three.js r180, Three.quarks 0.16.0 et FastNoiseLite embarqués localement. Workers pour les traitements lourds, structures compactes, caches et publication progressive des secteurs. Pas de téléchargement de dépendances d'exécution depuis un CDN.

## Tests et publication

```bash
npm ci
npm test
npm run benchmark
npm run release
```

Pour les tests graphiques, disposer d'un Chromium compatible et définir si nécessaire `BRUME_CHROMIUM` sur son exécutable :

```bash
node scripts/voxel-packed-browser.cjs
node scripts/surface-precision-browser.cjs
npm run test:browser
npm run test:sqlite-browser
```

- [GitHub Actions](https://github.com/Dellalui/brume/actions) : tests avant publication GitHub Pages et vérification de la révision effectivement servie.
- [GitHub Pages](.github/workflows/pages.yml) : source à configurer sur GitHub Actions dans Settings > Pages.
- [Tests de pull request et archive](.github/workflows/tests.yml) : suite Node, régression WebGL de précision et ZIP de livraison.
- [Docker/Railway statique](Dockerfile) : Caddy sert `dist/` sur `PORT`. [Docker serveur](Dockerfile.server) et [Compose](compose.yaml) ajoutent SQLite avec volume persistant. Le déploiement Railway serveur n'est pas attesté par les contrôles Pages ; il nécessite une configuration explicite du service et du volume.
- Les changements exclusivement documentaires ne déclenchent pas une nouvelle publication du jeu avec le filtre actuel du workflow.

Le numéro dans [package.json](package.json) est celui de la dernière version déclarée ; le SHA Git permet d'identifier exactement une révision publiée.

## Données et prudence

En mode autonome, les campagnes restent dans IndexedDB (secours historique localStorage), avec une base distincte par projet. En mode serveur, SQLite est la source de vérité de chaque projet ; les images sont des fichiers immuables indexés par sa base. La campagne historique reste indépendante. Le navigateur conserve les préférences locales. **Cartes → Exporter la campagne (.json)** exporte l'état courant en mémoire et les images référencées. Le transfert s'effectue à l'import du serveur ; remplacer une campagne serveur crée d'abord un fichier de secours. Les anciennes données IndexedDB ne sont jamais effacées par cette migration. Ne pas effacer les données du site ni un volume Docker sans avoir vérifié un export. Les limites actuelles (128 Mio, image manquante, mono-campagne, pas de multijoueur) sont décrites dans le [guide du stockage serveur](docs/server-storage.md).

Le dépôt est public : ne jamais commiter de secrets, de sauvegardes personnelles, d'images privées ni de diagnostics contenant des données de campagne. Les licences des dépendances et ressources embarquées sont conservées dans leurs dossiers ; la volonté de distribuer Brume gratuitement et en open source est actée, mais la licence juridique propre au projet reste à choisir par le propriétaire.

## Documentation et suivi

- [Vision, identité et philosophie](VISION.md)
- [Affichage, caméras et direction graphique](docs/rendering.md)
- [Extension mobile et parties physiques sur réseau local](docs/mobile-local.md)
- [Stockage SQLite, export et migration](docs/server-storage.md)
- [Expérimentation SQLite initiale](docs/sqlite-feasibility.md)
- [Critères de finition et recette d'aventure](docs/acceptance.md)
- [Feuille de route et tâches](ROADMAP.md)
- [Audits, priorités et règles de suivi](AUDIT.md)
- [30/11/2026 : audit technique initial](docs/audits/2026-11-30.md)
- [02/12/2026 : audit de performance à qualité constante](docs/audits/2026-12-02.md)
- [Modes de monde](docs/world-modes.md)
- [Streaming des chunks](docs/chunk-streaming.md)
- [Rendu du feuillage](docs/foliage-rendering.md)
- [Performances globales](docs/performance-global-pass-1.md) · [Haute fréquence](docs/performance-high-refresh-v1.md) · [Visée](docs/aim-performance.md) · [Explosions](docs/explosion-performance.md)
- [Interface](docs/interface.md)
- [Notes 2026.11.27-2](docs/release-2026.11.27-2.md) : 24 presets combinables, chronologie, portée, formes, distorsion et trous noirs.
- [Notes 2026.11.27](docs/release-2026.11.27.md) : optimisations et neuf impacts.

### Origine de la version astrale

`brume.zip` conserve l'export vérifié de la V3 et du correctif astral. Le mécanisme de récupération initial importe les 164 fichiers après vérification SHA-256 si les sources sont absentes ; les modifications courantes s'effectuent désormais dans `dist/`. Les ZIP historiques ne remplacent pas la révision active du dépôt.

## Banc de stress reproductible

Depuis l'éditeur, ouvrez **Paramètres → Vidéo → Banc de stress isolé**, ou `dist/?stress=1`. Les sept cartes et la macro sont générées indépendamment de toute campagne. Choisissez d’abord la charge rapide/standard, puis Faible, Moyenne, Élevée ou Personnalisée (réglages individuels). Les profils graphiques personnels sont également disponibles dans les paramètres vidéo normaux. Voir [le protocole et les profils de test](docs/stress-lab.md). Pour une vérification navigateur : `npm run test:stress` (Chromium).

**Stress V28 :** le bouton « Lancer le stress test » est accessible depuis l'accueil Mes projets, même sans connexion. La caméra se pilote seule, et l'arène dédiée lance 24 explosions périodiques en profil standard. Le résumé JSON est préférable à la trace brute pour une première analyse.

**Stress V29 :** bouton discret dans le menu habituel, retour aux projets depuis l'assistant serveur, 24 explosions réparties + 24 effets superposés au même point + 12 destructions avec reconstruction au même point (standard). Aucun changement des routes ou sauvegardes normales.

**Stress V30 :** sept cartes, dont deux terrains V5 vierges ; vol rapide de 1536 cases, retour sur les mêmes chunks, sauts de plusieurs milliers de cases, publication du sol, construction et impacts pendant le streaming, tempête sur eau naturelle. Le profil standard exécute les anciens scénarios puis ces 13 nouveaux scénarios.

**Performance V31 :** premier horizon V5 préparé par worker pour les chargements/sauts, budget de workers restauré après promotion de portail ; macro V30 inchangée pour une comparaison reproductible.

**Performance V32 :** annulation des maillages voxel obsolètes, priorité au recentrage sans réduction du rayon publié, préparation proche/lointaine concurrente et diagnostics portail détaillés. Macro V30 inchangée.

**V34 (en validation) :** nouvelles cartes en arbres organiques uniquement ; cartes cubiques existantes conservées. Stress organique par défaut, ancien mode disponible en diagnostic. Groupes spatiaux fixes pour les trois profils, premier horizon moyen publié en deux étapes, préchauffage de portail hors vue limité à la proximité ou à une priorité explicite.

**V35 (en validation) :** priorité des passages de portails, préparation hydraulique à froid asynchrone quand éligible, stress de toutes les recettes de lancer et des cinq modes de faille ; compteurs distincts et diagnostic de promotion à chaud/froid.

**V36 (à mesurer) :** horizon de portail organique initial de 64 cases, arrivée froide avec terrain proche publié, rasterisation minimale de préchauffage GPU, invalidation d'historique ciblée et compteurs de profileur compacts. Macro 6 inchangée.

**Nexus :** [protocole A/B](docs/nexus.md). Optimisation de calcul activée par défaut, désactivation diagnostique via `nexus=off` dans l'URL de la scène ou le stress lab.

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


**Portail sphérique V6.1 (en validation)** : vide noir opaque, filaments violets et couronne gravitationnelle extérieure ; règles V6 inchangées. Voir [audit V6.1](AUDIT.md#portail-sphérique-v61--vide-noir-et-couronne-gravitationnelle-2026-12-06).


**Portail sphérique V6.2 (en validation)** : vue extérieure analytique à proximité, halo continu et horizon distant indépendant (256–512 cases MJ, 64–256 invité selon autorisation). Voir AUDIT.md.


**V7.0 (en validation)** : inventaire `Jeu > Déplacement > Portail sphérique`, rayon 1–20 cases, liaison aller-retour entre sphères de même rayon depuis l’inspecteur. Voir [sphères connectées](docs/linked-spheres.md) pour les limites.


**V7.1 (en validation)** : franchissement sphérique en déplacement libre et en jeu local inter-cartes ; `Distorsion optique` fonctionne de 0 à 1,5. Voir AUDIT.md pour les limites réseau et de validation.


**V7.2 (en validation)** : franchissement entrée/sortie par défaut, modes entrée libre ou TP à l’entrée uniquement, membrane ajourée pendant l’attente de la vue distante. Voir `docs/linked-spheres.md`.


**V7.3 (en validation)** : destinations sphériques par coordonnées X/Y/Z ou par lien, sans second objet obligatoire ; voir `docs/linked-spheres.md` et AUDIT.md.


**V7.4 (en validation)** : angles de source/destination appliqués à la vue et au franchissement, conservation conditionnelle du rendu stationnaire, correction de l’altitude automatique du transfert personnage. Voir `docs/linked-spheres.md` et AUDIT.md.


**V7.5 (en validation)** : permissions indépendantes de passage des projectiles et sorts offensifs pour les sphères permanentes ; désactivées par défaut, activables dans l’inspecteur. Voir `docs/linked-spheres.md` et AUDIT.md.


**V7.6 (en validation)** : sphères d’observation de personnages et rendu des explosions/effets distants côté MJ, sans téléportation en observation. Les effets distants des invités restent limités à leur publication autorisée. Voir `docs/linked-spheres.md` et AUDIT.md.
