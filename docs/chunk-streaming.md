# Chunk transition performance

The high-refresh target is native display frequency, without reducing visible quality. Camera turns previously invalidated occlusion and relief whenever the region's sector key changed, even for empty sectors. A sparse CPU-only sector index now prepares block/ground references on edit, scopes occlusion to occupied sectors, and includes actual liquid and ground selection in the geometry key. Offscreen relief batches are detached and retained within bounded instance/batch budgets. Ground descriptors for nearby inactive sectors are prepared in small idle slices where supported, never forcing an idle callback timeout. No additional GPU draw calls are issued for parked meshes.

The first visit to an uncached dense sector can still cause synchronous geometry creation and GPU upload. This is not a full worker-driven voxel mesher or a visual LOD system. Measure frame time p95 and worst interval while rotating and crossing sectors at unchanged settings. Exposed diagnostics: terrainPreloads, reliefBuilds, occlusionBuilds, parkedReliefBatches.
## Rotation stability

Resident geometry now uses the configured far radius in all directions, with a four-cell boundary hysteresis and guard band. The legacy cone is no longer used for streaming; Three.js still frustum-culls the camera view, and the visibility shader is unchanged. This trades some additional resident geometry (and potentially initial loading cost) for no sector rebuild on pure rotation. Liquid meshes are retained while their actual selection and source result are unchanged. Instance picking rejects nonintersecting chunk bounds before building a cold acceleration index. The HUD reports the largest measured CPU phase over the rolling window; WebGL submission time is not a GPU timer.

## Translation and local occlusion

A measured 55.2 ms occlusion spike on chunk translation motivated an exact sector cache. Build the sparse world occlusion index once per geometry revision, slice and view mode; retain up to four residency variants per occupied sector. A conservative one-cell halo plus spatially indexed placed-block footprints tracks which neighbors can change occlusion. Unchanged interior sectors reuse their results, and reentering a cached region does not rerun face coverage tests. The renderer retains the existing region-relative face rules and still includes only active occluders. The first world index build after geometry edits remains synchronous; a first visit to a dense sector can still cost time, and merging results and relief planning still run on region changes. Counters: occlusionIndexBuilds, occlusionChunkBuilds, occlusionChunkHits. No GPU quality or frame-rate cap is changed.
## V34 — Directional rendering without directional world mutation

Retain the stable omnidirectional near working set and existing forward-first chunk waves. Organic distant vegetation uses fixed spatial batches, existing distance tiers and per-camera frustum culling. The medium 512-cell horizon starts at 256 cells then expands asynchronously to the exact selected radius (the large-horizon path already existed). Remote portal preloading outside the visible frustum is restricted to 16 cells, except explicit crossing/route/approach priority within the existing 64-cell limit. This changes presentation work only, not traversal, collision, permission or network authority. No arbitrary cone-based simulation culling. Full selective simulation scheduling, predictive GPU publication and long-session measurements remain open.

## V36 — publication initiale organique

Une prévisualisation de portail V5 organique utilise un horizon exact de 64 cases et la région proche existante. Au franchissement la promotion conserve la région et le GPU prêt, puis le scheduler étend l'horizon local demandé. En arrivée froide, le contrôle du sol proche exige des chunks effectivement publiés, une région valide autour de la sortie, le relief sans travail de publication restant et une première image de la bonne carte. Le détail de végétation distante ne bloque plus ce contrôle organique. Aucun changement de collision ou d'autorité, aucune conversion des anciennes cartes. Le scheduler global de simulation et le découpage plus fin de toutes les publications restent à réaliser.

## Nexus 01 (expérience isolée)

Cache CPU exact des résultats worker de chunks V5 partagé entre les cores principaux et portails, opt-in stress uniquement. Identité du payload complet, LRU borné, clones et publication existante. Aucune modification du générateur ou des collisions. [Contrat et mesures](nexus.md).

**Nexus 02 (expérience en validation)** : échantillons exacts compactés, lease privé pour l'installation, fusion des demandes en cours et éviction pondérée par coût/fréquence/taille/âge. Le cache reste limité au stress lab. Tests de parité et reprise sur échec ajoutés. Mesures A/B, stabilité longue et architecture globale encore à vérifier. Voir [Nexus]( nexus.md).

**Nexus 03 (expérimental)** : pages d'échantillons naturels partagées entre variantes d'édition d'un chunk, préalimentation exacte du worker et lecture de lease résolue une fois par installation. Mesurer les transferts ajoutés et la rentabilité. Le partage des halos entre chunks, le scheduler global et les ressources GPU restent ouverts.

**Nexus 04 (expérimental)** : budget CPU coopératif avant préparation optionnelle d'un portail, estimations mesurées et vieillissement borné ; les traversées urgentes restent prioritaires. Ne pas assimiler cette heuristique au scheduler global ni à la suppression des appels GPU bloquants. Validation A/B requise.
