import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {deriveLiquids} from '../dist/liquid-flow.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
const map=W.newMap('liquid-live','Liquid live',64,64);W.prepareBlocks(map);map.objects=[];
for(let y=12;y<=44;y+=16)for(let x=12;x<=44;x+=16)W.setBlock(map,x,y,0,'water');
assert(deriveLiquids(map,W).cells.length>512,'large progressive water required');
Object.assign(map.camera,{mode:'fly',fly:{x:32,y:20,z:32},angle:0});
const {r}=fixture(),opts={map,mode:'mj',building:true,selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],profileCapture:true,localVideo:{horizon:'off',waterDecor:'off'}};
const live=()=>r.debug().reliefGroup.children.filter(m=>m.userData.liquidSurface);
const original=globalThis.performance;let tick=0;
// Force one sector per upload slice, independent of CI machine speed.
globalThis.performance={now:()=>tick+=3};
try{
 r.render(opts);
 for(let i=0;r.stats().liquidNearPending&&i<100;i++)r.render(opts);
 assert.equal(r.stats().liquidNearPending,0);
 const old=live();assert(old.length>=2);
 W.setBlock(map,32,32,0,'water');opts.terrainEpoch++;r.render(opts);
 assert.equal(r.stats().liquidNearPending,1);
 assert.deepEqual(live(),old,'first replacement slice must not erase or duplicate the visible water');
 W.setBlock(map,34,34,0,'water');opts.terrainEpoch++;r.render(opts);
 assert.deepEqual(live(),old,'superseded replacement must not erase the previous water');
 assert(r.stats().liquidAtomicCancels>0);
 for(let i=0;r.stats().liquidNearPending&&i<100;i++)r.render(opts);
 assert.equal(r.stats().liquidNearPending,0);assert(r.stats().liquidAtomicSwaps>0);
 assert(live().length>0&&live().every(m=>!old.includes(m)));
 const {r:fresh}=fixture();fresh.render(opts);for(let i=0;fresh.stats().liquidNearPending&&i<100;i++)fresh.render(opts);
 const geometry=renderer=>renderer.debug().reliefGroup.children.filter(m=>m.userData.liquidSurface).map(m=>JSON.stringify([m.position.toArray(),[...m.geometry.attributes.position.array],[...m.geometry.attributes.normal.array]])).sort();
 assert.deepEqual(geometry(r),geometry(fresh),'published replacement equals a clean renderer');
 fresh.dispose();
}finally{r.dispose();globalThis.performance=original;}
console.log('PASS: actual renderer retains published water across rapid source additions, cancels obsolete meshes and matches a fresh renderer.');
