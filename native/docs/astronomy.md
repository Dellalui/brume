# V0.3.0 — système planétaire simplifié

## Périmètre validé

Branche rust-native-no-merge uniquement. Les trois tailles R32, R64, R128 et la prairie restent disponibles. Soleil et Lune sont des sphères décoratives, non visitables : pas de relief, cratères, déformation, destruction ni gravité propre. Le Soleil est fixe dans le référentiel inertiel simplifié et fournit une vraie lumière directionnelle Bevy ; la Lune orbite et réfléchit cette lumière, sans émettre de lumière nocturne. Pas d'orbite annuelle, d'éclipses, de marées, de simulation N-corps ou d'ombres portées. La texture Grass004 et les facettes sont conservées.

Le preset Terre 1:1 signifie **rotation, inclinaison et aplatissement**, pas rayon terrestre ni distances physiques de voyage. La rotation sidérale de référence est 86164,0905 s (~23 h 56 min 4 s), inclinaison 23,44°, aplatissement 1/298,257223563 (~0,3353 %). La Lune suit une orbite circulaire de période 27,3217 jours et de distance de référence 60,3 rayons équatoriaux. Les tailles apparentes sont calculées à partir de ces rapports, avec compression des distances graphiques et limite de taille proche de la Lune. Le Soleil a un rayon angulaire de 0,00465 rad (~0,266°) et n'est pas déformé. Comme la révolution annuelle n'est pas simulée, le cycle d'éclairage solaire suit ici la durée sidérale et non exactement les 24 heures solaires réelles.

Références : [NASA Earth Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html), [Moon Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html), [Sun Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html). Aplatissement de référence WGS84.

## Commandes

F1 / Échap → Astronomie. Rotation 0/25/50/100/200/300/500 % ; vitesse du temps x1/x10/x60/x600/x3600/x21600/x86400 ; pause ; inclinaison 0–90° ; facteur d'aplatissement x0–x10 ; intensité solaire 0–200 % ; visibilité indépendante Soleil et Lune. Terre 1:1 restaure seulement les préférences astronomiques. Enregistrer utilise le fichier de préférences existant, compatible avec les anciennes clés. Le temps simulé n'est pas une sauvegarde de campagne. Accélérer le temps ne change ni la vitesse de vol ni la déformation.

Exemple : temps x3600 donne environ 24 secondes réelles par rotation terrestre. x86400 donne environ une seconde. Le menu et la perte de focus suspendent aussi l'horloge. Le disque solaire peut être masqué sans éteindre la lumière. Une modification de la forme est appliquée une seule fois à la reprise : annulation du maillage précédent, reconstruction progressive et retour au point de départ. La phase céleste est conservée lors d'un changement de forme ; les changements de carte explicites la remettent à zéro. Départ à 30° de latitude pour pouvoir observer le cycle jour/nuit.

## Géométrie et éclairage

La grille reste cartésienne XYZ à pas unitaire, avec chunks 16³. Rayon équatorial R, rayon polaire b = R(1-f). Champ signé R² + 0,5 - x² - z² - (y/(1-f))². Le paramètre f vaut approximativement f_Terre × (vitesse rotation relative)² × facteur artistique ; plafonné à 0,15 pour l'expérience. C'est une approximation illustratrice, pas une solution d'équilibre hydrostatique. Les mêmes fonctions de densité classent l'octree et coupent les cellules de surface. Aucun étirement de Transform sur le terrain.

Le vol maintient une altitude radiale relative à l'ellipsoïde, et la gravité reste centrale avec amplitude approximée à partir du rayon local. Pas de gravité centrifuge, géodésie ou collisions par facette. La caméra continue à être orientée radialement. Le repère du corps est immobile pour le rendu : la phase inverse oriente la lumière et les astres, équivalente à une rotation de la planète vue depuis un observateur attaché à elle. Un seul matériau partagé reçoit les uniformes de direction et d'intensité ; pas de remaillage à chaque image. La normale ellipsoïdale donne le terminateur jour/nuit, avec une composante de normale de facette. Couleur de ciel simple selon altitude et hauteur solaire, pas de diffusion atmosphérique. Le Soleil et la Lune réutilisent un maillage sphérique, la Lune est éclairée par la DirectionalLight. Distance de rendu compressée autour de la caméra ; le disque n'est pas un corps physique. En espace très lointain, la précision f32 reste limitée.

## Recette de validation

- Tests purs : phase sidérale, orbite, arrêt/accélération, continuité lors d'un changement de vitesse, aplatissement, préférences, surface fermée sphérique et oblate, maintien d'altitude, chute et invariants existants. La CI CPU exécute 7 scénarios d'une heure simulée : trois sphères historiques, trois planètes au facteur terrestre, une planète R64 à 15 % d'aplatissement.
- Test graphique : `cargo run --release --bin brume-native -- --planet-smoke` ; deux captures GPU jour/nuit de la même vue, mesure de présence du terrain et diminution de luminance nocturne. Les fichiers sont exportés par la CI graphique. Ne certifie pas l'aspect de chaque astre ni la fluidité réelle.
- Vérification manuelle : R64, preset Terre, x3600, attendre un jour complet, vérifier le passage continu de la lumière, les phases de la Lune, masquer les astres, réduire l'intensité, mettre en pause. Tester la forme à 300 % de rotation et facteur x1–x3, puis revenir à Terre 1:1 ; vérifier la fermeture de surface, le tour des pôles et le retour à la prairie. F6 et F8 pour les trajectoires et traces. Mesurer les temps d'image et la mémoire sur matériel identique ; pas de seuil FPS CI arbitraire.

Contrôle indépendant R16 : surface fermée dans les trois variantes sphérique/terrestre/15 %. Triangles respectifs : 28632/28608/25952. Ces comptages sont issus du calcul JavaScript de référence exécuté pendant l'intervention, non de l'exécution Rust.
