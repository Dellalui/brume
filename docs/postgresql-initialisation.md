# PostgreSQL optionnel : initialisation (experimental)

Cette etape ajoute un runtime PostgreSQL et un test de connexion independants. Elle ne modifie pas le moteur de stockage des campagnes, le catalogue, les invitations ou les sauvegardes SQLite. Ne pas utiliser cette branche comme preuve que les sauvegardes sont deja migrees.

## Lanceurs Windows (double-clic)

- `lancer-demo.cmd` : lance Brume en `--demo --offline`, sur 127.0.0.1:8081 par défaut (variable `PORT` personnalisable), code admin, sans mise a jour Git. La demo du jeu reste sur SQLite.
- `initialiser-postgresql.cmd` : initialise PostgreSQL local par defaut. Pour une instance distante, definir DATABASE_URL puis executer `initialiser-postgresql.cmd --external`.
- `initialiser-postgresql-demo.cmd` : initialise un cluster PostgreSQL de test dans `data/demo-admin/postgresql/`, ignore les variables de connexion et de dossier de production et verifie le redemarrage. Aucun serveur distant n'est autorise dans ce mode.

Les batchs d'initialisation affichent les cinq etapes de chaque passage, les messages reseau npm et les scripts d'installation, les sorties de initdb/pg_ctl et un message toutes les cinq secondes pendant une commande longue. Aucun pourcentage de telechargement n'est invente. Ils affichent le resultat et gardent la fenetre ouverte (sauf CI). Ils renvoient un code non nul en cas d'echec. Ajouter `--offline` pour utiliser les dependances deja installees sans telechargement. Seul PostgreSQL demarre par cette invocation est arrete en fin de verification. Un cluster deja actif est reutilise apres verification de son identite et reste actif. PostgreSQL ne remplace pas encore le moteur de stockage de Brume.

## Local, sans installation systeme

Depuis le dossier Brume, avec Node 24 et npm, sous un compte non-root :

    node scripts/postgres-init.mjs --local

Le script installe les dependances optionnelles dans data/postgresql/runtime, initialise le cluster dans data/postgresql/cluster, choisit un port local, verifie la connexion et arrete le cluster proprement. Les demarrages suivants reutilisent les donnees et les binaires. Une connexion Internet est necessaire lors de la premiere installation. Ajouter --offline pour interdire l'installation.

Le cluster est limite a 127.0.0.1 et utilise SCRAM. Conserver data/postgresql/cluster-password avec les sauvegardes du cluster et proteger ce dossier (ACL sous Windows). Aucun mot de passe n'est a mettre dans Git. Si un cluster incomplet est detecte, le script refuse de le reinitialiser. Si le cluster est deja actif, le script lit le port dans postmaster.pid et confirme le dossier de donnees et le port via SQL avant de poursuivre. En cas d'identite incorrecte ou de connexion impossible, il s'arrete sans modifier ni tuer le processus. Un port libre peut etre pris par un autre processus avant le demarrage : relancer apres verification.

## Externe

Definir DATABASE_URL dans l'environnement du serveur (gestionnaire de secrets recommande), puis :

    node scripts/postgres-init.mjs --external

La base et le compte doivent exister. TLS avec verification du certificat par defaut pour un hote distant, sauf option SSL explicite dans l'URL. Ne jamais transmettre cette URL au navigateur. BRUME_DATA_DIR peut personnaliser le dossier de runtime.

## Verification

Chaque initialisation execute une connexion, une ecriture et une lecture sur une table temporaire, un COMMIT et un ROLLBACK verifies. La connexion est detruite ensuite, ce qui supprime la table de test. Si le mode demo a lui-meme demarre le cluster, il l'arrete et le redemarre sans reinstaller les dependances, puis recommence les controles. Si le cluster est deja actif, il reste actif et le redemarrage est explicitement indique comme non teste. Il ne teste pas encore la persistance des campagnes.

    node tests/postgres-config.mjs
    node tests/postgres-init.mjs

Les tests de configuration et les tests simules de verification sont sans dependance. Une connexion externe doit autoriser les tables temporaires. Les deux commandes d'initialisation sont les tests d'integration manuels (Windows et Linux, connexion distante). Le runtime natif utilise des binaires distribues par @embedded-postgres; les versions directes sont fixees, le verrou npm est genere dans le dossier local. Il reste a valider l'installation native sur les plateformes cibles, le redemarrage et la reprise apres interruption.

## Etape suivante

Introduire un adaptateur de stockage asynchrone, avec revision transactionnelle, migration explicite des donnees SQLite et tests d'isolation. Ne pas basculer automatiquement de moteur apres erreur. La file de sauvegarde et le rendu sont des chantiers independants.
