import assert from 'node:assert/strict';
import {createDeferredReservoirCache} from '../dist/deferred-reservoir-cache.mjs';
const result={cells:[{kind:'water',naturalSpill:true,source:false}],irregular:[]};
const makeMap=id=>({id,width:1024,height:1024,worldType:'infinite',chunks:[],groups:[],objects:[],blocks:{},ground:Object.fromEntries(Array.from({length:256},(_,i)=>[i+',0',-1])),floor:{},terrainGenerator:{version:5},blockRevision:0,buildRevision:0});
function fixture(){
 const tasks=new Map(),posts=[];let serial=0,solves=0,terminations=0,notices=0;
 const worker={postMessage:msg=>posts.push(msg),terminate:()=>terminations++};
 const get=createDeferredReservoirCache({solve:()=>{solves++;return result;},generated:m=>!!m.terrainGenerator,isLiquid:k=>k==='water'||k==='lava',workerFactory:()=>worker,notify:()=>notices++,deferTask:(fn,delay)=>{tasks.set(++serial,{fn,delay});return serial;},cancelTask:id=>tasks.delete(id)});
 const run=delay=>{const task=[...tasks].find(([,v])=>v.delay===delay);assert(task);tasks.delete(task[0]);task[1].fn();};
 const complete=()=>worker.onmessage({data:{id:posts.at(-1).id,result,proof:{dependencies:new Set(),fixedStructures:true}}});
 return {get,tasks,posts,worker,run,complete,counts:()=>({solves,terminations,notices})};
}
{
 const {get,posts,run,complete,counts,tasks}=fixture(),map=makeMap('cold');
 assert(get.prepareCold(map,'mj'));assert(get.prepareCold(map,'mj'));assert.equal(tasks.size,1);assert.equal(posts.length,0);assert.equal(counts().solves,0);
 run(0);assert.equal(posts.length,1);assert(get.prepareCold(map,'mj'));complete();assert(!get.prepareCold(map,'mj'));
 assert.equal(get(map,{},'mj'),result);assert.equal(counts().solves,0);assert(!get.waterOnly(map),'cold solve must preserve the normal collision path');
 assert.equal(get.stats().liquidWorkerColdRequests,1);assert.equal(get.stats().liquidWorkerColdPublished,1);get.dispose();assert.equal(counts().terminations,1);
}
{
 const {get,worker,posts,run,complete,counts}=fixture(),a=makeMap('a'),b=makeMap('b');
 assert(get.prepareCold(a,'mj'));run(0);assert(get.prepareCold(b,'mj'));
 worker.onmessage({data:{id:posts[0].id,result}});assert.equal(get.stats().liquidWorkerDropped,1);run(0);complete();assert(!get.prepareCold(b,'mj'));assert.equal(get(b,{},'mj'),result);assert.equal(counts().solves,0);get.dispose();
}
{
 const {get,run,complete,counts}=fixture(),map=makeMap('changed');
 assert(get.prepareCold(map,'mj'));run(0);map.blockRevision++;assert(get.prepareCold(map,'mj'));complete();assert.equal(get.stats().liquidWorkerDropped,1);run(0);complete();assert(!get.prepareCold(map,'mj'));assert.equal(counts().solves,0);get.dispose();
}
{
 const {get,run,worker,counts,tasks}=fixture(),map=makeMap('failure');
 assert(get.prepareCold(map,'mj'));run(0);worker.onerror();assert(!get.prepareCold(map,'mj'));assert.equal(get(map,{},'mj'),result);assert.equal(counts().solves,1);assert.equal(get.stats().liquidWorkerColdFallbacks,1);assert.equal(tasks.size,0);get.dispose();
}
{
 const {get,counts,tasks}=fixture(),map=makeMap('foreground');
 assert(get.prepareCold(map,'mj'));assert.equal(get(map,{},'mj',null,true),result,'foreground always has an exact result');assert.equal(counts().solves,1);get.dispose();assert.equal(tasks.size,0);
}
{
 const {get,counts,tasks}=fixture(),map=makeMap('explicit');map.objects.push({type:'block',material:'lava',visible:false});assert(!get.prepareCold(map,'mj'));assert.equal(get(map,{},'mj'),result);assert.equal(counts().solves,1);assert.equal(tasks.size,0);get.dispose();
}
{
 const {get,counts,tasks}=fixture(),map=makeMap('dispose');assert(get.prepareCold(map,'mj'));get.dispose();assert.equal(tasks.size,0);assert.equal(counts().terminations,1);assert.equal(counts().notices,0);
}
console.log('PASS: exact cold portal result, revision/map rejection, foreground and failure fallback, source exclusion and disposal.');
