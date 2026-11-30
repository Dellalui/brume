import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {fixture} from '../test-support/three-fixture.mjs';

for(const mode of ['mj','selected']){
 const map=W.newMap('combat-shadow-'+mode,'Combat shadows',32,24);W.prepareBlocks(map);
 const hero=W.newObject('hero',10,10,'hero'),lamp=W.newObject('light',12,10,'lamp');
 map.objects=[hero,lamp];map.lighting.shadows=true;map.lighting.bounce=false;
 Object.assign(map.camera,{mode:mode==='mj'?'fly':'third',fly:{x:16,y:7,z:16},followId:hero.id,angle:0,tilt:.4});
 map.environment={enabled:true,syncLight:true,hour:12,cloudShadows:true};
 const {r,gpu}=fixture();
 const opts={map,mode,selection:hero.id,observers:[hero],images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],staticForestIndex:true};
 const allLights=()=>[r.debug().sun,r.debug().farSun,...r.debug().pointLights];
 const reset=()=>{gpu.shadowMap.needsUpdate=false;for(const l of allLights())l.shadow.needsUpdate=false;};
 r.render(opts);
 assert.equal(gpu.shadowMap.enabled,true);
 assert(r.debug().sun.castShadow,'normal sunlight shadows enabled before combat');
 assert(r.debug().pointLights.some(l=>l.castShadow),'normal point shadows enabled before combat');
 const before=r.stats().shadowUpdates;
 map.combat={active:true,ids:[hero.id]};
 // Do not clear the flags first: entering combat must discard pending work.
 r.render(opts);
 for(let i=0;i<12;i++){
  hero.x+=.1;lamp.x+=.1;opts.lights=W.buildLights(map);
  if(i===4){W.setBlock(map,15,12,0,'stone');opts.terrainEpoch++;}
  map.camera.angle+=.03;
  r.render(opts);
  assert.equal(gpu.shadowMap.enabled,false,mode+': all GPU shadow passes disabled during combat');
  assert.equal(gpu.shadowMap.needsUpdate,false);
  assert(allLights().every(l=>!l.castShadow&&!l.shadow.needsUpdate));
  assert.equal(r.stats().shadowUpdates,before,'movement and terrain changes must not schedule shadow renders');
  assert.equal(r.stats().localShadowPending,0,'no accumulated shadow queue during combat');
  assert(r.debug().sun.intensity>0&&r.debug().pointLights.some(l=>l.intensity>0),'direct lighting stays active');
  assert.equal(map.lighting.shadows,true,'do not overwrite stored preferences');
  assert(!('WebGL + ombres' in r.frameStats().phaseMs));
 }
 map.combat.active=false;reset();r.render(opts);
 assert.equal(gpu.shadowMap.enabled,true);
 assert(r.debug().sun.castShadow&&r.debug().sun.shadow.needsUpdate);
 assert(r.debug().pointLights.some(l=>l.castShadow&&l.shadow.needsUpdate));
 assert(gpu.shadowMap.needsUpdate,'one refresh on leaving combat uses the latest scene');
 assert.equal(r.stats().shadowUpdates,before+1);
 map.lighting.shadows=false;map.combat.active=true;r.render(opts);
 map.combat.active=false;reset();r.render(opts);
 assert.equal(map.lighting.shadows,false,'existing disabled shadow setting survives a fight');
 assert(allLights().every(l=>!l.castShadow));
 assert.equal(gpu.shadowMap.needsUpdate,false);
 r.dispose();
}
console.log('PASS: no combat shadow renders or queued invalidations for GM/guest, unchanged direct lighting and restored out-of-combat preferences.');
