import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {throwConfig,createThrowQueue,planImpact} from '../dist/throw-effects.mjs';
import {normalizePortalConfig} from '../dist/portals.mjs';
import {openRiftShield,clearRiftShield} from '../dist/rift-shield.mjs';
const m=W.newMap('shield','Shield',64,64);W.prepareBlocks(m);
const cfg=throwConfig({preset:'rift-transfer',riftShield:true});
assert.equal(cfg.riftTargetMode,'impact');assert.equal(cfg.riftShieldRadius,10);assert.equal(cfg.riftShieldDuration,25);assert.equal(cfg.riftShieldOutgoing,true);
assert.equal(throwConfig({preset:'rift-transfer'}).riftShield,false);
const portal=normalizePortalConfig({...cfg,riftUntil:Date.now()+10000});
assert.equal(portal.riftShield,true);assert.equal(portal.riftShieldRadius,10);assert.equal(portal.riftShieldOutgoing,true);
const center={x:32.5,y:32.5,z:2.5},from={x:10.5,y:32.5,z:2.5},dir={x:1,y:0,z:0},item={power:2,range:50,speed:100};
W.setBlock(m,32,32,2,'glass');
try{
 let hits=0,q=createThrowQueue();
 assert(q.fire(m,true,from,dir,item,W,0));q.advance(m,true,300,()=>hits++);assert.equal(hits,1,'control actually hits the block');
 openRiftShield(m,0,center,cfg);q=createThrowQueue();hits=0;
 assert(q.fire(m,true,from,dir,item,W,0));q.advance(m,true,300,()=>hits++);assert.equal(hits,0);assert.equal(q.size,0,'incoming shot dissipates before target');
 q=createThrowQueue();assert(q.fire(m,true,center,{x:-1,y:0,z:0},item,W,0),'outgoing shot allowed');
 openRiftShield(m,0,center,{...cfg,riftShieldOutgoing:false});q=createThrowQueue();assert(!q.fire(m,true,center,dir,item,W,0),'outgoing shot denied');
 W.setBlock(m,23,32,2,'glass');
 const blast={x:21.5,y:32.5,z:2.5},blastItem={power:4,damageStrength:8};
 clearRiftShield();const control=planImpact(m,blast,blastItem,W);assert(control.voxels.some(v=>v.x===23&&v.y===32),'control reaches protected block');
 openRiftShield(m,0,center,cfg);const blocked=planImpact(m,blast,blastItem,W);assert(!blocked.voxels.some(v=>v.x===23&&v.y===32),'external blast cannot remove protected block');
}finally{clearRiftShield();}
console.log('PASS: existing rift settings, real projectile collision, outgoing gate and impact planner integration.');
