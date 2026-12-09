import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
import {createLocalShadowQueue} from '../dist/shadow-system.mjs';
// The renderer keeps the same number of point lights and point shadows in the
// scene whatever the selection: an unused slot only goes dark. WebGLRenderer
// keys programs on these counts, so toggling visible/castShadow per selection
// compiled new shader programs (one per material and combination).
const {r}=fixture(),map=W.newMap('layout','Layout',96,96);W.prepareBlocks(map);map.lighting.bounce=false;map.blockLighting={quality:2,radius:5,power:1};
for(let i=0;i<8;i++)W.setBlock(map,8+i*10,40,2,'glowstone');
Object.assign(map.camera,{mode:'fly',fly:{x:0,y:4,z:40},angle:0});
const opts={map,mode:'mj',building:true,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[]};
const layouts=new Set(),illumination=new Set();
for(let x=-40;x<=140;x+=6){
 map.camera.fly.x=x;r.render(opts);const lights=r.debug().pointLights,s=r.stats();
 assert(lights.every(l=>l.visible),'every slot stays in the light count');
 layouts.add(lights.map(l=>+l.castShadow).join(''));illumination.add(s.pointIllumination);
 for(const l of lights){if(l.userData.idle){assert.equal(l.intensity,0,'idle slot is dark');assert(!l.shadow.needsUpdate,'idle slot never renders a shadow map');}else assert(l.intensity>0)}
 assert(s.pointShadows<=4&&s.pointIllumination<=8);
}
assert.equal(layouts.size,1,'shadow slots fixed by the preset budget');assert.equal([...layouts][0],'11110000');
assert(illumination.size>1,'the sweep does change which sources are lit');
// Without shadows (combat, setting off) the layout changes once, by preset, not by selection.
map.lighting.shadows=false;r.render(opts);assert(r.debug().pointLights.every(l=>l.visible&&!l.castShadow));
// The local shadow queue ignores idle slots.
const q=createLocalShadowQueue(),idle={castShadow:true,userData:{idle:true}},live={castShadow:true,userData:{}};
q.request(idle,0);q.request(live,0);assert.equal(q.size,1);idle.userData.idle=false;q.request(idle,0);live.userData.idle=true;assert.equal(q.take(100),idle);assert.equal(q.take(200),null);
r.dispose();console.log('PASS: constant point-light and point-shadow layout across selections; idle slots dark and never shadow-rendered.');
