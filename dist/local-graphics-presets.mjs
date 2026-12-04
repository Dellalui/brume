// Local presentation only. Never change map settings, rules or permissions.
import {normalizeSettings} from './settings-store.mjs';
import {RESOLUTION_OPTIONS} from './render-size.mjs';
import {PORTAL_QUALITY_OPTIONS} from './portals.mjs';
import {LOD_LEVELS,FOREST_LOD_LEVELS,FOREST_CLUSTER_MODES,HORIZON_LEVELS,SHADOW_DISTANCES,WATER_REFLECTION_LEVELS,WATER_DECOR_MODES,WATER_REFLECTION_RATES,WATER_REFLECTION_SHARPNESS} from './render-detail.mjs';

const common={terrainMesh:'greedy',terrainOcclusion:'on',waterDecor:'off',waterReflectionMethod:'ssr-ray',waterReflectionSharpness:'auto',waterReflectionCrop:'on',portalTargetFps:60,shadowPacing:true};
export const LOCAL_GRAPHICS_PRESETS=Object.freeze({
 low:Object.freeze({...common,resolution:'0.5',effects:'low',portalQuality:'low',portalAdaptive:true,lod:'0.5',forestLOD:'low',forestClusters:'adaptive',blockMesh:'greedy',treePreview:'light',horizon:'16',shadowDistance:'128',waterReflection:'50',waterReflectionRate:'30'}),
 medium:Object.freeze({...common,resolution:'0.75',effects:'balanced',portalQuality:'balanced',portalAdaptive:true,lod:'1',forestLOD:'normal',forestClusters:'off',blockMesh:'greedy',treePreview:'light',horizon:'32',shadowDistance:'256',waterReflection:'75',waterReflectionRate:'60'}),
 high:Object.freeze({...common,resolution:'auto',effects:'auto',portalQuality:'ultra',portalAdaptive:false,lod:'max',forestLOD:'normal',forestClusters:'off',blockMesh:'classic',treePreview:'full',horizon:'64',shadowDistance:'512',waterReflection:'100',waterReflectionRate:'screen'})
});
export const GRAPHICS_PRESET_OPTIONS=[['low','Faible'],['medium','Moyenne'],['high','Élevée'],['custom','Personnalisée']];
const values=a=>a.map(v=>[v,String(v)]);
const yesNo=[[true,'Oui'],[false,'Non']];
// Allowlisted values are typed, with the same normalizers as the editor.
export const GRAPHICS_FIELDS=[
 ['resolution','Résolution',RESOLUTION_OPTIONS],['effects','Effets',values(['auto','adaptive','minimal','low','balanced','high','ultra'])],
 ['portalQuality','Qualité portails',PORTAL_QUALITY_OPTIONS],['portalAdaptive','Portails adaptatifs',yesNo],['portalTargetFps','FPS cibles portails',values([30,50,60])],
 ['lod','LOD général',values(LOD_LEVELS)],['forestLOD','LOD forêt',values(FOREST_LOD_LEVELS)],['forestClusters','Clusters forêt (exp.)',values(FOREST_CLUSTER_MODES)],
 ['blockMesh','Maillage blocs',values(['classic','greedy'])],['terrainMesh','Maillage terrain',values(['classic','greedy'])],['terrainOcclusion','Occlusion terrain',values(['on','off'])],
 ['treePreview','Aperçu arbres',values(['light','full'])],['horizon','Horizon (chunks)',values(HORIZON_LEVELS)],['shadowDistance','Distance ombres',values(SHADOW_DISTANCES)],['shadowPacing','Ombres progressives à froid',yesNo],
 ['waterReflection','Intensité reflets',values(WATER_REFLECTION_LEVELS)],['waterDecor','Reflets décor',values(WATER_DECOR_MODES)],['waterReflectionRate','Fréquence reflets',values(WATER_REFLECTION_RATES)],['waterReflectionSharpness','Netteté reflets',values(WATER_REFLECTION_SHARPNESS)],['waterReflectionCrop','Recadrage reflets',values(['on','off'])],['waterReflectionMethod','Technique reflets',values(['planar','sspr','ssr-ray'])],
 ['profilerGPU','Mesures GPU',yesNo]
];
export function localGraphicsPatch(mode){return Object.hasOwn(LOCAL_GRAPHICS_PRESETS,mode)?{...LOCAL_GRAPHICS_PRESETS[mode]}:{};}
export function readStressGraphics(base,params,legacyMode='custom'){
 const requested=params.get('graphics'),mode=GRAPHICS_PRESET_OPTIONS.some(([v])=>v===requested)?requested:legacyMode;
 const patch=requested&&mode!=='custom'?localGraphicsPatch(mode):{};
 if(mode==='custom')for(const [key,,options] of GRAPHICS_FIELDS){
  const raw=params.get('video.'+key),match=options.find(([value])=>String(value)===raw);
  if(match)patch[key]=match[0];
 }
 return {mode,video:normalizeSettings({video:{...base,...patch,profiler:true}}).video};
}
export function writeStressGraphics(params,mode,video){
 params.set('graphics',GRAPHICS_PRESET_OPTIONS.some(([v])=>v===mode)?mode:'custom');
 for(const [key,,options] of GRAPHICS_FIELDS){
  params.delete('video.'+key);
  if(params.get('graphics')==='custom'&&options.some(([v])=>v===video[key]))params.set('video.'+key,String(video[key]));
 }
 return params;
}
