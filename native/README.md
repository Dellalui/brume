# Brume Rust natif — prairie et planètes hybrides

Branche exclusive `rust-native-no-merge`. Ne jamais fusionner vers main.
Référence Web : `1970e8cdfda0a1621ae47ebb533f3d3e0a871cb3`. Les sources Web restent intactes.

## Lancer

Depuis une copie complète de cette branche, installer Rust stable (et le compilateur/linker C de la plateforme si nécessaire). Windows : ouvrir `native/LANCER.cmd`. Linux : `sh native/lancer.sh` (les bibliothèques système X11, Vulkan et un linker sont nécessaires selon la distribution). Depuis `native/` : `cargo run --release --bin brume-native`. Le premier build télécharge les dépendances. Une fenêtre native s'ouvre, sans serveur ni navigateur. V0.2.0 démarre sur la planète de rayon 64 ; F2 ou le menu permettent de sélectionner la prairie ou une autre planète. Utiliser `-- --prairie` pour retrouver directement la carte plate. Pour mesurer sans synchronisation verticale, ajouter `-- --uncapped`.

## Carte prairie (conservée)

Terrain plat à Y=0, caméra volante seule, chunks X/Z de 16×16, enveloppe horizontale de 262144×262144 cellules comme `dist/chunk-index.mjs`, origine logique centrale. Rien à poser, détruire ou sauvegarder. Pas d'entités, de végétation 3D, d'eau, de combat, de réseau ni d'interface d'édition à ce stade. Aucune campagne Web n'est ouverte ou modifiée.

La photo d'herbe est **exactement le JPEG Grass004** de `dist/assets/materials/grass.jpg` (ambientCG, CC0, provenance dans le SOURCES.md d'origine). Elle est embarquée dans le binaire, avec mipmaps et anisotropie 4. Le mélange stochastique de Brume Web n'est pas encore porté. La répétition est de 0,5 par unité plutôt que 0,52 pour garantir une phase UV commune à chaque bord de chunk en utilisant un seul maillage. Le rendu est provisoirement non éclairé avec brouillard de distance, pas une parité visuelle certifiée.

## Commandes

- ZQSD / WASD : vol horizontal ; Espace : monter ; Ctrl : descendre ; Maj : vitesse.
- Clic droit maintenu + souris, ou flèches : orientation.
- PageUp/PageDown : cinq horizons (rayons 4, 8, 12, 16, 24 chunks, soit 81, 289, 625, 1089, 2401 chunks maximum).
- F5 : retour au départ ; F6 : vol automatique reproductible ; F1 / Échap : paramètres ; F8 : export de trace.

## Orientation architecturale : planètes

La création de planètes est une exigence de conception de Brume Rust. La V0.2.0 expérimente le voxel hybride à grille cartésienne fixe, validé par le créateur à la place du cube-sphère. Voir le [contrat spatial](docs/spatial-architecture.md) et le [prototype planétaire](docs/hybrid-planets.md). La version Web et ses sauvegardes sont inchangées.

## Architecture et performances

Bevy 0.15.3, rendu natif wgpu ; le noyau logique ne dépend pas de Bevy. Le mode groupé (par défaut depuis V0.1.1) fusionne la couverture uniforme en un rectangle de quatre sommets et deux triangles. Le mode historique utilise un maillage partagé et un matériau pour toutes les instances de chunks, réutilisées aux franchissements. Uniquement les différences de couverture sont appliquées. Les positions globales sont calculées en f64, l'origine de rendu se recale avec une hystérésis de 32 chunks afin de conserver la précision GPU. L'horizon se fond dans le ciel. Pas de génération volumétrique, ni de cache de données vierges inutile. Le HUD compte les triangles résidents, pas les draw calls GPU.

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

## V0.2.0 — trois planètes expérimentales

F2 fait défiler les quatre cartes (prairie, R32, R64, R128). Le menu Paramètres propose les mêmes choix. Les options de lancement `--planet32`, `--planet64`, `--planet128`, `--prairie` sont facultatives. Les trois planètes ont une surface d'herbe à facettes et la même topologie, à des tailles différentes. Elles ne sont pas trois systèmes de blocs concurrents.

- Grille cubique cartésienne de pas 1, chunks logiques 16×16×16, coordonnées signées locales au corps. Matière implicite à l'intérieur du rayon fini. Les coupes des cellules de surface donnent des facettes à mi-arête et des normales plates.
- Octree de classification : ignore les noeuds uniformément pleins ou vides, descend aux chunks frontière. Un worker CPU persistant génère les maillages avec canal borné ; la carte précédente est déchargée et son travail restant annulé. Pas de génération de terrain dans l'espace.
- Vol tangent avec transport de l'orientation autour du corps ; Espace/Ctrl modifient l'altitude radiale. G active la chute libre sous gravité radiale (9,81 u/s² au rayon nominal), une commande verticale revient au vol assisté. Pas de frontière carrée ni de plafond de vol imposé. Le champ intérieur est défini mais l'entrée dans la matière est bloquée par une enveloppe conservatrice (rayon + 3,5 unités), pas des collisions par facette.
- F5 réinitialise la caméra ; F6 lance une trajectoire continue autour du corps avec variation d'altitude une fois le chargement terminé. F8 écrit `stress-planet-frame-timing.json`. Le déplacement est suspendu pendant le chargement initial pour ne pas traverser un sol partiellement présent.
- Le réglage Horizon / charge planète conserve les cinq rayons de streaming de la prairie ; sur planète, il règle le budget maximum de 1/2/4/6/8 chunks installés par image, avec arrêt après environ 2 ms de travail d'installation mesuré (la dernière installation et les coûts GPU/ECS différés peuvent dépasser ce seuil). Le rendu groupé/par chunk est un réglage de la prairie uniquement.

Le prototype conserve tous les maillages de surface des petites planètes après chargement. L'octree est une accélération de la classification, pas encore un LOD adaptatif ni un streaming de surface à grande échelle. Le coût augmente avec le rayon. Ne pas généraliser cette approche à une planète de taille terrestre. Les UV sont projetées selon l'axe dominant de la facette, des coutures de projection restent possibles ; le ciel est spatial, sans atmosphère. Aucun relief procédural, aucune édition, aucune exploration souterraine, aucune nouvelle sauvegarde ou simulation d'objets.

```sh
cargo test --no-default-features
cargo test --release --bin brume-native
cargo run --release --no-default-features --bin stress-planet -- 64 216000 stress-planet-64.json
```

Le stress CPU construit les maillages un par un et vérifie une heure simulée de vol orbital et de commandes alternées. La CI le lance sur R32, R64 et R128 ; les mesures GPU, RAM, fluidité et coutures visuelles restent à effectuer sur le PC de référence.

## V0.2.1 — correction des bandes artificielles

La géométrie reste une grille XYZ de pas unitaire, avec surface anguleuse et triangles plats. Les points de coupe sont interpolés à 85 % selon le champ de densité signé et à 15 % vers le milieu d'arête ; les classifications et le nombre de triangles restent identiques. Les textures planétaires utilisent un matériau WGSL embarqué, à projection triplanaire continue pondérée par la direction radiale. L'éclairage mélange normale radiale et 22 % de normale géométrique : réduire les bandes de contraste tout en gardant un aspect à facettes. Les paramètres, les trois planètes, la prairie et le vol ne changent pas. Comparer à V0.2.0 (f66ca10) sur R64, même altitude et orientation, y compris les diagonales et les pôles ; refaire une trace F8. Ce changement n'est pas une optimisation de LOD ni une promesse de FPS supplémentaires : le matériau effectue trois lectures de texture. Le shader est intégré au binaire ; aucun fichier externe à fournir au lancement.

Test graphique automatisé : `cargo run --release --bin brume-native -- --planet-smoke`. Une petite planète R32 est rendue avec le vrai pipeline GPU, après chargement et 90 images ; la capture de fenêtre doit contenir au moins 15 % de pixels de couleur herbe dans la zone basse centrale. Capture JPEG et couverture sont produites ; arrêt automatique. Ce test détecte une surface absente ou un shader cassé, pas les coutures visuelles ni la qualité esthétique. Le workflow Rust native graphics smoke lance cette recette sur Vulkan logiciel / Xvfb, distinct de la CI CPU/Windows.

## V0.3.0 — Soleil, Lune et rotation

F1 / Échap → **Astronomie**. Soleil rond et éclairant, Lune lisse en orbite sans cratère ni lumière propre, jour/nuit, rotation physique de référence, pause et accélération du temps. Le bouton **Terre 1:1** restaure rotation sidérale (23 h 56 min 4 s), inclinaison 23,44° et aplatissement 0,3353 %. Les rayons R32/R64/R128 restent des prototypes ; les disques ont une taille angulaire de référence, mais leurs distances de rendu sont compressées. Temps x3600 pour observer une rotation en environ 24 s. Le temps n'affecte pas le déplacement ni la forme. Un changement de vitesse physique de rotation ou de facteur d'aplatissement déclenche la reconstruction de la surface à la reprise, avec retour caméra au départ. Voir [architecture astronomique](docs/astronomy.md) pour les limites et la recette. F8 exporte aussi les paramètres astronomiques. Les ombres, éclipses, relief lunaire, atmosphère physique et navigation vers les astres ne font pas partie de cette version.

## V0.3.1 — rotation réelle et espace cohérent

Le Soleil et la Lune sont des sphères de tailles et distances proportionnelles aux références astronomiques, indépendantes de la caméra. La Terre a une rotation appliquée à son parent de rendu et une orbite annuelle ; la Lune possède sa propre orbite. Les coordonnées logiques restent dans le repère du corps ; les textures tournent avec le terrain. En altitude, H (au-dessus de R/4) passe en repère spatial non tournant centré sur la Terre ; descendre sous R/5 rattache la caméra au sol. F1 → Astronomie → Atmosphère : coque optionnelle 100 km à l'échelle de référence, désactivée par défaut. Plus de ciel bleu uniforme dans le vide. Terre 1:1 conserve les ratios astronomiques mais pas le rayon voxel métrique : un véritable terrain terrestre nécessite le LOD. Voir [référentiels et limites](docs/astronomy.md).

Le bouton astronomique s'appelle désormais **Ref. Terre** : les proportions et les périodes sont des références terrestres, pas une promesse de terrain métrique 1:1.

## V0.3.2 — étoile lumineuse et Lune synchrone

Le disque solaire utilise un matériau émissif HDR avec assombrissement du limbe ; un halo additif de rayon maximal cinq rayons solaires suit la position réelle de l'étoile et reste soumis à la profondeur. Bloom léger optionnel (F1 → Astronomie → Éclat solaire), actif seulement sur les cartes planétaires. Aucun changement des rayons, distances, orbites ou relief. La Lune lisse est éclairée directement par le Soleil et son axe local +Z pointe en permanence vers la Terre ; elle présente la même face, sans dépendre de la rotation terrestre. La lumière cendrée et la faible contribution lunaire au terrain nocturne dépendent de la phase et de l'intensité solaire ; ce sont des approximations visuelles, pas une simulation photométrique. Aucun projecteur ou source autonome n'est ajouté à la Lune. Masquer un astre ne modifie pas son éclairage. F8 exporte la phase et le gain de lumière réfléchie. Voir [astronomie](docs/astronomy.md).
