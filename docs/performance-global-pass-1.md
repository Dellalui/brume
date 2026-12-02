# Global performance pass 1

Based on be7a4bb4540aa6b8d2c638c564709f6b7e02123a. No reduction of selected rendering quality, resolution, visible distance, particle count, reflection mode or damage.

- One reusable object classification pass per frame, followed by model/effect/actor subsets. Labels use the existing resident object order, with the selection first. Do not cache mutable membership by revision alone. The world still needs an O(N) classification pass until all mutation paths support an authoritative incremental spatial index.
- Keep full diagnostics for capture and the periodic HUD; ordinary frames collect only draw counts and phase timings. Include diagnostics preparation in the measured frame CPU time.
- Defer the global sprite protection scan until the texture cache actually exceeds its existing 96 MiB target. Keep the same eviction and protection rules.
- Bound terrain occlusion candidate gathering as well as raster and mesh tests. A truncated proof may draw extra objects, never hide an unproven object.
- Compute impact distances once and upload live instance ranges, retaining visual order and budgets.
- Transmission-only water visibility search stops at the first intersecting surface; no change to framebuffer composition or reflection quality.

Further work: mutation journal and persistent spatial index, delta history/storage, asynchronous basin-local liquids, independent GPU timings for reflections/foliage/shadows, and measured reflection caching. No hardware FPS claim. Run npm test and the WebGL2 browser regression on the same settings.

## Follow-up: stable GPU resources and shadow preparation

- Near and distant orthographic shadow projections rebuild only when their bounds actually change. Tall terrain no longer toggles the same near shadow camera between 90 and 512 every frame. Environmental light parameters are evaluated once for the main light/water setup.
- Preserve the spatial light DataTexture when its dimensions and format are unchanged; upload the new data into the existing texture.
- Offscreen optical lenses do not copy the framebuffer or submit a lens pass. A live but temporarily offscreen lens retains the buffer; inactive lenses still release it.
- Update each water group's world matrix once before examining its children; empty foreground effect groups do not allocate the temporary render-order map.

All selected quality and depth rules remain unchanged. The main mirror render count and full-scene water transmission copy are not reduced by this pass.

## Persistent natural forest index

The production editor explicitly supplies its structural revision contract. Promoted, non-emitting natural trees use persistent spatial bins; ordinary mutable objects are still classified each frame. Region candidates are reused until the region or index changes. Forest-only append revisions install just the new trees; other structural edits rebuild. The exact region predicate and original object order remain authoritative. Unversioned renderer clients still take the safe full-scan path. This is a targeted spatial index, not a claim that every world subsystem is incremental.

## Camera-only persistence during continuous MJ navigation

Keep the existing 300 ms debounce and 1 s maximum delay. Sustained camera-only movement can checkpoint just the persisted map header's camera rather than clone the whole world. Full saves dominate all actual world changes, are required before camera checkpoints, resume at the end of movement, and remain periodic (a successful full checkpoint must be less than 5 s old). A missing header or failed partial save returns to a full save. The existing IndexedDB schema, worker ordering, legacy fallback, undo and page-hide full save are unchanged. This is deliberately a narrow differential path; general world mutations still take complete snapshots until their mutation tracking is authoritative.

## Trace-driven streaming preparation

Reference capture: 1657 frames, 149.9 mean FPS, P95 10.7 ms, P99 30 ms and 106.7 ms worst interval. Worst frame: horizon 56.1 ms (proxy work 46.2 ms), relief 33.7 ms, GPU 9.18 ms. Water reflection intensity zero, V5 terrain, horizon 128, high forest, hierarchical clusters.

- V5 incoming horizon now prepares the exact proxy content key, far tree/column shapes, stable bins and foliage target descriptions cooperatively before committing the region. The current proxy scene stays intact during CPU preparation. Validate map references and revision/region stamp before consuming a completed plan; stale jobs are discarded. Existing synchronous initial/teleport and edit paths remain exact. Final instance reconciliation is still synchronous.
- Prepare detached earth-wall meshes for incoming detailed sectors, one or two sectors per frame, using the worker's exact wall descriptors. Reuse only matching per-direction content signatures at publication; otherwise build the authoritative mesh normally. Old visible terrain is unchanged during preparation. Release unused prepared buffers on cancellation and map replacement.
- Reuse complete natural earth sector lists rather than splitting every world-coordinate string again during relief planning. New counters track proxy-plan slices/commits and prewarmed earth meshes.

Budgets are cooperative soft limits, not hard real-time deadlines. GPU hardware verification and a repeated trace are required to quantify the gains. No change to graphics settings or world semantics.

## Follow-up: movement probes and forest-only checkpoints

Trace exported at 18:29:17Z: 1,733 frames, 144.0 FPS, P95 19.7 ms, P99 29.2 ms, worst 69.3 ms. This export predates the verified previous streaming deployment; it lacks the new preparation counters. Software occlusion rasterized plates on 522 frames and removed zero triangles.

- Back off repeated negative moving-view probes, and track shadow-only negative probes independently. A skipped probe draws normally. Projection/root changes and enable/disable reset the budget; positive proofs remain frame-local.
- In MJ free flight, automatic natural tree promotion may join the existing camera-only checkpoint path. Send only appended objects, changed forest claim records, camera and revisions; atomically compare the persisted map header before writing. A stale header, other edit, replaced array, failed partial request or unconfirmed baseline forces a full save. Full snapshots remain mandatory after quiet periods, periodically during navigation, on ordinary edits and page hide. The database schema is unchanged. General world edits are not yet journaled.
- Include an explicit profile build marker for unversioned/local runs and prefer the executing module's revision over the HTML marker. Include reflection frequency and crop settings in frame context.

No quality setting or visible geometry is reduced. Repeated hardware traces are needed to validate timing and memory behavior.

## Impact-local journal V2

Reference trace b5ae937: 3,364 frames, 146.6 FPS, P95 10.4 ms, P99 44.9 ms, worst 263.8 ms. Five damaging impact frames consumed roughly 208 ms CPU on average; horizon 93.2 ms, water 38.2 ms and damage planning 37.1 ms maxima. The occupancy cache may reject an impact even when the exact semantic mutation is known. Separate these contracts.

- Validate a narrow impact journal against the pre-edit references, revision deltas and deleted IDs independently of the occupancy cache. Fall back on uncertainty. Surviving tree content identities can survive forest append revisions and verified damage to other trees; the distant wood cache uses those identities and real transforms rather than globally invalidating on every edit. Foliage planning receives the same edit proof.
- Only validate tree graphs in the local impact candidate set, not all the distant trees. Keep the same impact ordering, support checks, resistance and removal limits.
- Tree-only changes can retain hydraulic results, and remote terrain edits can use existing dependency/frontier validation even when the occupancy cache cannot patch. New sources, changed banks or ambiguous edits still solve normally.
- Permit exact multi-column impact soil additions in the local occupancy path when all additions are representable by its current grid and no unreported box is replaced. Reuse untouched relief sector plans across automatic forest appends. The ordinary manual edit contract remains unchanged.
- Profile marker impact-local-journal-v2; journal acceptance/rejection counters. No changes to visual quality, damage semantics, or undo history. Damage planning and general hydraulic solves remain synchronous; further worker migration requires a revision-safe snapshot/commit design.

## Snapshot transport and profiling allocations V3

Reference 18:49:49Z: 4,025 frames, 133.8 FPS, P99 51.8 ms, 194.1 ms worst interval; 18 accepted impact journals and one lifetime hydraulic solve. Impact CPU mean about 63 ms; history 15.6 ms peak, diagnostics 87.8 ms peak, heap sampled between 590 MB and 1.85 GB. GC is suspected, not proven.

- Full save semantics remain intact. After an acknowledged worker snapshot, compute an exact structural delta between immutable history snapshots and transmit only changed values; reorder/delete ID-keyed arrays without copying untouched graphs. Worker reconstructs the complete world and uses the existing IndexedDB transaction. Pending, expired or failed baselines trigger full snapshots; camera/forest checkpoint operations invalidate the transport baseline. No schema change. Capture still verifies live fields, so history is not yet a purely mutation-journal-based undo system.
- Reduce unchanged history object allocations, reuse serialized sealed tree graphs and patch the sparse ground edit index after verified impacts. Collect repeated vegetation/liquid statistics once per request. Capture retains every frame and GPU sample, but the graphical panel refreshes at most once per second during active recording (unless explicitly redrawn). Compute phase aggregates once and percentiles from one sort per series. Track profiler recording overhead and delta/full send counters.
- No reduction of world detail or impact behavior. Full saves remain possible, initial captures cost CPU, and further local mesh publication work remains. Repeated hardware traces are needed to verify memory and latency gains.

The natural-tree spatial index also retains its entries for verified impacts that neither remove objects nor cut trees; structural mutations that change tree geometry still rebuild safely. Strict transport capture falls back to the original complete structured-clone worker path for non-plain values.

## Compact save transport V4

Reference trace with horizon 64: 3,129 frames, 163 FPS, P99 28.7 ms, worst 79.6 ms. Full snapshot CPU preparation remains expensive. The previous camera/forest checkpoint implementation unnecessarily discarded the transport baseline. Preserve the acknowledged full snapshot across these partial IndexedDB writes (the transport baseline is not the database state). The next general save sends an exact delta against that same baseline and still reconstructs the entire current world. Loads, unknown codec versions, failed or stale snapshot bases and concurrent snapshot sends retain the conservative full-save fallback.

Encode supported tree graphs in immutable worker snapshots with 34 bytes per node: four exact Float64 components, parent byte and tip/root flags. Cache by graph identity, treat binary values atomically in deltas, and decode on the worker before record assembly. Unrecognized graph layouts stay unchanged. No rounding, procedural regeneration, removal of damaged branches, schema migration or change to public JSON/IndexedDB records. This reduces the transport payload and repeat clones, not the on-disk format. First-time packing and history capture still have a CPU cost. New profiler counters count distinct packed graphs and bytes produced, not actual bus traffic. Hardware timings must be measured in a repeated capture.

## Sparse terrain journal V5

Reference compact-save-wire-v4: 3,150 frames at horizon 64, mean 153.4 FPS, P99 50.8 ms and 142.8 ms worst interval. 21 accepted impact journals, no full snapshot sends in the captured interval, differential preparation still about 17 ms. Historical snapshots still repeatedly walked the sparse voxel/height/ground tables.

- Editor-owned terrain dictionaries now register a narrow exact key journal (blocks, blockHeights, ground). The original live objects remain mutable, and only snapshots are immutable. Placement, deletion, excavation and impact writes mark touched keys. Normal structural invalidations conservatively reset the journal, map/table replacement starts cold, and unsupported records use ordinary history capture. Untouched tables reuse their exact snapshot, while dirty tables copy only their changed columns/values. Undo/redo retains full-world semantics and the existing history limit.
- Snapshot delta calculation can consume the same changed-key lineage, with bounded weak ancestry and a complete comparison fallback. Neither the IndexedDB schema nor compact tree wire format changes. Other object fields and maps still receive exact ordinary capture; this is not yet an all-world mutation tracker.
- Mixed impact occupancy checks now index existing voxel boxes per touched column and added boxes per sector. The dependency tests use the same exact bounds/overlap predicate rather than scanning every addition for every sector. No change to damage, visibility or render quality.
- New counters: historySparseBuilds/Hits/PatchedKeys/Resets/DeltaKeys. Hardware timings remain unverified. Streaming uploads and near-surface mesh publication are still separate bottlenecks.

Software visual occlusion now also tracks a separate zero-triangle-yield budget for normal and shadow passes across projection changes. After repeated misses it draws normally and periodically reprobes (maximum 120 frames between trials); map change and disable/enable reset the budget. This never hides additional geometry and does not change the configured quality. Occupancy cache rejection also resets the sparse history optimization conservatively. The persistence regression exercises the same journal through the compact worker transport.

## Explosion publication and mesh reuse V6

Reference V5 capture: 4,830 frames, 202.7 FPS, P99 14.5 ms, 87.5 ms worst interval, seven destructive transactions. Worst frame combined impact history/cut with near ground/horizon work and WebGL shadows. The old 'audio / secousses' measurement included visual impact construction: it did not isolate sound cost.

- Give the synchronous destructive transaction priority over unrelated background prefetch. Exact impact journals can retain already-submitted terrain chunks when their one-cell halos are unaffected; use a bounded local halo lookup. Defer starting replacement background prefetch until a non-edit frame. Actual damage/collision and visible terrain reconciliation are still immediate.
- Near surface publication retains up to 12 detached prepared sectors, capped at 32 MiB of estimated attribute storage, across retargets. Reuse requires the identical map, sector key and exact content signature; unmatched buffers are disposed on explicit cancellation, owner changes, eviction or teardown. No stale sector becomes visible, and no extra preflight is performed for a reused buffer.
- Recycle up to six ordinary detached explosion mesh bundles with exact preset, detail, shape, color and radius configuration. Reset effect age/state, regenerate per-ID deterministic smoke/fire/debris seeds and dispose expired particle bursts as before. Optical and lightning entries keep their original cleanup. No change to effect quality, duration, counts or damage. Profile visual explosions separately from audio/shake and expose mesh pool/prepared-sector reuse counters.

This targets impact spikes and wasted streaming allocations; it does not yet make the remaining synchronous terrain publication or GPU/shadow submission asynchronous. Actual frame timing and peak heap must be checked on the same hardware.

## V7: local surface buffer publication

V6 saturation reference: 1,078 frames in 6.66 seconds, 23 destructive transactions, P99 46.7 ms, maximum 84.9 ms. The main bottleneck is now ground/relief reconstruction, not VFX or audio. Instead of introducing a temporary lower-quality mesh followed by a second upload, retain the already exact per-chunk greedy rectangles and patch the existing dry-sector instance buffers. Unchanged chunk packs are cached, edited chunks and shifted tails write only necessary attribute ranges; pending ranges survive culled frames. Capacity growth and wet-sector clipping/depth use the authoritative rebuild path. The 64-cell draw batching, exact picking, terrain coverage and shadows are preserved. No change to collision or storage semantics.

Verified impact journals can reuse committed ground descriptors in the same region/context, and dry surface specs retain identity across unchanged chunk entries. Cliff descriptors sample each cell in an 18x18 halo only once, rather than repeated overlapping groundAt calls. Semantic impact proof reaches the relief index independently of the occupancy cache. Replaced visible near meshes detach immediately, but their resource release is bounded to one per non-impact frame, with a 16-entry/32 MiB hard retention cap and synchronous cleanup on teardown/overflow. Existing async streaming remains budgeted; this is the first local publication step, not a new general asynchronous mesher. Wet surfaces and capacity misses remain synchronous, and full hardware validation is still required.
Dry descriptor plans are bounded to 32 entries (water plans are not retained); the buffer headroom never draws unused capacity. Regression tests also cover detached preparation isolation and budgeted disposal, and exact capacity-growth fallback.

## V8: hydraulic frontier and capture backoff

V7 saturation trace: 930 frames in 7.45 s, 31 destructive transactions (4.16/s), P99 70.1 ms, worst 101.9 ms. The three biggest stalls include 38.9–45.7 ms liquid solves. The local ground journal retained 3,299 descriptors and rebuilt 80; five live sector patches and 41 full sector builds; 28 liquid reuses and three solves. There are 31 frames with >30 ms CPU outside measured phases, so GPU timer polling and projectile advancement now receive explicit phase timing. A slow timer poll (>2 ms) causes bounded 8–60 frame capture-only backoff, preserving completed results but reducing GPU sample density. Never modify gameplay to improve profiler numbers.

Maintain an exact geometric prefilter of edited natural reservoir banks, updating only the changed ground keys and their four neighbors on a verified semantic impact. Keep the original ordered seed processing, solid/interval checks, complete flow solver and dependency accounting; ordinary edits rebuild conservatively. Cache blocked intervals and samples within each reservoir solve. Wet near-surface plans can also reuse identity when their exact chunk descriptors, water mask, season and depth-edge data agree; wet mesh publication remains exact and synchronous. Correct the V7 comparison test to compare sectors by key rather than Map insertion order. Regression tests compare complete solver output and dependency sets, test water edge invalidation and simulated blocking GPU driver reads. No physical benchmark is claimed.

## V9: projectile collision locality

V8 saturation: 1,489 frames over 9.48 s, 24 destructive transactions (2.53/s), P95 9.1 ms, P99 49.1 ms and maximum interval 105.5 ms. The liquid solver was reused for all 24 edits (no solve inside this window); 2,562 ground descriptors reused and 54 rebuilt. GPU query polling did not stall. The newly measured projectile phase exceeded 10 ms on 24 frames and peaked at 53.2 ms; no frame had more than 10 ms unexplained CPU. The tests are not equal workload benchmarks.

A verified impact changing no object or tree graph now advances the projectile collider index revision without rebinning the entire forest. Object removal, tree cuts, changed dimensions/group array, arbitrary edits and unknown proof still rebuild. Ray traversal continues to read live terrain and voxels. Frozen natural graph validity is memoized; conservative cached chord bounds reject only disjoint ray segments before exact capsule intersection. Additional counters measure index builds, verified reuses, accumulated index-build CPU time, trace calls, cells and candidate objects. Tests cover live voxel edits, rejection of removed objects and parity against unbounded exact capsule ray entry. Hardware gains remain unmeasured.

## V10: final-column reconciliation

V9 saturation trace: 3,152 frames in 18.86 s; 53 destructive transactions, 167.1 FPS, P95 7.9 ms, P99 49.7 ms, maximum 98.6 ms. The projectile index was retained for every destructive transaction (10,631 traces and no rebuild in the window). The two largest CPU stalls included 33.6–33.9 ms block-occlusion phases and new full occlusion indices. History reset 12 sparse tables on those renderer fallback paths, despite all semantic journals being accepted. Ground and horizon still average 10.52 and 6.29 ms on destruction frames; two hydraulic solves cost up to 17.4 ms. Heap peak approximately 990 MB.

For verified mixed destructive operations, reconcile the final live voxel columns against the previous occlusion boxes rather than requiring each operation to correspond to a surviving unique voxel. This handles multiple blasts adding/removing the same half voxel and implicit overlapping interval replacements. Promote the broad phase once when partial geometry first requires it. Retain the history journal when semantic proof succeeded even if renderer-specific occlusion reuse fails. Unknown edits retain conservative fallbacks. Natural water coverage rechecks only exact modified columns and intersecting placed solids when fixed-elevation, tree-only removal proof matches; otherwise the full scan remains. Horizon terrain signatures advance across exact edits entirely inside the detailed region, provided the far seam is unaffected. Tests cover exact full-index parity, transient and overlapping additions, water clipping parity, and horizon seam invalidation. No graphics settings, damage or physics changed. Actual GPU/CPU improvements require another comparable run.

## V11: exact far clusters, cheaper accounting and live sight reuse

First implementation of the [2 December audit](audits/2026-12-02.md). No change to graphics settings, resolution, horizon, tree density, face topology, collisions, shadows, cloud density or network cadence.

- Keep 128-cell horizon sectors and their greedy rectangles. Groups of at least 1024 faces may be partitioned into four 64-cell anchor bins, each with bounds covering its entire quads. No extra face or duplicate rectangle. The closer 32-cell sector and collision format are unchanged. Cache signatures include the grouping policy. Resident voxel counts are computed only when publication changes.
- Sprite texture residency tracks estimated bytes on insertion/deletion/clear, preserving LRU order and fallback for ordinary Maps. All image dimensions and previous budgets are unchanged.
- The nuclear volume screen rectangle now includes exact near-plane edge intersections instead of always drawing full-screen when one box corner crosses the near plane. Keep a conservative guard and full-screen fallback for singular projections. No change to ray integration, sample count or shape.
- Live server sight reuses the immutable static obstacle arrays (and therefore the existing WeakMap spatial index) between actor-only updates. Recompute actor sight blockers each host snapshot, invalidate static geometry on full snapshots, retain order and all per-player visibility and access checks.
- Add quad parity, texture accounting, projected bounds, live sight tests and enable the packed voxel browser test in PR CI. The browser test compares clustered/unclustered pixels and actual submitted triangles. Actual performance on player hardware is unmeasured.

Still open: detailed worker/publication scheduling, pass-level GPU profiling, water target pooling and shadow invalidation; these require separate measurements and regressions.

## V13 : horizon exact et cache de préparation serveur

Les captures locales du 02/12 (32 et 128 chunks, profil packed-voxel-loading-v12) montrent à 128 chunks 21,04 ms CPU, 4,94 ms GPU, p99 96,7 ms, pic 303,2 ms. Sur les 1043 images de ce segment, 1038 sans changement des compteurs de construction horizon/forêt présentent encore en moyenne 5,30 ms de végétation et 6,48 ms de proxies. Ce ne sont pas des gains mesurés après cette passe.

- Internement exact des longues signatures terrain/région avant composition des clés de végétation/proxies. Comparaison exacte des valeurs de fog/groupes une fois par mise à jour, y compris modifications en place. Identifiants monotones, cache borné, aucune égalité approximative.
- Nouveau endpoint authentifié de préparation des chunks V5, réservé au stockage serveur existant. Un worker Node exécute le même buildNaturalChunk que le navigateur. Les entrées incluent les modifications locales et le halo exact, même si elles ne sont pas encore sauvegardées. Réponse binaire Float64 pour les échantillons, descripteurs de géométrie conservés.
- Cache dérivé terrain-cache.sqlite distinct des données de campagne, borné à 128 Mio de payloads et 2048 entrées (FIFO); clés isolées par projet et version exacte du code serveur. L'API ne permet pas de lire par clé arbitraire ou de modifier une campagne. Les anciennes versions restent évictables. Taille physique du fichier SQLite non garantie par ce budget logique.
- Les workers navigateur utilisent le calcul serveur pour les chunks préparés en streaming lorsque le mode serveur est actif. Timeout, erreur, ancien serveur et file pleine déclenchent un repli local, sans incidence sur l'autorité logique ni la sauvegarde. Pages et mode autonome gardent le calcul local.
- Compteurs chunkServerHits, chunkServerMisses, chunkServerFallbacks dans les captures. Comparer à horizon, caméra et charge identiques. Les premiers calculs horizon complets, la publication GPU, les liquides dynamiques et les explosions ne sont pas encore déportés. Aucun changement de preset ou de qualité. Gain matériel à mesurer, notamment réseau et charge totale si serveur et client partagent le même PC.

## V14 : chargement hybride et canopée distante

Capture V13 réelle : 658 images, 38,35 FPS, CPU 24,68 ms, GPU 14,52 ms, p99 92,1 ms, pic 137,8 ms. Moyenne CPU des phases WebGL/ombres 17,57 ms, visibilité voxel 2,84 ms, streaming 2,03 ms, horizon 0,053 ms. Médiane 16,12 millions de triangles soumis et 3185,5 appels; 40,4 millions de triangles de végétation résidents. 47 hits / 185 misses serveur cumulés, aucun fallback. Cette capture ne mesure pas directement le temps d'ouverture initial.
- Répartir les jobs de chunks entre slots locaux (au moins la moitié, première vague prioritaire) et distants. Timeout distant 400 ms, repli local et cooldown 5 s. Sauvegardes inchangées.
- En vrai navigateur, les grands horizons V5 (64/128 chunks) commencent par un rayon visuel de 256 cellules, adapté à la portée proche. Le worker prépare le rayon demandé en parallèle et publie le plan complet via le mécanisme de staging existant; la distance configurée et la caméra ne changent pas. Le mode sans worker conserve son fallback exact. Le monde proche est utilisable avant la fin du panorama.
- Canopées voxel hybrides sur les grands horizons : bois et constructions exacts; feuillage naturel à distance (512 cellules en Normal, 1024 en Élevé, 384 en Bas, 256 en Extrême) regroupé en cellules visuelles de 2x2x2, limité à l'enveloppe d'origine. Centre de bande stable par secteurs 128. Les layouts collision/projectiles restent strictement exacts. Maximal désactive cette approximation, les petits horizons restent exacts. Il s'agit d'un compromis visuel distant, pas d'une parité de pixels garantie.
- Éviter les essais d'occlusion CPU sans couverture prouvée, contrôler le budget pendant la collecte et laisser le cooldown s'appliquer en mouvement. Aucun résultat de masquage ancien n'est conservé.
- Mesurer de nouveau chargement initial, géométrie soumise, temps CPU/GPU et qualité des canopées distantes. Le cache de génération serveur V13 est invalidé conservativement par le changement de version.

## V15 : publication par paliers et résidence graphique pilotée par la vue

Captures V14 : après le premier aperçu, le coût des grands horizons augmente brutalement. À 128 chunks, 28,38 M de triangles de forêt dans une image de publication, 9 518 lots, 112,1 ms dans WebGL + ombres. Aucun test matériel d'occlusion dans cette capture malgré la compatibilité GPU. Les nouveaux FPS ne sont pas encore mesurés.

- Le rayon demandé demeure inchangé. Le streaming V5 grand horizon passe par 256, 512, 768, 1024, 1536 et 2048 cellules au maximum, selon la cible. Chaque palier conserve l'ancien paysage jusqu'à la disponibilité de son terrain, sa forêt et ses proxies. Même grille de secteurs de surface pour la cible entière; le worker réutilise ses signatures exactes. Les chunks proches déjà lus via SQLite ou préparés localement sont réutilisés entre paliers au lieu de recommencer la préparation.
- Les maillages voxel d'horizon se préparent détachés, en tranches de deux secteurs et budget souple 2 ms, avec préchauffage des attributs des lots admis. Le préchauffage n'exécute qu'un triangle et une instance. Les collisions restent issues des données exactes, indépendantes de la résidence graphique.
- En vue MJ perspective sans reflets décoratifs et sans coupe, les groupes hors frustum élargi restent des descripteurs CPU sans Mesh/attribut GPU. Les groupes qui deviennent potentiellement visibles sont matérialisés avant le rendu; une petite marge précharge quatre groupes par image. Un secteur réellement prouvé masqué par des faces opaques de terrain peut rester non soumis. Pas de masquage supposé à partir d'une simple boîte de montagne. En cas d'incertitude, rendre normalement; les reflets activés et vues non admissibles rétablissent tous les lots. Une rotation très rapide peut encore coûter une publication immédiate.
- Les plaques d'occlusion proviennent directement des secteurs de surface publiés au lieu d'un scan de milliers de maillages de forêt. Le cache matériel d'occlusion a sa propre clé comprenant les transformations et les états de profondeur des objets présents; les cas inconnus, animés ou trop volumineux échouent ouverts. Les miroirs gardent leur invalidation indépendante.
- Le cache SQLite existant concerne les chunks de streaming proches. Les plans lointains restent calculés par les workers navigateur, en paliers; aucune nouvelle table de maillages distants n'est introduite dans cette passe. Les données de campagne et les collisions ne changent pas.
- Nouveaux compteurs : horizonStageRadius, horizonTargetRadius, horizonStageCommits, horizonPackedVoxelDeferredGroups/Faces/Bytes, horizonPackedVoxelStageSectors/Pending, horizonPackedVoxelOccludedSectors/Triangles, horizonPackedVoxelMaterialized. Mesurer aussi la stabilité du paysage en rotation et avec reflets. Aucun nouveau LOD ni baisse de réglages.

## V16 : préparation coopérative et visibilité exacte

Capture V15 du 02/12 : 2889 images à 64 chunks, 104,35 FPS, CPU 8,76 ms, GPU 5,80 ms, p99 58,5 ms et pic 93 ms. Plusieurs images passent 60 à 70 ms en streaming, y compris sans publication. Il faut réduire ces saccades sans changer les réglages.

- Préparation des descripteurs de terrain proche et des plans de surface par générateur coopératif : un chunk ou secteur par slice, 1,5 ms/12 slices par appel. Publication reste atomique. Un changement de révision invalide les brouillons. Le chemin immédiat et le chemin coopératif produisent les mêmes plans.
- Filtrage et classement des sites de végétation voxel préparés en arrière-plan par slices, au lieu de terminer toute la liste en une seule image. Les éditions immédiates continuent à finir exactement et synchroniquement si nécessaire.
- Frustum hiérarchique des secteurs voxel distants, puis boîtes exactes des groupes; réutilise la preuve du relief quand disponible, restaure les masquages en fin de frame. Seule la vue principale MJ perspective sans reflets décoratifs et sans coupe est admissible, parents non alignés, casters et autres passes échouent ouverts. Les groupes déjà traités ne repassent pas dans le filtre logiciel voxel.
- Révision du cache SQLite calculée à partir des dépendances transitives de génération et du format binaire; repli sur tout le runtime si syntaxe de dépendance inconnue. Une migration unique de clé V16 est nécessaire; futures modifications purement graphiques ne refroidissent plus ce cache. Le cache des maillages distants reste à faire.
- Nouveaux compteurs streamSurfaceSlices/streamSurfaceSliceMs, horizonPackedInputSlices/Pending/SliceMs/Discards, horizonPackedVoxelFrustumGroups/Triangles. Les budgets coopératifs ne peuvent pas empêcher une slice indivisible ou une GC de dépasser le temps prévu.
- Aucune baisse de LOD, résolution, ombres ou distance; compression native des transforms GPU reportée à une passe avec tests des shaders et des ombres. Aucun gain matériel mesuré sur V16 avant nouvelle capture.

## V17 : index spatial exact des éditions et réemploi du contenu forestier

Capture V16 64 chunks du 02/12 : 3841 images, 148,34 FPS, CPU 6,03 ms, GPU 4,12 ms, P99 33,6 ms. Les 18 scans de clé d'horizon correspondent tous à des images de 64,6–71,7 ms. Un impact (frame 7006) atteint 283,1 ms, dont sol 148,2 ms, végétation proche 146,5 ms, horizon 67,2 ms et relief 32,3 ms. Les 35 secteurs de végétation proche ont pourtant tous été réutilisés et le nombre de faces n'a pas changé.

- Indexer les éditions de sol et peinture par chunk 16, avec un token exact pour chaque contenu, et interroger les bins plutôt que reparser et trier tout le dictionnaire à chaque déplacement. Les bords de la zone proche et l'horizon partiel appliquent le prédicat d'origine. Le journal d'impact validé ne modifie que les bins concernés; une édition inconnue invalide normalement. Pas de hash de contenu approximatif.
- Garder le tableau de candidats proche si les descripteurs de terrain sont identiques; rendre l'énumération coopérative et réutiliser les entrées forestières exactes même si leur stamp global change. Les vraies suppressions/restaurations de végétation restent immédiates. Aucune modification du modèle de collision.
- Interroger directement les cellules candidates pour détecter les blocages de végétation. Un journal d'impact validé sans voxel lointain affecté conserve les entrées explicites de la couche distante.
- Mesures ajoutées horizonSurfaceIndexBuilds/Patches/Hits/EntriesRead/QueryBins/QueryCells, nearPackedInputExactReuses/CandidateBuilds/CandidateHits et horizonPackedInputJournalHits/ExactReuses. Le premier index et les révisions non journalisées peuvent encore coûter une reconstruction. Les véritables modifications de maillage, la préparation des proxies et les ombres restent à mesurer; aucune promesse de P99 avant capture. Pas de changement de LOD, de qualité, de distance ni de données SQLite.

## V18 : annulation paginée et impacts localisés

Capture V17 du 02/12 : 2912 images à 64 chunks, 114,7 FPS moyens pendant un spam d'impacts, maximum 237,6 ms; frame 4371 : horizon 137,6 ms (dont végétation 96,5 et proxies 41), historique 32,5 ms, occlusion 18,2 ms, relief 16,1 ms. Les effets et les dégâts prennent respectivement 0,2 et 0,3 ms. Ne pas réduire les effets pour traiter ce blocage CPU.

- Historique d'annulation/redo de l'éditeur : instantanés privés de tables clairsemées avec 1024 pages persistantes, copie uniquement des pages touchées et de leur annuaire. Les valeurs et clés restent exactes; ordre d'insertion conservé au matérialisage. Le transport des sauvegardes continue à utiliser les snapshots plats et le protocole de delta existants. Un reset conservateur ou un remplacement de dictionnaire reconstruit les pages. Le premier instantané et le retour effectif par annulation restent plus coûteux; aucun changement du nombre de points d'annulation.
- Proxies distants : conserver l'état en cas de journal d'impact validé, scope identique, aucune suppression/section d'objet, aucun voxel distant changé et élévations exactes inchangées. Les élévations sont aussi incluses dans la clé générale. Les cas non prouvés gardent le chemin intégral.
- Garder l'entrée forestière active et l'entrée explicite active indépendamment des trois plans en préparation, pour éviter de les évincer pendant le streaming.
- Occlusion voxel résidente : un impact vérifié avec ajout latéral hors de la zone proche valide la transaction entière mais ne réconcilie que les colonnes résidentes. Cela évite de jeter l'index proche et permet au chemin de préparation relief existant de recevoir le journal local. Les éditions manuelles et les cas non prouvés gardent l'ancien repli.
- Nouveaux compteurs historyUndoPageBuilds/Hits/PagesCopied/KeysPatched, horizonProxyImpactReuses. Aucun changement de LOD, d'intensité ou de physique d'impact. Mesurer la prochaine capture à conditions comparables; les vrais remeshs, les nouveaux secteurs visibles et les sauvegardes plates peuvent encore provoquer des pointes.

## V19 : frontières hydrauliques exactes et rétention des maillages de relief

Capture V18 du 02/12 : 2257 images à 64 chunks demandés (48 atteints), 94,81 FPS, P99 54,9 ms, pic 707,8 ms. Frame 4009 : flux liquides 297,8 ms, streaming 106,2 ms, sol 90,9 ms, index relief 73,5 ms, horizon 47,4 ms; rejet de journal. GPU 13,51 ms, historique 0,6 ms. Ne pas traiter une saturation CPU comme un problème de qualité graphique.

- La frontière hydraulique conserve les valeurs exactes de hauteur et la liste des candidats. Un journal validé modifie seulement les colonnes touchées et leur halo; un journal rejeté compare les valeurs de toute la table, mais ne rééchantillonne que les modifications réelles. Un changement du générateur ou de la géométrie invalide la frontière. Les données de hauteur et de tête d'eau sont obtenues directement sans créer de descripteurs de peinture/biome; scan initial groupé spatialement. Aucun changement de la propagation, des limites, de l'immersion ou de la publication immédiate du résultat hydraulique.
- Cache LRU des meshes de parois naturelles détachés, 16 Mio estimés (matrices, couleurs, caractères de signature) et 512 entrées maximum, par carte. Les préparations survivent aux annulations du streaming; les meshes ordinaires quittant la fenêtre peuvent être parqués. Publication uniquement sur signature complète identique, ombres invalidées comme avant, overlays de coupe non parqués. Aucune géométrie approximative.
- Éclairage : si une analyse complète a établi l'absence de tout voxel émissif, y compris caché ou enterré, un journal vérifié inspecte seulement les colonnes voxel modifiées. Toute introduction de matériau émissif ou modification non prouvée restaure le chemin complet. Les sources visibles, leur exposition et la vision restent exactes.
- Compteurs liquidFrontierDiffScans/Reads/Changes, earthMeshCacheEntries/Bytes/Hits/Reuses/Evictions/Misses, earthMeshesParked, emitterFullScans/EmptyReuses/JournalColumns. Les vrais solves hydrauliques, reconstructions complètes, préparations de sauvegarde et regroupement GPU restent des chantiers séparés. Pas de baisse de LOD ni de résolution. Mesure matérielle à faire.
