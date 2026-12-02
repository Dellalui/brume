import assert from 'node:assert/strict';
import {createDeferredReservoirCache} from '../dist/deferred-reservoir-cache.mjs';
const water=n=>({cells:Array.from({length:n},(_,i)=>({x:i,y:0,z:-1,h:1,kind:'water',naturalSpill:true,source:false})),irregular:[]});
const old=water(600),latest=water(605),tasks=new Map(),posts=[];
let seq=0,solves=0,notices=0,terminated=false,exact=old;
const worker={postMessage:msg=>posts.push(msg),terminate(){terminated=true;}};
const get=createDeferredReservoirCache({solve:()=>{solves++;return exact;},generated:()=>true,isLiquid:k=>k==='water'||k==='lava',workerFactory:()=>worker,notify:()=>notices++,deferTask:(fn,delay)=>{tasks.set(++seq,{fn,delay});return seq;},cancelTask:id=>tasks.delete(id)});
const runTask=delay=>{const job=[...tasks].find(([,v])=>v.delay===delay);assert(job);tasks.delete(job[0]);job[1].fn();};
const map={id:'a',width:100,height:100,chunks:[],groups:[],objects:[],blocks:{},ground:{},floor:{},terrainGenerator:{version:5},blockRevision:0,buildRevision:0};
const edit=()=>{
 const previousBlockRevision=map.blockRevision++,previousStructuralBuildRevision=map.buildRevision++;
 return {map,impactOnly:true,previousBlockRevision,previousStructuralBuildRevision,blockRevision:map.blockRevision,buildRevision:map.buildRevision,previousObjects:map.objects,removedTreesOnly:true,changes:{groundColumns:['1,1'],voxels:[],objects:[],addedVoxels:[]}};
};
assert.equal(get(map,{},'mj'),old);
assert.equal(get(map,{},'mj',edit(),true),old);
assert(get.waterOnly(map));assert.equal(solves,1);assert.equal(posts.length,0);
runTask(0);assert.equal(posts.length,1);
assert.equal(get(map,{},'mj',edit(),true),old);
assert.equal(get(map,{},'mj',edit(),true),old);assert.equal(posts.length,1);
worker.onmessage({data:{id:posts[0].id,result:water(602)}});
assert.equal(get.stats().liquidWorkerDropped,1);
runTask(0);assert.equal(posts.length,2);
worker.onmessage({data:{id:posts[1].id,result:latest}});
assert.equal(get(map,{},'mj',null,true),latest);assert.equal(get.stats().liquidWorkerPublished,1);assert.equal(solves,1);
assert.equal(get(map,{},'mj',edit(),true),latest);
runTask(0);worker.onerror();assert(terminated);exact=water(606);
assert.equal(get(map,{},'mj',null,true),exact);assert.equal(solves,2);assert(notices>=3);
// Hidden/blocked source records must not be admitted, even if the previous
// rendered result contains only water. Unknown edits use the exact solver.
const map2={...map,blocks:{'2,2':{0:'lava'}},objects:[],ground:{},floor:{},blockRevision:0,buildRevision:0};
let started=0,checks=0;
const reject=createDeferredReservoirCache({solve:()=>{checks++;return old;},generated:()=>true,isLiquid:k=>k==='lava'||k==='water',workerFactory:()=>{started++;return worker;}});
reject(map2,{},'mj');map2.blockRevision++;map2.buildRevision++;
reject(map2,{},'mj',{map:map2,impactOnly:true,previousBlockRevision:0,previousStructuralBuildRevision:0,blockRevision:1,buildRevision:1,previousObjects:map2.objects,removedTreesOnly:true,changes:{groundColumns:['1,1'],voxels:[],objects:[],addedVoxels:[]}},true);
assert.equal(started,0);assert.equal(checks,2);assert(!reject.waterOnly(map2));
console.log('PASS: reservoir worker coalescing, stale result rejection, exact fallback and no derived lava in the admitted state.');
