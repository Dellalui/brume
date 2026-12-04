import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
let time=0;
const {r,gpu}=fixture(undefined,{shadowClock:()=>time});
const map=W.newMap('cold-shadow','Cold shadows',32,32);W.prepareBlocks(map);
map.lighting.bounce=false;map.blockLighting={quality:2};map.camera.mode='fly';map.camera.fly={x:16,y:5,z:16};
for(let i=0;i<5;i++)map.objects.push(W.newObject('light',6+i*3,12,'cold'+i));
const opts={map,mode:'mj',selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],localVideo:{shadowPacing:true}};
let scheduled=new Set();
const raw=gpu.render.bind(gpu);
gpu.render=(scene,camera)=>{
 const lights=[r.debug().sun,r.debug().farSun,...r.debug().pointLights].filter(l=>l.castShadow);
 const updating=lights.filter(l=>l.shadow.needsUpdate&&gpu.shadowMap.needsUpdate);
 assert(updating.length<=1,'at most one shadow-map refresh in a cold foreground frame');
 for(const l of updating){scheduled.add(l);l.shadow.map={dispose(){}};l.shadow.needsUpdate=false;}
 gpu.shadowMap.needsUpdate=false;raw(scene,camera);
};
for(let i=0;i<20;i++){time+=40;r.render(opts);}
assert(scheduled.size>=3,'direct sunlight and multiple point shadows eventually publish');
assert.equal(r.stats().localShadowPending,0);
assert(r.debug().pointLights.filter(l=>l.castShadow).every(l=>l.shadow.intensity>0),'temporary suppression is restored');
r.dispose();console.log('PASS: cold foreground shadows are queued, bounded and restored.');
