# Brume Rust natif — étape 01 : prairie

Branche exclusive `rust-native-no-merge`. Ne jamais fusionner vers main.
Référence Web : `1970e8cdfda0a1621ae47ebb533f3d3e0a871cb3`. Les sources Web restent intactes.

## Lancer

Depuis une copie complète de cette branche, installer Rust stable (et le compilateur/linker C de la plateforme si nécessaire). Windows : ouvrir `native/LANCER.cmd`. Linux : `sh native/lancer.sh` (les bibliothèques système X11, Vulkan et un linker sont nécessaires selon la distribution). Depuis `native/` : `cargo run --release --bin brume-native`. Le premier build télécharge les dépendances. Une fenêtre native s'ouvre, sans serveur ni navigateur. Pour mesurer sans synchronisation verticale, ajouter `-- --uncapped`.

## Étape volontairement limitée

Terrain plat à Y=0, caméra volante seule, chunks X/Z de 16×16, enveloppe horizontale de 262144×262144 cellules comme `dist/chunk-index.mjs`, origine logique centrale. Rien à poser, détruire ou sauvegarder. Pas d'entités, de végétation 3D, d'eau, de combat, de réseau ni d'interface d'édition à ce stade. Aucune campagne Web n'est ouverte ou modifiée.

La photo d'herbe est **exactement le JPEG Grass004** de `dist/assets/materials/grass.jpg` (ambientCG, CC0, provenance dans le SOURCES.md d'origine). Elle est embarquée dans le binaire, avec mipmaps et anisotropie 4. Le mélange stochastique de Brume Web n'est pas encore porté. La répétition est de 0,5 par unité plutôt que 0,52 pour garantir une phase UV commune à chaque bord de chunk en utilisant un seul maillage. Le rendu est provisoirement non éclairé avec brouillard de distance, pas une parité visuelle certifiée.

## Commandes

- ZQSD / WASD : vol horizontal ; Espace : monter ; Ctrl : descendre ; Maj : vitesse.
- Clic droit maintenu + souris, ou flèches : orientation.
- PageUp/PageDown : cinq horizons (rayons 4, 8, 12, 16, 24 chunks, soit 81, 289, 625, 1089, 2401 chunks maximum).
- F5 : retour au départ ; F6 : vol automatique reproductible ; Échap : quitter.

## Architecture et performances

Bevy 0.15.3, rendu natif wgpu ; le noyau logique ne dépend pas de Bevy. Un seul maillage (4 sommets, 2 triangles) et un matériau pour toute la prairie ; instances de chunks réutilisées aux franchissements, pas de réallocation du terrain chaque image. Uniquement les différences de couverture sont appliquées. Les positions globales sont calculées en f64, l'origine de rendu se recale par groupes de 64 chunks afin de conserver la précision GPU. L'horizon se fond dans le ciel. Pas de génération volumétrique, ni de cache de données vierges inutile. Le HUD compte les triangles résidents, pas les draw calls GPU.

## Validation

```sh
cargo test --no-default-features
cargo check --bin brume-native
cargo run --release --no-default-features --bin stress-flat -- 216000 2 stress-standard.json
```

Le stress mesure le planificateur CPU uniquement, 216000 ticks représentent une heure simulée à 60 Hz. Les cinq charges sont disponibles (0 à 4). La carte de cette étape est aussi le stress lab visuel : F6 réutilise le même parcours, change régulièrement de chunks et reste sans édition. Vérifier visuellement l'absence de fentes, de texture déformée, de clignotements au changement d'origine, et la stabilité des compteurs. Mesurer FPS et mémoire totale sur le PC de référence avant de revendiquer des gains.

Le pipeline natif ne se déclenche que sur cette branche. Voir `AUDIT.md` et `ROADMAP.md` dans ce dossier. Le verrouillage Cargo.lock devra être généré et commité après une première résolution réussie : il n'est pas inventé.
