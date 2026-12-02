import assert from 'node:assert/strict';import {createSettingsStore,controlAction} from '../dist/settings-store.mjs';
const data=new Map([['brumes-keyboard','azerty']]),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};let s=createSettingsStore(storage);assert.equal(s.get().controls.layout,'azerty');assert.equal(controlAction({code:'KeyW',key:'z'},s.get().controls),'forward');assert.equal(s.bind('forward','KeyG'),'');assert(s.bind('left','KeyG'));assert(s.bind('left','KeyF'));s.set('audio',{hearingScale:1.5});s=createSettingsStore(storage);assert.equal(s.get().audio.hearingScale,1.5);assert.equal(controlAction({code:'KeyG',key:'g'},s.get().controls),'forward');assert.equal(controlAction({code:'KeyW',key:'z'},s.get().controls),null);

assert.equal(s.get().video.lod,'1');assert.equal(s.get().video.treePreview,'light');s.set('video',{lod:'2',treePreview:'full'});s=createSettingsStore(storage);assert.equal(s.get().video.lod,'2');assert.equal(s.get().video.treePreview,'full');s.set('video',{lod:'bogus',treePreview:'bogus'});assert.equal(s.get().video.lod,'1');assert.equal(s.get().video.treePreview,'light');

assert.equal(s.get().video.profiler,false);assert.equal(s.get().video.profilerGPU,true);assert.equal(s.get().video.profilerHistory,'30');s.set('video',{profiler:true,profilerGPU:false,profilerStreaming:false,profilerHistory:'60',profilerSpike:'50'});s=createSettingsStore(storage);assert.equal(s.get().video.profiler,true);assert.equal(s.get().video.profilerGPU,false);assert.equal(s.get().video.profilerStreaming,false);assert.equal(s.get().video.profilerHistory,'60');assert.equal(s.get().video.profilerSpike,'50');s.set('video',{profiler:'yes',profilerHistory:'99',profilerSpike:'0'});assert.equal(s.get().video.profiler,false);assert.equal(s.get().video.profilerHistory,'30');assert.equal(s.get().video.profilerSpike,'33.3');
assert.equal(s.get().video.horizon,'32');assert.equal(s.get().video.shadowDistance,'visible');s.set('video',{horizon:'64',shadowDistance:'512'});s=createSettingsStore(storage);assert.equal(s.get().video.horizon,'64');assert.equal(s.get().video.shadowDistance,'512');s.set('video',{horizon:'invalid',shadowDistance:'invalid'});assert.equal(s.get().video.horizon,'32');assert.equal(s.get().video.shadowDistance,'visible');

assert.equal(s.get().video.forestLOD,'normal');
s.set('video',{lod:'max',horizon:'64',forestLOD:'off'});s=createSettingsStore(storage);
assert.equal(s.get().video.forestLOD,'max');assert.equal(s.get().video.lod,'max');assert.equal(s.get().video.horizon,'64');
for(const level of ['extreme','low','normal','high','max']){
 s.set('video',{forestLOD:level});s=createSettingsStore(storage);assert.equal(s.get().video.forestLOD,level);
}
s.set('video',{forestLOD:'invalid'});assert.equal(s.get().video.forestLOD,'normal');
assert.equal(s.get().video.lod,'max');assert.equal(s.get().video.horizon,'64');

assert.equal(s.get().video.forestClusters,'off');
for(const mode of ['256','128','64','hierarchical','adaptive','off']){
 s.set('video',{forestClusters:mode});s=createSettingsStore(storage);
 assert.equal(s.get().video.forestClusters,mode);assert.equal(s.get().video.forestLOD,'normal');assert.equal(s.get().video.horizon,'64');
}
s.set('video',{forestClusters:'invalid'});assert.equal(s.get().video.forestClusters,'off');

assert.equal(s.get().video.blockMesh,'classic');
s.set('video',{blockMesh:'greedy'});s=createSettingsStore(storage);assert.equal(s.get().video.blockMesh,'greedy');
assert.equal(s.get().video.forestClusters,'off');
s.set('video',{blockMesh:'invalid'});assert.equal(s.get().video.blockMesh,'classic');

assert.equal(s.get().video.terrainMesh,'classic');assert.equal(s.get().video.terrainOcclusion,'off');
s.set('video',{terrainMesh:'greedy',terrainOcclusion:'on'});s=createSettingsStore(storage);
assert.equal(s.get().video.terrainMesh,'greedy');assert.equal(s.get().video.terrainOcclusion,'on');s.set('video',{terrainMesh:'invalid',terrainOcclusion:'invalid'});assert.equal(s.get().video.terrainMesh,'classic');assert.equal(s.get().video.terrainOcclusion,'off');

assert.equal(s.get().video.waterReflection,'100');
for(const level of ['0','25','50','75','100','150','200']){
 s.set('video',{waterReflection:level});s=createSettingsStore(storage);
 assert.equal(s.get().video.waterReflection,level);
}
s.set('video',{waterReflection:'999'});assert.equal(s.get().video.waterReflection,'100');

assert.equal(s.get().video.waterDecor,'balanced');
for(const mode of ['off','soft','balanced','mirror','extreme']){
 s.set('video',{waterDecor:mode});s=createSettingsStore(storage);
 assert.equal(s.get().video.waterDecor,mode);
}
s.set('video',{waterDecor:'invalid'});assert.equal(s.get().video.waterDecor,'off');

assert.equal(s.get().video.waterReflectionRate,'screen');
assert.equal(s.get().video.waterReflectionSharpness,'auto');
for(const rate of ['screen','dynamic','15','30','60','120','144','240']){s.set('video',{waterReflectionRate:rate});s=createSettingsStore(storage);assert.equal(s.get().video.waterReflectionRate,rate);}
for(const sharpness of ['auto','soft','standard','sharp','crisp']){s.set('video',{waterReflectionSharpness:sharpness});s=createSettingsStore(storage);assert.equal(s.get().video.waterReflectionSharpness,sharpness);}
s.set('video',{waterReflectionRate:'bad',waterReflectionSharpness:'bad'});assert.equal(s.get().video.waterReflectionRate,'screen');assert.equal(s.get().video.waterReflectionSharpness,'auto');

assert.equal(s.get().video.waterReflectionCrop,'on');s.set('video',{waterReflectionCrop:'off'});s=createSettingsStore(storage);assert.equal(s.get().video.waterReflectionCrop,'off');s.set('video',{waterReflectionCrop:'bad'});assert.equal(s.get().video.waterReflectionCrop,'on');

assert.equal(s.get().video.waterReflectionMethod,'planar');s.set('video',{waterReflectionMethod:'sspr'});s=createSettingsStore(storage);assert.equal(s.get().video.waterReflectionMethod,'sspr');s.set('video',{waterReflectionMethod:'ssr-ray'});s=createSettingsStore(storage);assert.equal(s.get().video.waterReflectionMethod,'ssr-ray');s.set('video',{waterReflectionMethod:'ssr'});assert.equal(s.get().video.waterReflectionMethod,'ssr-ray');s.set('video',{waterReflectionMethod:'planar'});s=createSettingsStore(storage);assert.equal(s.get().video.waterReflectionMethod,'planar');s.set('video',{waterReflectionMethod:'bad'});assert.equal(s.get().video.waterReflectionMethod,'ssr-ray');

assert.equal(s.get().video.resolution,'auto');s.set('video',{resolution:'5120x1440'});s=createSettingsStore(storage);assert.equal(s.get().video.resolution,'5120x1440');s.set('video',{resolution:'invalid'});assert.equal(s.get().video.resolution,'auto');
