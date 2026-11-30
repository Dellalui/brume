import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {cameraFromHeading} from '../dist/player-control.mjs';
import {applyWalkFrame,createWalkPrediction,walkMotion,walkPose} from '../dist/play-motion.mjs';
import {WALK_HZ,WALK_WINDOW,PLAY_WALK_SEND_MS,PLAY_HOST_POLL_MS,PLAY_POLL_MS} from '../dist/play-protocol.mjs';
const stream='a'.repeat(32),angle=cameraFromHeading(Math.PI/2),controls={angle,forward:1,side:0,jump:false,crouch:false,sprint:false};
function fixture(wall=false){
 const map=W.newMap('motion','Motion',48,32);W.prepareBlocks(map);
 const actor=W.newObject('hero',12,12,'hero');actor.facing=Math.PI/2;map.objects=[actor];
 if(wall){for(let y=10;y<=14;y++)for(let z=0;z<3;z++)W.setBlock(map,14,y,z,'stone');}
 return {map,actor};
}
function simulation(hz,wall=false,sendMs=100,stateMs=125,delayMs=140){
 const host=fixture(wall),client=fixture(wall),p=createWalkPrediction(),motion=walkMotion({},host.actor.id),network={stream,ack:0,accepted:0,motion};
 p.reconcile(client.map,client.actor,network);let time=0,lastX=client.actor.x,maxBack=0,steps=0,firstMotion=null,firstHostMotion=null,queue=[],lastPacket=0,lastState=0;
 for(let i=0;i<=Math.ceil(hz*1.9);i++){
  time=i*1000/hz;
  p.advance(client.map,{...controls,forward:time<1100?1:0},time);
  const x=p.pose.x;if(firstMotion===null&&x>12+.03)firstMotion=time;maxBack=Math.max(maxBack,lastX-x);lastX=x;
  if(time-lastPacket>=sendMs-1e-6){lastPacket=time;const packet=p.packet();if(packet){const frames=packet.frames;network.accepted=frames.at(-1).seq;p.confirm({stream,accepted:network.accepted});queue.push({at:time+delayMs,frames});}}
  while(queue.length&&queue[0].at<=time){
   for(const frame of queue.shift().frames){assert.equal(frame.seq,network.ack+1);applyWalkFrame(host.map,host.actor,frame,motion);network.ack=frame.seq;steps++;if(firstHostMotion===null&&host.actor.x>12+.03)firstHostMotion=time;}
  }
  if(time-lastState>=stateMs-1e-6){lastState=time;p.reconcile(client.map,host.actor,network);}
  assert(p.pending<=WALK_WINDOW);
 }
 p.reconcile(client.map,host.actor,network);p.advance(client.map,{...controls,forward:0},time+20);
 assert(firstMotion!==null&&firstMotion<90,'visual motion starts before the first network packet');
 assert(maxBack<.08,'acknowledgements must not pull a correctly predicted character backwards: '+maxBack);
 assert(p.pending===0,'all inputs acknowledged after release');
 assert(Math.abs(p.pose.x-host.actor.x)<.01,'prediction settles at the authoritative position');
 assert(Math.abs(p.pose.y-host.actor.y)<.01);
 assert(steps>45&&steps<75,'fixed time simulation is independent of monitor rate');
 if(wall)assert(host.actor.x<13.24,'no movement through solid wall');
 else assert(host.actor.x>15.5&&host.actor.x<16.1,'continuous walking at normal speed');
 return {x:host.actor.x,steps,firstMotion,firstHostMotion,maxBack};
}
const a=simulation(60),b=simulation(144),wall=simulation(120,true);
const quick=simulation(120,false,PLAY_WALK_SEND_MS,PLAY_POLL_MS,PLAY_HOST_POLL_MS);
assert(quick.firstHostMotion!==null&&quick.firstHostMotion<=60,'fast LAN model: first authoritative motion within 60 ms');
assert(Math.abs(a.x-b.x)<.15,'same travel distance at 60 and 144 Hz');
const normal=fixture(),fast=fixture(),crouch=fixture(),jump=fixture();
for(const [f,sprint,low] of [[normal,false,false],[fast,true,false],[crouch,false,true]]){
 const motion=walkMotion({},f.actor.id);for(let i=0;i<WALK_HZ/2;i++)applyWalkFrame(f.map,f.actor,{...controls,sprint,crouch:low},motion);
}
assert(fast.actor.x-12>(normal.actor.x-12)*1.5);assert(crouch.actor.x-12<(normal.actor.x-12)*.4);
const jumpMotion=walkMotion({},jump.actor.id);
for(let i=0;i<12;i++)applyWalkFrame(jump.map,jump.actor,{...controls,forward:0,jump:i===0},jumpMotion);
assert(jump.actor.voxelZ>.3,'jump simulated by the common collision engine');
// A disconnected authority cannot generate unbounded local motion.
const disconnected=fixture(),p=createWalkPrediction();
p.reconcile(disconnected.map,disconnected.actor,{stream,ack:0,accepted:0,motion:{}});
for(let i=0;i<300;i++)p.advance(disconnected.map,controls,i*1000/60);
assert.equal(p.pending,WALK_WINDOW);assert(p.pose.x<12+WALK_WINDOW*3.5/WALK_HZ+.1);
p.reset();assert(!p.enabled&&p.pending===0);
console.log('PASS: immediate free walking, 60/144 Hz parity, 140 ms input delay, no ack rubber-banding, wall collision, sprint/crouch/jump, bounded disconnect.',{a,b,wall,quick});
