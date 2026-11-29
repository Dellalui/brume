import assert from 'node:assert/strict';
import {captureWorld,materialize} from '../dist/history.mjs';
import {snapshotDelta,applySnapshotDelta,createSaveReceiver} from '../dist/snapshot-delta.mjs';
const graph=[[0,0,0,.2,-1,'round'],[0,0,3,.1,0,'round']],world={maps:[{id:'map',objects:[{id:'a',type:'tree',naturalTreeSite:'a',treeGraph:graph},{id:'b',x:1},{id:'c',x:3}],blocks:{'1,1':{0:'stone'},'4,4':{0:'dirt'}},camera:{x:1},arr:[1,,3],nested:{a:1,b:2}}]};
const old=captureWorld(world);const oldCopy=materialize(old);
world.maps[0].objects.splice(1,1);world.maps[0].objects.push({id:'d',x:4});world.maps[0].objects[1].x=8;delete world.maps[0].blocks['1,1'];world.maps[0].blocks['4,4'][.5]='stone';world.maps[0].arr[1]=undefined;world.maps[0].arr.extra='yes';delete world.maps[0].nested.a;world.maps[0].nested.c=undefined;
const next=captureWorld(world),delta=snapshotDelta(old,next),replay=applySnapshotDelta(oldCopy,structuredClone(delta));
assert.deepEqual(replay,world);assert.deepEqual(oldCopy,materialize(old));assert.equal(replay.maps[0].objects[0],oldCopy.maps[0].objects[0]);assert.equal(snapshotDelta(next,captureWorld(world)),null);
world.maps[0].objects.reverse();world.maps[0].arr.length=7;delete world.maps[0].arr.extra;const latest=captureWorld(world);
assert.deepEqual(applySnapshotDelta(replay,structuredClone(snapshotDelta(next,latest))),world);
let saved;const receive=createSaveReceiver({async save(w){saved=w;return {changed:1}},async load(){return saved}});
await receive({op:'save',id:1,world:oldCopy});await receive({op:'delta',id:2,baseId:1,delta:structuredClone(delta)});assert.deepEqual(saved,replay);
await assert.rejects(receive({op:'delta',id:3,baseId:1,delta:null}),/baseline expired/);
await receive({op:'load'});await assert.rejects(receive({op:'delta',id:4,baseId:2,delta:null}),/baseline expired/);
console.log('PASS: exact snapshot deltas, keyed object removal/reordering, sparse arrays, shared tree graphs and stale baseline rejection.');

assert.throws(()=>captureWorld({maps:[],time:new Date()},true),/Non-plain snapshot value/);
