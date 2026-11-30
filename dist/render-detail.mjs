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

// Max disables automatic geometric vegetation reduction, not vegetation.
// Migrate the former misleading 'off' preference to full detail.
export const FOREST_LOD_LEVELS=['extreme','low','normal','high','max'];
export function normalizeForestLOD(value){return value==='off'?'max':FOREST_LOD_LEVELS.includes(value)?value:'normal'}

// Experimental renderer is independent of ordinary forest quality.
export const FOREST_CLUSTER_MODES=['off','256','128','64','hierarchical','adaptive'];
export function normalizeForestClusters(value){return FOREST_CLUSTER_MODES.includes(value)?value:'off'}

// Optional exact visible-face consolidation for ordinary voxel blocks.
export function normalizeBlockMesh(value){return value==='greedy'?'greedy':'classic'}

export function normalizeTerrainMesh(value){return value==='greedy'?'greedy':'classic'}
export function normalizeTerrainOcclusion(value){return value==='on'?'on':'off'}

// Sky reflection is an artistic intensity, not a change of render quality.
export const WATER_REFLECTION_LEVELS=['0','25','50','75','100','150','200'];
export function normalizeWaterReflection(value){return WATER_REFLECTION_LEVELS.includes(value)?value:'100'}
export function waterReflectionStrength(value){return Number(normalizeWaterReflection(value))/100}
// Optional visible-screen landscape reflection; off preserves the lightweight sky shader.
export const WATER_DECOR_MODES=['off','soft','balanced','mirror','extreme'];
export function normalizeWaterDecor(value){return WATER_DECOR_MODES.includes(value)?value:'off'}
export const WATER_REFLECTION_RATES=['screen','dynamic','15','30','60','120','144','240'];
export function normalizeWaterReflectionRate(value){return WATER_REFLECTION_RATES.includes(value)?value:'screen'}
export const WATER_REFLECTION_SHARPNESS=['auto','soft','standard','sharp','crisp'];
export function normalizeWaterReflectionSharpness(value){return WATER_REFLECTION_SHARPNESS.includes(value)?value:'auto'}
export function normalizeWaterReflectionCrop(value){return value==='off'?'off':'on'}
export function normalizeWaterReflectionMethod(value){return value===undefined||value==='planar'?'planar':value==='sspr'?'sspr':'ssr-ray'}

export const HORIZON_LEVELS=['off','16','32','64','128'];
export const SHADOW_DISTANCES=['near','128','256','512','1024','2048','visible'];
export function normalizeHorizon(value){return HORIZON_LEVELS.includes(value)?value:'32'}
export function normalizeShadowDistance(value){return SHADOW_DISTANCES.includes(value)?value:'visible'}
// Rendering distance is independent of tactical perception and combat.
export const DEFAULT_PLAYER_VIEW_DISTANCE=512;
export function normalizePlayerViewDistance(value){
 const n=Number(value);return value===null||value===undefined||value===''||!Number.isFinite(n)?DEFAULT_PLAYER_VIEW_DISTANCE:Math.max(64,Math.min(2048,Math.round(n)));
}
export function playerViewDistance(map,localVideo,actor){
 const limit=normalizePlayerViewDistance(actor?.vision?.renderDistance),level=localVideo?.horizon;
 const local=HORIZON_LEVELS.includes(level)&&level!=='off'?Number(level)*16:Math.max(1,map.renderSettings?.far??80);
 return Math.min(limit,local);
}
export function playerExplorationDistance(map,opts,camera){
 if(!camera?.isPerspectiveCamera||opts.mode==='mj'||map.camera?.mode!=='first'||map.combat?.active)return null;
 const id=map.camera.followId;
 const actor=opts.observers?.find(a=>a.id===id)||map.objects?.find(a=>a.id===id&&['hero','enemy','npc'].includes(a.type));
 return actor?playerViewDistance(map,opts.localVideo,actor):null;
}
// Only first-person exploration uses physical depth at long range.
// Tactical/party vision still uses its bounded perception mask.
export function horizonRadius(map,opts,camera){
 if(!camera?.isPerspectiveCamera||Math.max(map.width,map.height)<=64)return 0;
 const level=opts.localVideo?.horizon;
 if(!HORIZON_LEVELS.includes(level)||level==='off')return 0;
 const radius=opts.mode==='mj'?Number(level)*16:playerExplorationDistance(map,opts,camera);
 if(radius===null||opts.mode!=='mj'&&radius<=(map.renderSettings?.far??80))return 0;
 return Math.max(0,Math.min(radius,Math.ceil(Math.hypot(map.width,map.height))));
}
export function shadowCoverage(map,opts,region,horizon,nearRadius){
 const mode=opts.localVideo?.shadowDistance;
 if(!region||!SHADOW_DISTANCES.includes(mode)||mode==='near')return 0;
 const detailed=Math.min(Math.hypot(map.width,map.height),Math.max(nearRadius,(map.renderSettings?.far??80)+24));
 const visible=Math.max(detailed,horizon*Math.SQRT2+16);
 const requested=mode==='visible'?visible:Math.min(visible,Number(mode));
 return requested>nearRadius+8?Math.ceil(requested+32):0;
}
