import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {boxesNear,createWalkCollisionIndex} from '../dist/navigation.mjs';
import {actorRenderPose} from '../dist/play-presentation.mjs';
import {fixture} from '../test-support/three-fixture.mjs';

const forest=W.newMap('forest-walk','Forest collision',128,128);W.prepareBlocks(forest);
const walker=W.newObject('hero',4,4,'walker'),nearTree={...W.newObject('tree',6,4,'near-tree'),naturalTreeSite:'near'};
forest.objects=[walker,nearTree];
for(let i=0;i<2000;i++)forest.objects.push({...W.newObject('tree',32+i%80,32+Math.floor(i/80),'tree-'+i),naturalTreeSite:'site-'+i});
const collision=createWalkCollisionIndex(),origin={x:5,y:1,z:5};
const boxes=()=>boxesNear(forest,origin,3,walker.id,null,true).map(JSON.stringify).sort();
const indexed=()=>boxesNear(forest,origin,3,walker.id,null,true,collision).map(JSON.stringify).sort();
assert.deepEqual(indexed(),boxes(),'sector query preserves exact physical collision boxes');
assert(collision.stats().visits<20,'a walking tick must not visit thousands of distant natural trees');
const obstacle=W.newObject('hero',5,5,'obstacle');forest.objects.push(obstacle);assert.deepEqual(indexed(),boxes());
obstacle.x=40;assert.deepEqual(indexed(),boxes(),'moving characters are always evaluated live');
nearTree.x=60;forest.buildRevision=(forest.buildRevision||0)+1;assert.deepEqual(indexed(),boxes(),'structural changes rebuild the natural collision index');
assert.deepEqual(collision.actors(forest).map(o=>o.id),['walker','obstacle']);

const map=W.newMap('remote-shadows','MJ movement',96,64);W.prepareBlocks(map);
const hero=W.newObject('hero',12,12,'hero');hero.effect={kind:'mist',color:'#b4c9c5',size:1,speed:1,density:1};
map.objects=[hero];map.lighting.bounce=false;map.blockLighting={quality:2};
Object.assign(map.camera,{mode:'fly',fly:{x:18,y:7,z:18},angle:0,tilt:.35});
let now=1000;const {r,gpu}=fixture(undefined,{shadowClock:()=>now});
const lights={...W.buildLights(map),sources:[{owner:'near',x:15,y:12,z:3,radius:10,power:1,color:'#ffffff'},{owner:'far',x:51,y:12,z:3,radius:8,power:1,color:'#ffffff'}]};
const opts={map,mode:'mj',selection:hero.id,images:new Map(),lights,vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],staticForestIndex:true,showNames:true,remotePoses:new Map()};
r.render(opts);
const reset=()=>{gpu.shadowMap.needsUpdate=false;for(const l of [r.debug().sun,r.debug().farSun,...r.debug().pointLights])l.shadow.needsUpdate=false;};
for(let i=0;i<20;i++){reset();now+=150;r.render(opts);}
const debug=r.debug(),near=debug.pointLights.find(l=>l.position.x===15&&l.castShadow),far=debug.pointLights.find(l=>l.position.x===51&&l.castShadow);
assert(near&&far,'both near and unrelated far shadows are present');
let nearbyUpdates=0,solarUpdates=0;
for(let i=0;i<32;i++){
 reset();now+=16;hero.x+=.035;const p=actorRenderPose(hero,map),visual={...p,x:p.x-.02};
 opts.remotePoses.set(hero.id,visual);r.render(opts);
 assert.equal(r.debug().cache.get(hero.id).root.position.x,visual.x);
 assert.equal(r.debug().groundMarkers.entries.get(hero.id).root.position.x,visual.x,'selection ring follows the displayed character, not packet jumps');
 assert(!far.shadow.needsUpdate,'a moving character does not invalidate unrelated point-light shadows');
 if(near.shadow.needsUpdate)nearbyUpdates++;if(debug.sun.shadow.needsUpdate)solarUpdates++;
 assert(!(near.shadow.needsUpdate&&debug.sun.shadow.needsUpdate),'spread shadow work over separate frames');
}
assert(nearbyUpdates>0&&solarUpdates>0,'affected shadows still refresh');
assert(nearbyUpdates<8&&solarUpdates<8,'each shadow is paced while remote movement continues');
assert(r.debug().remoteShadowMarks>=30);
opts.remotePoses.clear();reset();now+=16;r.render(opts);assert.equal(r.debug().cache.get(hero.id).root.position.x,W.center(hero).x);
hero.aura={enabled:true,kind:'azure',color:'#65dfff',radius:1.2,intensity:.8,speed:1};
Object.assign(map.camera,{mode:'first',followId:hero.id,tilt:.9});opts.mode='selected';opts.observers=[hero];opts.lights=W.buildLights(map);
for(const tilt of [.9,0,-.95]){
 map.camera.tilt=tilt;r.render(opts);assert.equal(r.debug().cache.get(hero.id).root.visible,false,'first person never reveals its own body');
 assert(r.debug().selfFxCount>0,'screen-space particles do not depend on camera pitch');
}
opts.selfEffectFeedback=false;r.render(opts);assert.equal(r.debug().selfFxCount,0);
opts.selfEffectFeedback=true;map.effectsVisible=false;r.render(opts);assert.equal(r.debug().selfFxCount,0);
r.dispose();
console.log('PASS: sector-limited walking, interpolated selection marker, spatially paced MJ shadows, persistent own-player visual effects at all camera pitches.',{nearbyUpdates,solarUpdates});
