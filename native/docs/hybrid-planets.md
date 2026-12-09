# Prototype V0.2.0 — voxel hybride

## Contrat et géométrie

Une planète expérimentale est un corps fini, identifié par le préréglage R32, R64 ou R128. Les cellules XYZ ont un pas constant de 1 unité, les chunks ont 16³ cellules. Une cellule n'est pas une portion de couche sphérique. Les échantillons de la grille entière sont solides si x²+y²+z² <= R². Les régions solides sont représentées implicitement ; l'extérieur est vide. Un octree de classification compare les distances minimale et maximale d'une boîte au centre. Les noeuds uniformes sont écartés ; les noeuds frontière descendent jusqu'à 16³ cellules. La racine englobe également de l'air autour du corps.

Dans les cellules mixtes, six tétraèdres cohérents se partagent les mêmes diagonales de faces. Les arêtes qui traversent la limite sont coupées à leur milieu. Les triangles sont orientés vers l'extérieur avec des normales plates et une teinte directionnelle. Cette méthode conserve des coupes déterministes et une esthétique anguleuse ; elle ne prétend pas encore définir le catalogue final de blocs partiels constructibles. Grass004 et les mipmaps existantes sont réutilisées. Les UV dominantes sont calculées en coordonnées du corps ; leur changement d'axe peut produire des coutures visuelles, indépendamment de la fermeture géométrique.

## Navigation

La position caméra reste en f64 dans le repère du corps ; la verticale est le vecteur radial normalisé et l'orientation tangente est transportée autour de la sphère. Le vol horizontal suit une trajectoire courbe à altitude constante, le vol vertical change le rayon. G bascule vers une accélération radiale. A l'extérieur, g = 9,81 (R/r)² ; à l'intérieur, champ de référence d'une sphère de densité uniforme g = 9,81 r/R, nul au centre. Le modèle de gravité intérieur est une convention de test, pas une simulation de composition planétaire. L'enveloppe R+3,5 interdit de pénétrer dans la matière tant que les collisions ne sont pas portées. Aucun plafond de vol, aucune frontière carrée. La précision des très grandes altitudes reste à traiter ; les petites planètes utilisent des coordonnées de rendu locales au corps en f32 et une projection dont le plan lointain est borné.

## Ressources et charge

Un seul worker persistant, résultat borné à deux messages en attente. Un changement de carte déconnecte le résultat précédent, supprime les anciennes entités et coalesce les commandes obsolètes. Les maillages sont produits par chunk et installés progressivement sur le thread principal. Les handles sont détenus par les entités ; leur destruction permet à Bevy de libérer les ressources. Aucun maillage du centre ou du vide. Après génération, toute la surface de cette petite planète demeure résidente ; la consommation totale n'est donc pas indépendante du rayon. Le budget 1/2/4/6/8 installations par image est un plafond de nombre, pas une garantie de durée.

| Rayon | Chunks frontière | Triangles | Données sommets brutes (Mio) |
|---:|---:|---:|---:|
| 32 | 80 | 115368 | 15,8 |
| 64 | 296 | 461520 | 63,4 |
| 128 | 1184 | 1846704 | 253,6 |

Comptages de référence obtenus par un calcul indépendant exécuté en JavaScript. Les 48 octets par sommet (position, normale, UV, couleur) et 3 sommets non indexés par triangle donnent une taille de données théorique ; elle n'est pas une mesure de RAM ou VRAM. Le stress CPU Rust vérifie les comptes sur les trois tailles. LOD, déduplication des sommets et fusion des facettes coplanaires sont les pistes suivantes ; ne pas charger une planète géante à cette résolution intégrale.

## Recette de validation

1. Lancer `cargo test --no-default-features` et `cargo test --release --bin brume-native` ; le premier contient le contrôle de surface fermée R16 (28632 triangles attendus et exactement deux usages de chaque arête). Le second vérifie notamment l'annulation d'un worker et la sélection de carte.
2. Exécuter `cargo run --release --no-default-features --bin stress-planet -- 64 216000 stress-planet-64.json`, puis R32 et R128. 216000 ticks = une heure simulée. La génération n'est pas un test graphique.
3. Lancer la carte par défaut R64. Attendre la fin visible du chargement, faire le tour en volant, passer les deux pôles, regarder vers le centre, monter en espace, tester G à différentes altitudes. Vérifier qu'aucune limite carrée ni rotation brutale n'apparaît et que l'herbe conserve son échelle.
4. F6 : trajectoire orbitale continue reproductible avec altitude variable. Tester les cinq budgets et les trois cartes, comparer à paramètres et matériel équivalents, exporter F8. Mesurer mémoire totale et GPU séparément, ne pas utiliser la taille des sommets comme proxy.
5. Passer rapidement entre les quatre cartes via F2, y compris pendant une génération. Contrôler absence d'entités obsolètes, retour de la prairie, ressources libérées et comportement du menu. Comparer les compteurs après plusieurs cycles et sessions longues.
6. Revoir visuellement les jointures de chunks et les UV ; normales à facettes intentionnelles. Les collisions, la sauvegarde, les permissions et le multijoueur ne sont pas concernés par ce prototype sans édition.

## Étape suivante

Conserver la grille XYZ stable. Introduire l'indexation des sommets et la fusion locale, puis un vrai LOD octree avec raccords sans fentes, horizon/frustum culling et chargement borné avant d'augmenter fortement le rayon. Définir les formes de blocs partiels et leurs collisions avant la construction/destruction. Les références globaux i64/i128 et la migration des données restent des chantiers séparés.

## Révision V0.2.1 — facettes mieux positionnées

Les bandes concentriques et damiers observés dans V0.2.0 proviennent vraisemblablement du maillage à mi-arête et de la sélection discontinue de la projection UV et des normales de chaque facette. V0.2.1 conserve la topologie, les chunks et les cellules, mais utilise le champ signé R² + 0,5 - x² - y² - z². La coupe est obtenue par interpolation du champ (85 %) et milieu (15 %) ; la marge demi-entière conserve exactement les classifications précédentes sans sommet de densité nulle. L'ordre des extrémités est canonique. Les normales de géométrie restent plates ; le matériau triplanaire pondère les projections avec les composantes radiales à la puissance quatre et mélange la normale radiale avec 22 % de normale de facette pour la lumière. Pas de lissage volumétrique, pas de rétrécissement des cellules. La projection est en repère du corps actuel ; un futur changement d'origine de rendu devra transmettre explicitement ce repère au shader.

La référence de triangles et le test de fermeture restent en place, le test d'arêtes compare maintenant des positions quantifiées de manière fine et le test de régression compare l'erreur quadratique radiale des coupes interpolées aux anciennes coupes. Le matériau n'est pas appliqué à la prairie. Les trois échantillonnages peuvent augmenter le coût GPU ; vérifier le rendu réel, la compilation du pipeline WGSL et le frame pacing avant de valider la correction. La V0.2.0 demeure accessible par son commit pour la comparaison A/B.

Contrôle indépendant exécuté sur R16 (calcul JavaScript, conversions locales f32 et arêtes quantifiées au 1/100000) : 28632 triangles, zéro arête ouverte, écart radial maximal 0,123 unité, rapport des erreurs quadratiques cumulées interpolation/milieu = 0,0244 (erreur RMS réduite d'environ 84,4 %). Ce résultat est purement géométrique. Le nouveau smoke graphique logiciel vérifie la présence d'une surface d'herbe rendue et exporte une capture ; les comparaisons visuelles sur le PC de référence restent indispensables.

## V0.3.0

Le champ de densité peut désormais être oblate, sans déformation des cellules. Le contrat de génération et l'éclairage céleste sont décrits dans [astronomie](astronomy.md). Les comptes historiques restent des références pour f=0 seulement ; ne pas les présenter comme les comptes du preset Terre. Le LOD reste à implémenter.
