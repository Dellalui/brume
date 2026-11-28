# Modes de monde : limité et infini plat (V1)

Les cartes de campagne existantes restent limitées, sans migration destructive. Le nouveau dialogue de création propose un monde limité (dimensions de 8 à 4096 cases, extension manuelle) ou un monde infini plat. Le type est choisi à la création ; aucune conversion automatique ne supprime ou ne modifie les constructions existantes.

## Représentation
Un monde infini possède le marqueur `worldType: "infinite"`. Son sol vierge est implicite : `chunks: []`, aucun bloc ou chunk préalloué. Les coordonnées valides utilisent temporairement un repère positif de 262144 par 262144 cases, centré sur le point de départ. Le HUD et les destinations de passages affichent les coordonnées relatives à ce point. Ce plafond technique de ±131072 cases n'est pas une infinité mathématique : il préserve la précision des coordonnées et les API existantes de collision, construction et rendu. L'étape ultérieure est un repère flottant avec coordonnées de chunks signées.

## Streaming et sauvegarde
Le streaming de secteurs 16 × 16 existant génère les descripteurs de sol à la demande et les évince hors du voisinage de la caméra. Le rendu de relief, les arbres, les lumières et les objets gardent leur fenêtre locale. Les données modifiées restent en mémoire logique et dans IndexedDB ; seuls leurs maillages sont évincés. Les déplacements ne créent aucune entrée de terrain vierge. Le worker de cheminement reçoit le type de monde. Les opérations par zone, les collisions, le creusement et les passages utilisent le même prédicat de terrain actif.

Les contrôles d'extension, de dimensions et de retrait de chunks sont masqués et bloqués en mode infini. Le bouton de retour au départ replace la caméra MJ. Les mondes restent plats et vides, sans génération d'herbe, de biomes ou de végétation. La sauvegarde reste dans le navigateur.

## Validation
Tests de création, limites, construction lointaine, creusement, sauvegarde et rechargement, passage, worker de cheminement et résidence bornée. La qualité du rendu et la précision GPU à grande distance nécessitent une validation dans le navigateur. Le nombre d'objets persistants et les recherches métier globales peuvent augmenter avec le contenu ; ce prototype ne décharge pas les données modifiées d'IndexedDB à la demande.

## Correctif de précision des surfaces
La projection directe des textures à partir des coordonnées absolues faisait perdre les fractions de texel dès le départ du monde infini. Chaque maillage ou instance utilise désormais un repère local ancré sur un multiple de 100 cases. Cette distance est un nombre entier de répétitions pour les échelles de texture actuelles. Les identifiants de tuiles globaux restent dans le hachage entier, les UV interpolés et leurs dérivées restent petits ; deux rectangles adjacents conservent ainsi la même texture même s'ils ont des ancres différentes. Le brouillard tactique et la grille utilisent aussi un repère local ; le quadrillage s'atténue lorsqu'il devient sous-pixel. Les coordonnées du monde, les sauvegardes, la géométrie et la taille du cache restent inchangées. Le correctif ne constitue pas encore une origine flottante globale pour les autres passes GPU.
