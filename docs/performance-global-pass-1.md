# Global performance pass 1

Based on be7a4bb4540aa6b8d2c638c564709f6b7e02123a. No reduction of selected rendering quality, resolution, visible distance, particle count, reflection mode or damage.

- One reusable object classification pass per frame, followed by model/effect/actor subsets. Labels use the existing resident object order, with the selection first. Do not cache mutable membership by revision alone. The world still needs an O(N) classification pass until all mutation paths support an authoritative incremental spatial index.
- Keep full diagnostics for capture and the periodic HUD; ordinary frames collect only draw counts and phase timings. Include diagnostics preparation in the measured frame CPU time.
- Defer the global sprite protection scan until the texture cache actually exceeds its existing 96 MiB target. Keep the same eviction and protection rules.
- Bound terrain occlusion candidate gathering as well as raster and mesh tests. A truncated proof may draw extra objects, never hide an unproven object.
- Compute impact distances once and upload live instance ranges, retaining visual order and budgets.
- Transmission-only water visibility search stops at the first intersecting surface; no change to framebuffer composition or reflection quality.

Further work: mutation journal and persistent spatial index, delta history/storage, asynchronous basin-local liquids, independent GPU timings for reflections/foliage/shadows, and measured reflection caching. No hardware FPS claim. Run npm test and the WebGL2 browser regression on the same settings.
