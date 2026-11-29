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
