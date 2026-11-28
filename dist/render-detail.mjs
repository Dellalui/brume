// Local graphics settings, shared by every distance-based detail selector.
// "max" disables automatic distance reduction, not explicit per-object LOD
// or the map's configured render distance.
export const LOD_LEVELS=['0.5','1','1.5','2','3','max'];
export function normalizeLOD(value){return LOD_LEVELS.includes(value)?value:'1'}
export function lodDistance(distance,level='1'){
 const mode=normalizeLOD(level);
 return mode==='max'?0:Math.max(0,Number(distance)||0)/Number(mode);
}
export function normalizeTreePreview(value){return value==='full'?'full':'light'}
