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
- F5 : retour au départ ; F6 : vol automatique reproductible ; F1 / Échap : paramètres ; F8 : export de trace.

## Orientation architecturale : planètes

La création de planètes est une exigence de conception de Brume Rust. Le moteur plat actuel n'est pas encore planétaire. Le [contrat spatial proposé](docs/spatial-architecture.md) et les étapes N01.2/N01.3 de la roadmap doivent éviter de figer des API de terrain exclusivement planes. Les choix détaillés restent à valider ; la version Web et ses sauvegardes sont inchangées.

## Architecture et performances

Bevy 0.15.3, rendu natif wgpu ; le noyau logique ne dépend pas de Bevy. Le mode groupé (par défaut depuis V0.1.1) fusionne la couverture uniforme en un rectangle de quatre sommets et deux triangles. Le mode historique utilise un maillage partagé et un matériau pour toutes les instances de chunks, réutilisées aux franchissements. Uniquement les différences de couverture sont appliquées. Les positions globales sont calculées en f64, l'origine de rendu se recale par groupes de 64 chunks afin de conserver la précision GPU. L'horizon se fond dans le ciel. Pas de génération volumétrique, ni de cache de données vierges inutile. Le HUD compte les triangles résidents, pas les draw calls GPU.

## Validation

```sh
cargo test --no-default-features
cargo check --bin brume-native
cargo run --release --no-default-features --bin stress-flat -- 216000 2 stress-standard.json
```

Le stress mesure le planificateur CPU uniquement, 216000 ticks représentent une heure simulée à 60 Hz. Les cinq charges sont disponibles (0 à 4). La carte de cette étape est aussi le stress lab visuel : F6 réutilise le même parcours, change régulièrement de chunks et reste sans édition. Vérifier visuellement l'absence de fentes, de texture déformée, de clignotements au changement d'origine, et la stabilité des compteurs. Mesurer FPS et mémoire totale sur le PC de référence avant de revendiquer des gains.

Le pipeline natif ne se déclenche que sur cette branche. Voir `AUDIT.md` et `ROADMAP.md` dans ce dossier. Le verrouillage Cargo.lock devra être généré et commité après une première résolution réussie : il n'est pas inventé.

## V0.1.1 — fluidité et paramètres

Ouvrir **Paramètres** (bouton en haut à droite, F1 ou Échap). Le vol et le stress automatique sont suspendus pendant le menu ou la perte de focus ; la vitesse résiduelle est remise à zéro. Les réglages s'appliquent immédiatement : vitesse (2–60 u/s), accélération Maj (×1–8), lissage du déplacement (0–240 ms, défaut 60 ms), sensibilité souris (25–400 %), FOV vertical (35–100°), horizon (5 charges), VSync FIFO ou AutoNoVsync, MSAA ×4 ou désactivé, rendu groupé ou par chunk, HUD. Enregistrer écrit `brume-native-settings.txt` dans le répertoire de lancement, ignoré par Git. Défauts réinitialise les valeurs ; Reprendre ferme le menu, Quitter ferme le jeu. Aucun stockage de campagne. Pas de limiteur logiciel FPS qui bloquerait artificiellement le thread principal.

Le rendu groupé par défaut conserve exactement les chunks logiques mais dessine la prairie uniforme avec un seul rectangle (2 triangles). Les UV gardent la même fréquence et la même phase ; le maillage n'est remplacé que si ses dimensions changent. Le rendu par chunk historique reste accessible pour une comparaison A/B. Les différences de couverture sont maintenant calculées par bandes ; l'origine flottante conserve son repère tant que la caméra reste à ±32 chunks, évitant les rebases alternés à une frontière. Cette optimisation est réservée au sol plat, pas au futur terrain modifiable.

La caméra utilise le temps réel de chaque image et une intégration analytique de la vitesse lissée ; le lissage à 0 donne une réponse directe. Le parcours F6 est interpolé entre ticks. Le HUD affiche FPS, 1% low, moyenne/p95/p99/max des intervalles d'image, instances, chunks et temps CPU du streaming. F8 ou Trace JSON écrit `stress-frame-timing.json` dans le dossier de lancement (fenêtre glissante de 1024 intervalles maximum). Le menu fige l'échantillonnage de vol ; une reprise, un changement de paramètres ou un changement du mode de stress réinitialise la fenêtre. Un export depuis le menu est refusé si ses réglages diffèrent de ceux mesurés. Le pic CPU streaming couvre le profil courant (et peut inclure son initialisation). Il s'agit des intervalles applicatifs, pas de timestamps de présentation écran ou GPU. Un 0,1% low sur quelques centaines d'images est peu représentatif.

### Recette A/B

Même machine, écran, résolution, altitude, horizon et trajectoire F6. Comparer groupé/par chunk, puis VSync activée/désactivée, lissage direct/60 ms. Laisser chaque scénario parcourir plusieurs frontières ; exporter F8 à la fin de chaque essai et renommer le JSON avant l'essai suivant. Vérifier visuellement le menu, l'arrêt du mouvement, les bords, le changement de distance et le redémarrage avec paramètres enregistrés. Pour la comparaison avant/après, lancer aussi le commit précédent avec les mêmes conditions. Aucune mesure de fluidité réelle n'est déclarée avant cette recette.
