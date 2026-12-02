# PostgreSQL optionnel : initialisation (experimental)

Cette etape ajoute un runtime PostgreSQL et un test de connexion independants. Elle ne modifie pas le moteur de stockage des campagnes, le catalogue, les invitations ou les sauvegardes SQLite. Ne pas utiliser cette branche comme preuve que les sauvegardes sont deja migrees.

## Local, sans installation systeme

Depuis le dossier Brume, avec Node 24 et npm, sous un compte non-root :

    node scripts/postgres-init.mjs --local

Le script installe les dependances optionnelles dans data/postgresql/runtime, initialise le cluster dans data/postgresql/cluster, choisit un port local, verifie la connexion et arrete le cluster proprement. Les demarrages suivants reutilisent les donnees et les binaires. Une connexion Internet est necessaire lors de la premiere installation. Ajouter --offline pour interdire l'installation.

Le cluster est limite a 127.0.0.1 et utilise SCRAM. Conserver data/postgresql/cluster-password avec les sauvegardes du cluster et proteger ce dossier (ACL sous Windows). Aucun mot de passe n'est a mettre dans Git. Si un cluster incomplet ou actif est detecte, le script refuse de le reinitialiser. Un port libre peut etre pris par un autre processus avant le demarrage : relancer apres verification.

## Externe

Definir DATABASE_URL dans l'environnement du serveur (gestionnaire de secrets recommande), puis :

    node scripts/postgres-init.mjs --external

La base et le compte doivent exister. TLS avec verification du certificat par defaut pour un hote distant, sauf option SSL explicite dans l'URL. Ne jamais transmettre cette URL au navigateur. BRUME_DATA_DIR peut personnaliser le dossier de runtime.

## Verification

    node tests/postgres-config.mjs

Les tests de configuration sont sans dependance. Les deux commandes d'initialisation sont les tests d'integration manuels (Windows et Linux, connexion distante). Le runtime natif utilise des binaires distribues par @embedded-postgres; les versions directes sont fixees, le verrou npm est genere dans le dossier local. Il reste a valider l'installation native sur les plateformes cibles, le redemarrage et la reprise apres interruption.

## Etape suivante

Introduire un adaptateur de stockage asynchrone, avec revision transactionnelle, migration explicite des donnees SQLite et tests d'isolation. Ne pas basculer automatiquement de moteur apres erreur. La file de sauvegarde et le rendu sont des chantiers independants.
