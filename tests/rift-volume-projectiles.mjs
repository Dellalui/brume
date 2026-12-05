import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {createThrowQueue,throwConfig} from '../dist/throw-effects.mjs';
import {createRiftTransfer} from '../dist/rift-transfer.mjs';
const map=W.newMap('volume','Volume test',64,64);W.prepareBlocks(map);map.objects=[];
const camera={mode:'fly',fly:{x:10.5,y:4.25,z:20.5},angle:0,tilt:0,roll:0},direction={x:1,y:0,z:0},point={x:40,y:20.5,z:4.25};
const ctrl=createRiftTransfer({clear:()=>true,clip:(_m,_a,b)=>b}),cfg=throwConfig({preset:'rift-transfer',riftVolume:true,riftVolumeRadius:5});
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
}finally{ctrl.reset();}
console.log('PASS: actual ray queue transfers allowed shots; incoming protection and outgoing denial are independent.');
