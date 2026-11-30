import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as W from '../dist/world.mjs';
import {createPlayService} from '../server/play-sessions.mjs';
import {PLAY_VERSION,PLAY_POLL_MS,PLAY_HOST_POLL_MS,PLAY_WALK_SEND_MS,PLAY_WALK_REQUESTS_PER_SECOND,WALK_HZ} from '../dist/play-protocol.mjs';

assert(PLAY_POLL_MS+PLAY_HOST_POLL_MS+PLAY_WALK_SEND_MS<=60,'transport cadence budget');
assert(PLAY_WALK_REQUESTS_PER_SECOND>=Math.ceil(1000/PLAY_WALK_SEND_MS));
assert.equal(WALK_HZ,60);
const dir=mkdtempSync(join(tmpdir(),'brume-play-rate-'));
mkdirSync(join(dir,'projects'));
let at=100000;
const service=createPlayService(dir,{get:()=>({role:'owner'})},{now:()=>at});
try{
 const map=W.newMap('rate','Rate',32,24),hero=W.newObject('hero',4,4,'a');
 W.prepareBlocks(map);map.objects=[hero];
 const host='1'.repeat(32),manage=(action,body={})=>service.manage('owner','project',action,{host,...body},'auth');
 const sync=(full=false,walkAcks=[])=>manage('sync',{version:PLAY_VERSION,mapId:map.id,...(full?{map}:{}),actors:map.objects,walkAcks,round:1});
 sync(true);
 const invite=manage('invite',{name:'Guest'});
 manage('assign',{id:invite.id,actorId:'a'});
 const guest=(action,input={})=>service.guest(invite.token,action,input);
 const stream=guest('state').walk.stream;
 const send=(start,n)=>guest('action',{kind:'walk',stream,frames:Array.from({length:n},(_,i)=>({seq:start+i,angle:0,forward:1,side:0}))});
 let woke=false;const waiting=service.waitForSync('project',{host},'auth',1000).then(()=>{woke=true;});
 await Promise.resolve();assert(!woke,'idle host waits for a new input');
 assert.equal(send(1,12).accepted,12);
 await Promise.resolve();assert(woke,'new input wakes the host without a fixed polling delay');await waiting;
 assert.throws(()=>send(13,7),/Mouvement trop rapide/,'packet rate does not bypass the fixed tick budget');
 for(let i=2;i<PLAY_WALK_REQUESTS_PER_SECOND;i++)assert.equal(send(1,12).accepted,12,'duplicate packets remain idempotent and can exceed the old 12/s limit');
 assert.throws(()=>send(1,12),/Trop de paquets de mouvement/);
 // The movement quota is independent of the existing non-walk quota.
 const move=()=>guest('action',{kind:'move',point:{x:5,y:4,z:0}});
 for(let i=0;i<12;i++)assert.throws(move,/déplacement libre/);
 assert.throws(move,/Trop d.actions/);
 at+=1000;
 assert.equal(send(13,12).accepted,24,'quota and real-time tick budget refill');
 assert.equal(sync().walkBatches[0].frames.length,24,'no loss or duplication before MJ acknowledgement');
 sync(false,[{guestId:invite.id,stream,ack:24,motion:{grounded:true}}]);
 assert.equal(guest('state').walk.ack,24);
 assert.equal(sync().walkBatches.length,0);
 console.log('PASS: low-latency transport cadence, independent action quotas, fixed movement budget and idempotent MJ acknowledgement.');
}finally{service.close();rmSync(dir,{recursive:true,force:true});}
