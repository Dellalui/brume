import assert from 'node:assert/strict';
import {LOCAL_GRAPHICS_PRESETS,GRAPHICS_FIELDS,localGraphicsPatch,readStressGraphics,writeStressGraphics} from '../dist/local-graphics-presets.mjs';
import {stressVideo,createStressWorld} from '../dist/stress-world.mjs';
import {createSettingsStore} from '../dist/settings-store.mjs';
const base=stressVideo('standard');
for(const mode of ['low','medium','high'])assert.equal(localGraphicsPatch(mode).forestClusters,'128','stable spatial batches, no experimental adaptive default');
for(const [mode,patch] of Object.entries(LOCAL_GRAPHICS_PRESETS)){
 const params=new URLSearchParams({graphics:mode});
 const {video}=readStressGraphics(base,params);
 for(const [key,value] of Object.entries(patch))assert.equal(video[key],value,mode+' '+key);
 assert.equal(video.profiler,true);assert.equal(video.shadowPacing,true);
 // Local graphics presets must not mutate the existing fixture or base.
 assert.equal(base.horizon,'64');
 const local=localGraphicsPatch(mode);local.horizon='off';assert.notEqual(LOCAL_GRAPHICS_PRESETS[mode].horizon,'off');
}
const custom={...base,resolution:'0.75',portalQuality:'balanced',portalAdaptive:true,portalTargetFps:30,shadowPacing:false,profilerGPU:false,forestClusters:'hierarchical'};
const params=writeStressGraphics(new URLSearchParams({profile:'standard',loops:'3'}),'custom',custom);
const loaded=readStressGraphics(base,params);assert.equal(loaded.mode,'custom');
for(const key of ['resolution','portalQuality','portalAdaptive','portalTargetFps','shadowPacing','profilerGPU','forestClusters'])assert.equal(loaded.video[key],custom[key],key);
assert.equal(params.get('profile'),'standard');assert.equal(params.get('loops'),'3');
params.set('video.horizon','bogus');params.set('video.portalTargetFps','999');params.set('video.__proto__','bad');
assert.equal(readStressGraphics(base,params).video.horizon,'64');assert.equal(readStressGraphics(base,params).video.portalTargetFps,60);
writeStressGraphics(params,'medium',custom);for(const [key] of GRAPHICS_FIELDS)assert(!params.has('video.'+key));
assert.equal(readStressGraphics(base,params).video.horizon,'32');
const legacy=readStressGraphics(stressVideo('quick'),new URLSearchParams());assert.equal(legacy.video.horizon,'16');assert.equal(legacy.video.resolution,'0.5');
const storage=new Map(),prefs=createSettingsStore({getItem:key=>storage.get(key),setItem:(k,v)=>storage.set(k,v)});
prefs.set('video',localGraphicsPatch('low'));assert.equal(prefs.get().video.horizon,'16');assert.equal(prefs.get().controls.layout,'auto');
const world=createStressWorld('quick');assert.equal(world.stressProfile,'quick');assert.equal(world.maps.length,7);
console.log('PASS: independent graphics presets, typed custom settings, legacy compatibility and local persistence.');
