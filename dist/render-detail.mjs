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

// Independent local quality of the distant vegetation layer. Off hides
// remote proxies, not real nearby trees, gameplay or the terrain horizon.
export const FOREST_LOD_LEVELS=['off','extreme','low','normal','high'];
export function normalizeForestLOD(value){return FOREST_LOD_LEVELS.includes(value)?value:'normal'}

export const HORIZON_LEVELS=['off','16','32','64','128'];
export const SHADOW_DISTANCES=['near','128','256','512','1024','2048','visible'];
export function normalizeHorizon(value){return HORIZON_LEVELS.includes(value)?value:'32'}
export function normalizeShadowDistance(value){return SHADOW_DISTANCES.includes(value)?value:'visible'}
// Callers without local video preferences retain the original render window.
// Player vision remains authoritative; remote geometry is MJ-only for V1.
export function horizonRadius(map,opts,camera){
 if(!camera?.isPerspectiveCamera||opts.mode!=='mj'||Math.max(map.width,map.height)<=64)return 0;
 const level=opts.localVideo?.horizon;
 if(!HORIZON_LEVELS.includes(level)||level==='off')return 0;
 return Math.max(0,Math.min(Number(level)*16,Math.ceil(Math.hypot(map.width,map.height))));
}
export function shadowCoverage(map,opts,region,horizon,nearRadius){
 const mode=opts.localVideo?.shadowDistance;
 if(!region||!SHADOW_DISTANCES.includes(mode)||mode==='near')return 0;
 const detailed=Math.min(Math.hypot(map.width,map.height),Math.max(nearRadius,(map.renderSettings?.far??80)+24));
 const visible=Math.max(detailed,horizon*Math.SQRT2+16);
 const requested=mode==='visible'?visible:Math.min(visible,Number(mode));
 return requested>nearRadius+8?Math.ceil(requested+32):0;
}
