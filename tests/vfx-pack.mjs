import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {createEffects} from '../dist/effects.mjs';
import {createArcaneSeal,vfxSpritePixels} from '../dist/vfx-pack.mjs';
import {VFX_LEVELS,vfxProfile,localVfxQuality,distanceVfxQuality,createVfxQualityController} from '../dist/vfx-quality.mjs';
import {normalizeSettings} from '../dist/settings-store.mjs';
import {impactQuality} from '../dist/throw-visuals.mjs';
import {fixture,canvasStub} from '../test-support/three-fixture.mjs';

for(const q of [...VFX_LEVELS,'adaptive','auto']){
 assert.equal(normalizeSettings({video:{effects:q}}).video.effects,q);
 assert.equal(localVfxQuality(q,'balanced'),q==='auto'?'balanced':q);
}
assert.equal(localVfxQuality('invalid','low'),'low');
assert.equal(distanceVfxQuality('ultra',150),'low');
assert.equal(distanceVfxQuality('minimal',1000),'minimal');
assert.equal(impactQuality({visualQuality:'high'},'minimal'),'minimal');
assert.equal(impactQuality({visualQuality:'high'},'low',1,0,false),'low');
assert.equal(impactQuality({},'ultra',1,0),'ultra');
assert.equal(impactQuality({id:'nuclear'},'balanced',1,.9),'balanced');assert.equal(impactQuality({id:'nuclear'},'ultra',1,.9),'balanced');assert.equal(impactQuality({id:'nuclear'},'low',1,.9),'low');assert.equal(impactQuality({id:'nuclear'},'ultra',9,.9),'minimal');assert.equal(impactQuality({id:'fire'},'ultra',1,.9),'low');
const controller=createVfxQualityController();let now=0;
assert.equal(controller.select('adaptive',now),'balanced');
for(let i=0;i<10;i++)controller.select('adaptive',now+=30,26);
assert.equal(controller.select('adaptive',now),'low');
for(let i=0;i<10;i++)controller.select('adaptive',now+=30,26);
assert.equal(controller.select('adaptive',now),'minimal');
for(let i=0;i<149;i++)controller.select('adaptive',now+=12,4);
assert.equal(controller.select('adaptive',now),'minimal');
assert.equal(controller.select('adaptive',now+=12,4),'low');
assert.equal(controller.select('adaptive',now+=3000),'low','idle gap is not a GPU slowdown');
assert.equal(controller.select('ultra',now),'ultra');
for(const kind of ['flame','cloud','spark','rune']){
 const a=vfxSpritePixels(kind,32),b=vfxSpritePixels(kind,32);
 assert.deepEqual(a,b);assert.equal(a.length,32*32*4);
 const alpha=a.filter((_,i)=>i%4===3);assert(Math.max(...alpha)>100);assert.equal(alpha[0],0);
}
const fx=createEffects(()=>canvasStub(),{shared:true}),scene=new T.Scene(),camera=new T.PerspectiveCamera();
fx.mount(scene);
const fire={kind:'fire',size:1,speed:1,density:1,color:'#ff8800'};
const instances=Array.from({length:12},(_,i)=>{const e=fx.build(fire,null,null,'balanced');e.group.position.x=i;scene.add(e.group);return e;});
function frame(q,seconds,list=instances){fx.beginFrame(q);for(const e of list)e.update(seconds,camera,1);fx.endFrame();return fx.stats().ambient;}
let stats;for(let i=0;i<60;i++)stats=frame('balanced',i/60);
assert.equal(stats.systems,36,'twelve independent fires with three layers');
assert.equal(stats.batches,3,'identical materials share three global instance batches, not 36');
assert(stats.particles>100&&stats.particles<=stats.budget);
assert.equal(stats.uploads,3);
const activeBatch=scene.children.find(o=>o.name==='Brume VFX · lots mutualisés');
assert(activeBatch.visible);
stats=frame('balanced',1.1,[]);assert.equal(stats.particles,0);assert.equal(stats.uploads,0);assert.equal(activeBatch.visible,false,'hidden effects never leak shared particles');
for(let i=0;i<30;i++)stats=frame('minimal',1.2+i/30);
assert(stats.particles<=Math.floor(vfxProfile('minimal').particles*.75));
assert(stats.simulated<=stats.systemLimit&&stats.dropped>0,'minimum quality imposes both system and particle caps');
for(const e of instances){scene.remove(e.group);e.dispose();}
stats=frame('balanced',3,[]);assert.equal(stats.systems,0);assert.equal(stats.particles,0);
let previous=0;
for(const q of VFX_LEVELS){
 const e=fx.build(fire,{enabled:true,kind:'azure',color:'#65dfff',radius:1.2,intensity:.8},null,q);scene.add(e.group);
 const shell=e.group.getObjectByName('Enveloppe verticale');
 const triangles=shell.geometry.index.count/3;assert(triangles>previous,'aura geometry quality grows');previous=triangles;
 for(let i=0;i<15;i++)frame(q,4+i/60,[e]);
 assert(fx.stats().ambient.particles<=fx.stats().ambient.budget);
 scene.remove(e.group);e.dispose();
}
const seal=createArcaneSeal({kind:'runes',color:'#ffaa00',radius:1,intensity:.6},'ultra');seal.update(1,.5);assert.equal(seal.mesh.castShadow,false);assert.equal(seal.mesh.material.uniforms.alpha.value,.3);seal.dispose();
fx.dispose();

// Full renderer integration: quality, attached effects and fog/visibility
// continue to flow through the same authoritative map, not a second engine.
const {r}=fixture(),map=W.newMap('vfx','VFX',24,24);W.prepareBlocks(map);
const hero=W.newObject('hero',8,8,'hero');hero.effect=fire;hero.aura={enabled:true,kind:'runes',color:'#65dfff',radius:1.2,intensity:.8};map.objects=[hero];
Object.assign(map.camera,{mode:'third',followId:hero.id,angle:0,tilt:.35});
const opts={map,mode:'mj',selection:hero.id,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],localVideo:{effects:'ultra'}};
r.render(opts);assert.equal(r.debug().vfxQuality,'ultra');assert(r.debug().fxCache.get(hero.id).fx.group.getObjectByName('Sceau arcanique animé'));
opts.localVideo.effects='minimal';r.render(opts);assert.equal(r.debug().vfxQuality,'minimal');assert(!r.debug().fxCache.get(hero.id).fx.group.getObjectByName('Sceau arcanique animé'));
map.effectsVisible=false;r.render(opts);assert.equal(r.debug().vfxStats.ambient.particles,0);assert.equal(r.debug().vfxStats.ambient.systems,0);r.dispose();
console.log('PASS: procedural VFX textures, five quality profiles, adaptive hysteresis, shared uploads, global particle/system limits, hidden emitter cleanup, aura LOD and complete renderer integration.');
