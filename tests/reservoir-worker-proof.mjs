import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {normalizeGeneration,primeNaturalTerrain,hasGeneratedTerrain} from '../dist/terrain-generator.mjs';
import {createLiquidCache,deriveLiquids,isLiquid,outsideRemovalDependencies} from '../dist/liquid-flow.mjs';
import {createDeferredReservoirCache} from '../dist/deferred-reservoir-cache.mjs';
import {beginImpactJournal,finishImpactJournal,finishManualRemovalJournal} from '../dist/impact-edit-journal.mjs';
const m=W.newMap('worker-proof','Proof',64,64);W.prepareBlocks(m);m.objects=[];m.ground={};
m.terrainGenerator=normalizeGeneration({version:5,seed:'worker-proof',vegetation:0});
primeNaturalTerrain(m,0,0,64,64,i=>{const x=i%64,y=Math.floor(i/64),wet=x===10&&y===10,basin=x>=12&&x<42&&y>=10&&y<40;return {height:wet||basin?-3:2,water:wet?0:null,material:'grass',biome:wet?'lake':'plains',tint:'#ffffff',temperature:.5};});
for(let i=0;i<3;i++)assert(W.digGround(m,11,10));
let epoch=0,seq=0;const tasks=new Map(),posts=[];
const worker={postMessage(q){posts.push(q);},terminate(){}};
const sync=createLiquidCache(),background=createLiquidCache();
const get=createDeferredReservoirCache({solve:sync,generated:hasGeneratedTerrain,isLiquid,canReuseRemoval:outsideRemovalDependencies,workerFactory:()=>worker,deferTask:(fn,delay)=>{tasks.set(++seq,{fn,delay});return seq;},cancelTask:id=>tasks.delete(id)});
function dig(x,y,manual){
 const token=beginImpactJournal(m,epoch);assert(W.digGround(m,x,y));m.buildRevision=(m.buildRevision||0)+1;epoch++;
 const changes={voxels:[],objects:[],ground:1,groundColumns:[x+','+y],addedVoxels:[]};
 const edit=(manual?finishManualRemovalJournal:finishImpactJournal)(m,epoch,token,changes);assert(edit);return edit;
}
const old=get(m,W,'mj');assert(old.cells.length>512,'test needs a large connected reservoir');
assert.equal(get(m,W,'mj',dig(60,60,false),true),old);
const scheduled=[...tasks].find(([,v])=>v.delay===0);assert(scheduled);tasks.delete(scheduled[0]);scheduled[1].fn();assert.equal(posts.length,1);
const result=background(m,W,'mj'),proof=background.proof(m);assert(proof.dependencies instanceof Set);
worker.onmessage({data:structuredClone({id:posts[0].id,result,proof})});
const published=get(m,W,'mj',null,true);assert.deepEqual(published,deriveLiquids(m,W));
for(const [x,y]of [[59,60],[58,60]]){
 assert.equal(get(m,W,'mj',dig(x,y,true),true),published);
 assert.deepEqual(published,deriveLiquids(m,W),'proof reuse equals exact full solve');
}
assert.equal(get.stats().liquidWorkerProofReuses,2);
assert.equal(sync.stats().liquidSolves,1,'main cache does not rescan after worker proof reuse');
const changed=get(m,W,'mj',dig(12,10,true),true);assert.deepEqual(changed,deriveLiquids(m,W));
assert.equal(get.stats().liquidWorkerProofReuses,2,'intersecting manual removal must not reuse proof');
assert.equal(sync.stats().liquidSolves,2);
console.log('PASS: exact worker reservoir dependency proof survives distant manual edits; intersecting edits solve synchronously.');
