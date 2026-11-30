# Mobile et parties autour d'une table — extension conditionnelle

**Décision du 30 novembre 2026.** Le créateur souhaite proposer une version mobile dans un second temps si les performances le permettent, pour utiliser Brume aussi pendant une partie physique, en hébergement local. Les solutions détaillées ci-dessous sont des propositions de conception, non des fonctions livrées. Voir [vision](../VISION.md), [roadmap R12](../ROADMAP.md#r12), [affichage](rendering.md) et [recette produit](acceptance.md).

## 1. Objectif et ordre de réalisation

La première aventure interactive complète reste prioritaire sur ordinateur. Une fois la persistance, le moteur d'événements, les règles, les tours et la session auto-hébergée stables, étudier l'adaptation mobile. Ne pas dupliquer le moteur de règles ni rendre une application mobile obligatoire.

Le téléphone peut compléter le jeu autour d'une vraie table : le MJ conduit l'aventure, les participants discutent et lancent éventuellement leurs dés physiques, tandis que Brume représente les lieux et gère les mécanismes que le MJ souhaite automatiser.

## 2. Deux expériences possibles

| Expérience | Fonctions proposées | Dépendance au GPU |
| --- | --- | --- |
| Compagnon de partie | Fiche et ressources, inventaire, dés facultatifs, initiative, actions, targets, journal et informations autorisées | Faible, sans rendu 3D permanent |
| Vue joueur immersive | Exploration et caméra tactile, sélection et interaction dans le monde, vue tactique, rendu 3D adapté | À mesurer sur appareils réels |
| Plateau partagé (ordinateur/écran/TV) | Représentation collective du monde et des rencontres, vue publique pilotée par le MJ | Support ordinateur déjà visé, diffusion locale à valider |

Une application web adaptative, éventuellement installable en PWA, peut éviter deux bases de code Android et iOS. Le choix PWA/application native et le périmètre de la 3D mobile ne sont pas arrêtés. Un compagnon léger peut constituer le premier livrable mobile si la 3D complète est trop coûteuse.

## 3. Hébergement local : localhost et réseau LAN

```mermaid
flowchart TD
    M["PC du MJ : service de session local et interface MJ"]
    M --> P["Plateau partagé : écran ou TV (optionnel)"]
    M --- L["Réseau Wi-Fi / LAN privé"]
    L --- J1["Joueur 1 : téléphone / tablette"]
    L --- J2["Joueur 2 : téléphone / tablette"]
    L --- J3["Joueur 3 : ordinateur ou mobile"]
```

- Sur le PC qui héberge le service, le MJ peut utiliser une URL de type `http://localhost:8080`.
- Sur les autres appareils, l'adresse de l'hôte doit être utilisée, par exemple `http://192.168.1.20:8080` si c'est son adresse et son port réels. Il s'agit d'un exemple, pas d'une adresse attribuée ni d'un serveur Brume déjà disponible.
- Le futur service de session doit écouter sur une interface réseau autorisée (pas uniquement la boucle locale), avec pare-feu adapté, invitations et rôles. Ne pas ouvrir de port Internet pour une partie uniquement locale.
- Une invitation par URL ou QR code serait pratique. La configuration doit gérer les réseaux qui isolent les clients, les changements d'adresse et les interruptions. Si des fonctionnalités navigateur exigent un contexte sécurisé, étudier HTTPS local et la confiance du certificat ; l'HTTP LAN n'offre pas les mêmes garanties que localhost.
- Les modules et assets nécessaires doivent être servis localement. L'objectif est de pouvoir jouer sans Internet ni compte cloud obligatoire ; le téléchargement initial, les ressources externes facultatives et les mises à jour sont distincts.

L'hébergement statique Docker/Caddy existant sert les fichiers ; il ne fournit pas à lui seul un serveur multijoueur synchronisé. La session réseau est un prérequis R08. Aucun protocole réseau, port obligatoire, certificat ou mode de découverte automatique n'est décidé ici.

## 4. Cohérence de jeu et contrôle MJ

Tous les appareils rejoignent le même état de session. Le client mobile transmet des intentions et reçoit les informations autorisées. Le moteur autoritaire applique les actions, règles, événements, déplacements, changement de mode et tour actif. La préférence de vue reste individuelle sauf contrainte du MJ. Une interface compagnon ne peut pas contourner les tours, révéler le brouillard ni exécuter des actions interdites.

Les joueurs qui préfèrent les dés physiques doivent pouvoir déclarer un résultat validé par le MJ, sans imposer l'automatisation intégrale. Une vue collective ne doit afficher que les données publiques. La reprise après veille ou déconnexion récupère l'état courant sans rejouer deux fois une action.

## 5. Conditions de performance

Mesurer avant de décider du rendu 3D mobile. Fixer appareils et versions de navigateur, résolution réelle, DPR, horizon, scénario, durée et conditions de test. Vérifier les intervalles de frame (p95/p99), RAM, pertes de contexte graphique, chauffe, consommation, autonomie, lisibilité et confort tactile. Inclure une rencontre et une session prolongée, pas seulement une caméra immobile. Aucun chiffre de FPS mobile n'est affirmé aujourd'hui.

Si le rendu 3D n'atteint pas les critères retenus, conserver l'expérience compagnon et le plateau partagé plutôt que compromettre la partie. Les seuils restent à fixer après mesures, avec les mêmes principes que [la politique graphique](rendering.md).

## 6. Recette de validation

| Test proposé | Résultat attendu |
| --- | --- |
| Démarrer l'hôte local et inviter deux mobiles | Connexion via LAN et attribution de personnage, sans dépendance Internet obligatoire |
| Exploration puis déclenchement d'une zone | Le même événement et ses conséquences sont visibles sur les clients autorisés |
| Transition au tour par tour | Initiative et actions synchronisées ; la vue et l'entrée tactile ne contournent pas les règles |
| Fiche, dés et actions depuis le téléphone | Validation par l'autorité MJ ; résultats cohérents avec le plateau |
| Mise en veille/reconnexion et fermeture de la session | État récupéré, aucune action dupliquée, sauvegarde et reprise vérifiées |
| Session prolongée sur appareils modestes | Fonctionnement stable et lisible ; décision documentée sur la viabilité de la 3D |

Le chantier R12 est ouvert, à 0 % au moment de sa création. Les appareils, seuils, modalités de déploiement et choix PWA/natif seront définis avant l'implémentation. Ce document ne transforme pas les propositions en engagements de sortie.
