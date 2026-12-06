import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {createThrowQueue,throwConfig} from '../dist/throw-effects.mjs';
import {createRiftTransfer} from '../dist/rift-transfer.mjs';
const map=W.newMap('volume','Volume test',64,64);W.prepareBlocks(map);map.objects=[];
const camera={mode:'fly',fly:{x:10.5,y:4.25,z:20.5},angle:0,tilt:0,roll:0},direction={x:1,y:0,z:0},point={x:40,y:20.5,z:4.25};
const ctrl=createRiftTransfer({clear:()=>true,clip:(_m,_a,b)=>b}),cfg=throwConfig({preset:'rift-transfer',riftVolume:true,riftVolumeShared:false,riftVolumeRadius:5});
assert.equal(cfg.riftTargetMode,'impact');assert.equal(cfg.riftShield,false);assert.equal(cfg.riftVolumeRadius,5);assert.equal(cfg.riftVolumeDuration,25);
assert.equal(throwConfig({preset:'rift-transfer',riftShield:true}).riftVolume,false);
W.setBlock(map,50,20,4,'stone');
const open=(outgoing=true,protect=true)=>{ctrl.reset();const id=ctrl.arm(map,direction,0,2000,{...cfg,riftVolumeOutgoing:outgoing,riftVolumeProtect:protect});assert(ctrl.impact(map,id,point,direction,camera,100));ctrl.markReady(map,400);};
const from={x:10.5,y:20.5,z:4.25},item={power:2,speed:100,range:32};
try{
 open();let q=createThrowQueue(),hits=[];assert(q.fire(map,true,from,direction,item,W,0));q.advance(map,true,300,(p)=>hits.push(p));assert.equal(hits.length,1);assert.equal(hits[0].x,50,'shot exits in the destination chart, not at its source range');
 q=createThrowQueue();assert(q.fire(map,true,{x:2,y:20.5,z:4.25},direction,item,W,0));q.advance(map,true,300,()=>assert.fail('incoming shot reached protected region'));assert.equal(q.size,0);
 open(false);q=createThrowQueue();assert(!q.fire(map,true,from,direction,item,W,0));
 open(true,false);q=createThrowQueue();assert(q.fire(map,true,{x:2,y:20.5,z:4.25},direction,item,W,0));q.advance(map,true,100,()=>{});assert(q.size>0,'unprotected outside shot not intercepted');
 // Incoming permission is independent of the outgoing gate and impact protection.
 ctrl.reset();W.setBlock(map,40,20,4,'stone');
 let id=ctrl.arm(map,direction,0,2000,{...cfg,riftVolumeIncoming:true,riftVolumePersist:true,riftVolumeOutgoing:false});
 assert(ctrl.impact(map,id,point,direction,camera,100));ctrl.markReady(map,400);
 assert(ctrl.tryMove(map,camera.fly,{...camera.fly,x:16.5},410,camera).persistent);
 ctrl.markReady(map,420,false);
 q=createThrowQueue();hits=[];assert(q.fire(map,true,{x:2,y:20.5,z:4.25},direction,item,W,430));q.advance(map,true,730,p=>hits.push(p));
 assert.equal(hits.length,1);assert.equal(hits[0].x,40,'incoming shot must hit the destination after the caster leaves');
 W.setBlock(map,4,20,4,'stone');
 q=createThrowQueue();hits=[];assert(q.fire(map,true,{x:2,y:20.5,z:4.25},direction,item,W,430));q.advance(map,true,730,p=>hits.push(p));assert.equal(hits[0].x,4,'source obstruction wins over portal');
 W.setBlock(map,4,20,4,null);ctrl.reset();
 // Finite-range spherical spells may open in empty air above the voxel ceiling.
 const high={x:10.5,y:20.5,z:60},airSpell={preset:'rift-transfer',riftVolume:true,riftVolumeShared:false,range:12,speed:100};
 q=createThrowQueue();hits=[];assert(q.fire(map,true,high,direction,airSpell,W,0));q.advance(map,true,150,(p,c)=>hits.push({p,c}));
 assert.equal(hits.length,1);assert.deepEqual(hits[0].p,{...high,x:22.5});assert(hits[0].c.riftVolume);
 q=createThrowQueue();assert(q.fire(map,true,high,direction,{...airSpell,riftVolume:false},W,0));q.advance(map,true,150,()=>assert.fail('classic missed ray unexpectedly opens a portal'));
 // A regular ray in playable air can traverse the spherical seam too.
 id=ctrl.arm(map,direction,0,2000,cfg);const highCamera={...camera,fly:{x:10.5,y:60,z:20.5}};
 assert(ctrl.impact(map,id,{x:40,y:20.5,z:60},direction,highCamera,100));ctrl.markReady(map,400);
 q=createThrowQueue();assert(q.fire(map,true,high,direction,item,W,400));const flight=q.advance(map,true,500,()=>assert.fail('unexpected airborne impact')).find(e=>e.phase==='flight');
 assert(flight&&flight.position.x>45&&flight.position.z>60);
}finally{ctrl.reset();}
console.log('PASS: actual ray queue transfers allowed shots; incoming protection and outgoing denial are independent.');
