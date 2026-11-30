# Stockage serveur SQLite et campagnes portables

Version proposée : **2026.11.30-1**. Le mode serveur constitue un premier mode auto-hébergé mono-MJ, et non le multijoueur complet. Le mode autonome reste inchangé pour GitHub Pages et les utilisateurs qui n'ont pas besoin de serveur.

## Démarrer

Node.js 24, depuis le dépôt :

```bash
npm start
```

Ouvrir http://127.0.0.1:8080/ pour le [catalogue multi-projets](projects.md). Le lien « Ancienne campagne » donne accès au parcours historique décrit ci-dessous. Le serveur génère une clé aléatoire dans `data/access-token` (fichier privé), sauf si `BRUME_TOKEN` est fourni. Saisir la clé dans l'écran de connexion. Le port se configure avec `PORT`, le répertoire avec `BRUME_DATA_DIR`. Par défaut, écoute uniquement sur 127.0.0.1.

Pour tester sans saisir une clé longue : `npm run start:demo`, puis 127.0.0.1:8081, code `admin` et mot de passe de profil `demo`. Les fichiers SQLite de test restent dans `data/demo-admin/`, indépendamment de `BRUME_DATA_DIR`. Ce mode n'est pas un mode de production ; voir [projets](projects.md).

Docker : `docker compose up -d --build` puis, dans un terminal privé, `docker compose exec brume cat /app/data/access-token`. Le volume nommé persiste lors d'un redémarrage ou d'une reconstruction du conteneur. Ne pas le supprimer. Pour Railway ou un autre hébergeur, sélectionner explicitement Dockerfile.server, monter un volume persistant sur /app/data, configurer la clé et HTTPS. Le Dockerfile statique historique reste disponible et n'est pas remplacé automatiquement. N'exposez pas ce premier serveur sur Internet sans revue de sécurité ; la clé donne les droits complets du MJ et il n'y a pas de rôles individuels.

## Lanceurs avec mise à jour Git

Depuis un clone du dépôt sur `main`, ouvrir `lancer.cmd` (Windows) ou `./lancer.sh` (Linux). Le lanceur utilise le Node.js du PATH, vérifie la disponibilité de SQLite et tente une mise à jour fast-forward depuis le dépôt `origin` configuré. Ajouter `--demo` pour le test admin ou `--offline` pour ne lancer que les sources présentes, sans Git. Les deux options sont combinables. Le mode normal reste le défaut. Le port et les répertoires sont ceux du serveur existant ; aucun changement de configuration.

La mise à jour est refusée en cas de modifications locales, fichiers non suivis, branche autre que main, commits locaux divergents ou en avance, échec de récupération, ou présence de fichiers suivis dans `data/` sur la version distante. Git ne doit pas écraser de fichiers ignorés lors de la fusion. Aucun reset, stash, clean ni changement de branche automatique. En cas de blocage, corriger la situation manuellement ou utiliser `--offline`. Depuis une archive sans Git, `--offline` est obligatoire. Les sources sont celles du dépôt de confiance configuré comme origin ; le lanceur ne sélectionne pas une version selon son résultat CI.

Arrêter l'instance précédente (Ctrl+C), attendre la sauvegarde et exporter les campagnes importantes avant de relancer. Les bases SQLite et les fichiers d'images restent dans leur répertoire persistant ; aucune sauvegarde préalable ou migration de format n'est créée par le lanceur lui-même. Ne pas modifier le code source en cours de partie. Tests : [tests/launcher.mjs](../tests/launcher.mjs), sur Windows et Linux dans la CI.

## Migrer une campagne

1. Dans le Brume d'origine (y compris GitHub Pages), ouvrir **Cartes → Exporter la campagne (.json)**. L'export lit la campagne en mémoire, même après un échec d'écriture. Les images personnelles référencées doivent être encore accessibles.
2. Ouvrir le nouveau serveur et saisir sa clé. Au premier lancement, sélectionner le fichier et cliquer **Importer le fichier**. La copie directe du navigateur n'est disponible que si l'ancien stockage est sur la même origine (protocole, hôte, port).
3. Vérifier les cartes, personnages, apparences, constructions et progression avant d'abandonner l'ancienne session. **Aucune suppression de la sauvegarde source.**
4. Pour changer de serveur, répéter l'export depuis le serveur A et l'import sur le serveur B. Sur un serveur déjà initialisé, **Cartes → Importer sur le serveur** ouvre le parcours de remplacement ; une confirmation est requise et un export de la campagne précédente est créé dans `data/backups/` avant la transaction. En cas d'erreur, les anciennes données restent actives.
5. Pour restaurer un fichier de secours, choisir le JSON dans ce même import. Ne jamais copier uniquement le fichier SQLite actif (WAL possible) ; préférer le JSON, ou arrêter proprement le serveur et sauvegarder le répertoire de données entier.

Un seul JSON versionné contient le monde et les images personnelles référencées sous forme de data URL. Les sprites intégrés restent fournis par la version de Brume. Les clés d'accès, préférences locales, caches et ressources non référencées ne font pas partie de l'export. Le futur format compressé .brume, les imports autonomes, l'audio, les scripts importés et les grandes archives restent à concevoir. Limite de 128 Mio pour la requête/JSON, qui peut refuser une grande campagne : la source n'est jamais supprimée. Les identifiants image sont immuables ; un conflit de contenu lors d'un import est refusé. Pour l'instant, utiliser un répertoire de données neuf si des identifiants entrent en conflit.

## Architecture

| Composant | Fonction |
| --- | --- |
| `data/brume.sqlite` | Records de campagne, index d'images, révision, transactions WAL/FULL |
| `data/images/<sha256>` | Images PNG/JPEG/WebP sur disque, dédupliquées par contenu |
| `data/backups/*.json` | Copie de la campagne avant remplacement |
| [Client](../dist/server-storage-client.mjs) | Requêtes authentifiées, deltas, refus de révision obsolète |
| [Worker](../dist/server-save-worker.mjs) | Préparation de la sauvegarde et transport réseau hors thread principal |
| [Serveur](../server/index.mjs) | API même origine, clé Bearer, limites de taille, statique limité à dist/ |
| [SQLite](../server/storage.mjs) | Réutilisation de partition/assemble et des chunks voxel, validation et transaction |

Le navigateur ne devient pas automatiquement un client multijoueur. La campagne est entièrement chargée au démarrage ; les deltas évitent de transmettre la totalité à chaque édition, mais le serveur reconstruit et compare encore les records. Les checkpoints caméra/forêt ont des requêtes dédiées. Une écriture concurrente ou une réponse réseau ambiguë bloque le client concerné au lieu d'écraser la révision récente. Exporter le travail en cours puis recharger. Les erreurs ne provoquent pas de bascule silencieuse vers IndexedDB. Le serveur n'est pas une frontière de confidentialité entre MJ et joueurs. Les sauvegardes asynchrones ne garantissent pas la dernière modification lors d'une fermeture brutale ; attendre le statut de sauvegarde.

Aucun gain de FPS ni de RAM n'est mesuré à ce stade. Le serveur tourne potentiellement sur le même PC. Les données personnelles sont exclues de Git et de Docker build. L'encodage V8 des records est interne à SQLite et versionné ; l'échange portable utilise le JSON indépendant. Les fichiers d'images orphelins après import interrompu sont conservés par prudence, sans nettoyage automatique. L'import vérifie la structure et les signatures d'images, mais ne constitue pas un audit complet de sécurité ni un décodeur d'images. N'importer que des campagnes de confiance.

## Vérification

```bash
npm ci
npm test
npm run test:sqlite-browser
```

Le test Node vérifie une vraie base fichier, la réouverture, les voxels et demi-blocs, les images, les conflits, les permissions de l'API, l'import invalide, le remplacement avec secours et le transfert vers une autre base. Le test Chromium ouvre la vraie interface, importe, édite, sauvegarde via le worker, exporte et recharge. Les tests utilisent uniquement des données fictives et des dossiers temporaires. Voir aussi [le test de faisabilité initial](sqlite-feasibility.md) et [les audits](../AUDIT.md).
