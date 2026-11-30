# Connexion de démonstration et espace de projets

Les Brumes propose un accueil avec deux profils fictifs : **Alice** et **Bob**, mot de passe **demo**. Il ne s'agit pas de comptes personnels sécurisés. Aucune inscription, adresse email, identité externe ni lien de partage public d’édition. Le serveur propose séparément des [invitations de joueur](play-session.md), sans accès à l’édition. Le serveur exige en plus sa clé d'hôte existante (data/access-token ou BRUME_TOKEN).

## Test admin SQLite local

`npm run start:demo` ouvre le serveur de test sur 127.0.0.1:8081 (PORT configurable). Alice/Bob utilisent toujours `demo` comme mot de passe et `admin` comme code serveur. L'accueil préremplit ce code seulement lorsque le serveur indique explicitement son mode de test. Données dans `data/demo-admin/`, séparées du stockage normal. Les clés courtes restent interdites sur le serveur normal. Ce mode est strictement local et refuse les hôtes non locaux et les en-têtes de proxy ; ne pas le publier.

## Parcours

1. Choisir Alice ou Bob et entrer dans l'atelier. Sur serveur, saisir aussi la clé.
2. Dans « Mes projets », créer un monde vierge, une démonstration ou importer un JSON Brume. L'import crée un nouveau projet, sans écrasement.
3. Ouvrir le projet. Dans Cartes, « Mes projets » enregistre la campagne avant de retourner à l'accueil ; en cas d'erreur, rester dans l'éditeur et exporter les modifications.
4. Le propriétaire clique Partager et coche l'autre profil. Le destinataire retrouve le même projet dans « Partagés avec moi ». Il a un accès d'édition, non un rôle joueur. Seul le propriétaire peut retirer cet accès ou en accorder un.
5. Pour changer de profil, se déconnecter. Le contenu sauvegardé reste en place. Aucun lien d'invitation ou de publication n'est créé.

L'ancienne campagne reste accessible depuis l'accueil ; elle ne devient pas automatiquement la propriété d'un profil. L'export/import permet de la copier dans un nouveau projet avec ses images. Le mode historique conserve ses bases et chemins précédents.

## Stockage et limites

- **GitHub Pages / statique** : catalogue IndexedDB, base monde et base images séparées pour chaque projet. Partage simulé dans la même origine et le même navigateur. Aucun transfert vers un autre appareil. Les profils et leurs données restent accessibles à un utilisateur ayant le contrôle du navigateur. Sur les origines compatibles Web Locks, un seul onglet éditeur par projet ; sans cette API, ne pas éditer dans plusieurs onglets.
- **Serveur** : catalogue SQLite dans data/projects/catalog.sqlite, campagnes et images dans data/projects/<UUID>/. Sessions aléatoires de 8 heures après contrôle de la clé hôte et du profil fictif. Vérification du propriétaire ou de l'accès partagé sur toutes les routes de projet et de ressources. Les profils partagent volontairement les droits d'édition et les données de campagne. Les identifiants fictifs ne protègent pas contre une personne possédant la clé hôte. Ne pas exposer cette démonstration sur Internet comme service multi-utilisateur sécurisé.
- Le partage d’édition ne synchronise pas les éditeurs en temps réel ; la session joueur utilise un protocole distinct. Deux éditeurs distants qui écrivent simultanément peuvent rencontrer un conflit de révision ; exporter et recharger plutôt que remplacer silencieusement les modifications.
- Les projets importés et leurs ressources suivent le format actuel, avec ses limites (128 Mio, images référencées nécessaires). Pas de suppression de projet ni de publication publique à ce stade. Le futur système de comptes, les rôles joueur/MJ, invitations et sessions réseau restent distincts.

Tests : tests/project-isolation.mjs et scripts/projects-browser.cjs. Les scénarios couvrent deux profils, des projets indépendants, l'accès partagé et sa révocation, la séparation des ressources, le retour à l'accueil et la reprise de l'éditeur. Aucun identifiant personnel réel n'est nécessaire.
