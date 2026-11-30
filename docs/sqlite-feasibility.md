# Expérimentation SQLite — 2026-11-30

Objectif : vérifier la faisabilité d'un stockage serveur SQLite en réutilisant le partitionnement réel des campagnes de Brume, sans migration du navigateur ni modification du jeu publié.

## Ce qui est testé

- Node.js 24 et son module intégré `node:sqlite`, sans dépendance npm supplémentaire.
- Fichiers SQLite temporaires, transactions, contrôle de révision, mises à jour différentielles et suppressions de records.
- Réutilisation de [partition/assemble](../dist/world-storage.mjs) et du [codec voxel](../dist/voxel-palette.mjs) avec des données synthétiques : deux cartes, 4 096 colonnes voxel, demi-blocs, personnages et modifications.
- Fermeture et réouverture de la base, comparaison exacte, rollback, refus de révision obsolète, contrôle d'intégrité.
- Export JSON synthétique et import dans une seconde base indépendante.

Exécuter depuis la racine du dépôt avec Node.js 24 :

```bash
node scripts/sqlite-feasibility.mjs
```

[Workflow GitHub Actions](../.github/workflows/sqlite-feasibility.yml) : [résultats des exécutions](https://github.com/Dellalui/brume/actions/workflows/sqlite-feasibility.yml). Aucun fichier de base réelle n'est commité ou publié. Les fichiers de test sont supprimés à la fin.

## Limites et suite

GitHub Pages héberge des fichiers statiques ; il ne fournit pas un processus serveur SQLite persistant. GitHub Actions permet de tester SQLite temporairement, mais son runner disparaît après l'exécution. Ne jamais utiliser un dépôt Git public comme stockage de campagnes personnelles. Un serveur local ou un hébergement compatible avec un volume persistant sera nécessaire pour le vrai mode serveur.

Le test utilise `node:v8` pour préserver les tableaux typés dans les records. Cet encodage interne sert seulement à l'expérience, pas à définir le format portable de campagne. Le JSON testé ne contient que des données synthétiques ; il ne valide pas encore les ressources image/audio, les scripts importés, les migrations complètes, le réseau, les permissions, ni une reprise entre versions du logiciel. Le test différentiel relit tous les records ; ce n'est pas l'architecture optimisée finale.

Lors de cette expérience initiale, le navigateur continuait à sauvegarder via IndexedDB et aucun changement de production n'avait été effectué. Le [mode serveur SQLite suivant](server-storage.md) réutilise cette preuve de faisabilité. L'expérience seule ne ferme pas A-001/A-002 et ne prouve aucun gain de FPS. Les mesures imprimées concernent le runner et ce petit scénario, non une partie réelle.

Prochaine étape proposée : définir l'adaptateur serveur et le format portable versionné, tester un service local de lecture/écriture avec authentification, transactions et volume persistant, puis la migration IndexedDB vers serveur et l'export/import complet. Conserver un mode navigateur autonome.
