# Les Brumes

**Table virtuelle 3D et atelier de construction pour jeux de rôle sur table.**

Les Brumes (Brume) rapproche la simplicité d'un VTT traditionnel de l'immersion d'un monde de jeu vidéo : préparation de scènes par le maître du jeu (MJ), exploration, mise en scène, construction et destruction en temps réel. Le projet privilégie une exécution dans le navigateur et l'accessibilité sur des machines ordinaires plutôt que la simulation exhaustive d'un jeu de survie.

[**Ouvrir Les Brumes**](https://dellalui.github.io/brume/) · [Historique des audits techniques](AUDIT.md) · [Dernier audit : 30 novembre 2026](docs/audits/2026-11-30.md)

## Fonctionnalités

- Campagnes à plusieurs cartes, passages et modes de vision MJ, personnage et groupe.
- Cartes finies, mondes procéduraux étendus, relief, biomes, forêts, eau, météo et cycle jour/nuit.
- Construction voxel et formes orientables, inventaire, schémas, outils de terrain, historique des actions.
- Arbres procéduraux organiques ou en blocs, collisions, destruction manuelle et impacts.
- Personnages et apparences, déplacements, combat, brouillard de guerre, éclairage, effets et projectiles composables.
- Caméra libre et exploration à la première personne, interface intégrée au plateau 3D.
- Réglages graphiques et profilage local des performances avec export JSON des diagnostics.

Ces fonctionnalités ne constituent pas une promesse de multijoueur synchronisé. La vision du joueur est une fonction de présentation locale, pas une frontière de sécurité entre comptes.

## Lancement local

Prérequis : navigateur moderne compatible WebGL2, Node.js 24 et npm pour les tests, Python 3 pour le serveur statique et les archives.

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
| Persistance | [world-storage.mjs](dist/world-storage.mjs), [world-save-client.mjs](dist/world-save-client.mjs), [history.mjs](dist/history.mjs) |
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
```

- [GitHub Actions](https://github.com/Dellalui/brume/actions) : tests avant publication GitHub Pages et vérification de la révision effectivement servie.
- [GitHub Pages](.github/workflows/pages.yml) : source à configurer sur GitHub Actions dans Settings > Pages.
- [Tests de pull request et archive](.github/workflows/tests.yml) : suite Node, régression WebGL de précision et ZIP de livraison.
- [Docker/Railway](Dockerfile) : Caddy sert le dossier `dist/` sur `PORT` (8080 par défaut). Le déploiement Railway n'est pas attesté par les contrôles Pages.
- Les changements exclusivement documentaires ne déclenchent pas une nouvelle publication du jeu avec le filtre actuel du workflow.

Le numéro dans [package.json](package.json) est celui de la dernière version déclarée ; le SHA Git permet d'identifier exactement une révision publiée.

## Données et prudence

Les campagnes sont conservées dans le navigateur (IndexedDB ; secours historique localStorage), avec un stockage distinct pour les images. Les données ne suivent pas automatiquement un changement de navigateur, de profil ou de domaine. Ne pas effacer les données du site sans sauvegarde vérifiée. Le développement d'un export/import complet et testé de campagne est prioritaire dans l'audit actuel.

Le dépôt est public : ne jamais commiter de secrets, de sauvegardes personnelles, d'images privées ni de diagnostics contenant des données de campagne. Les licences des dépendances et ressources embarquées sont conservées dans leurs dossiers ; la licence propre au projet reste à préciser.

## Documentation et suivi

- [Audits, priorités et règles de suivi](AUDIT.md)
- [30/11/2026 : audit technique initial](docs/audits/2026-11-30.md)
- [Modes de monde](docs/world-modes.md)
- [Streaming des chunks](docs/chunk-streaming.md)
- [Rendu du feuillage](docs/foliage-rendering.md)
- [Performances globales](docs/performance-global-pass-1.md) · [Haute fréquence](docs/performance-high-refresh-v1.md) · [Visée](docs/aim-performance.md) · [Explosions](docs/explosion-performance.md)
- [Interface](docs/interface.md)
- [Notes 2026.11.27-2](docs/release-2026.11.27-2.md) : 24 presets combinables, chronologie, portée, formes, distorsion et trous noirs.
- [Notes 2026.11.27](docs/release-2026.11.27.md) : optimisations et neuf impacts.

### Origine de la version astrale

`brume.zip` conserve l'export vérifié de la V3 et du correctif astral. Le mécanisme de récupération initial importe les 164 fichiers après vérification SHA-256 si les sources sont absentes ; les modifications courantes s'effectuent désormais dans `dist/`. Les ZIP historiques ne remplacent pas la révision active du dépôt.
