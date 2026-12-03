import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {normalizeGeneration,hasGeneratedTerrain,primeNaturalTerrain} from '../dist/terrain-generator.mjs';
import {createLiquidCache,deriveLiquids,isLiquid,outsideRemovalDependencies} from '../dist/liquid-flow.mjs';
import {createDeferredReservoirCache} from '../dist/deferred-reservoir-cache.mjs';
import {solveReservoirJob} from '../dist/liquid-worker.mjs';

function terrain(id){
 const m=W.newMap(id,id,64,64);W.prepareBlocks(m);m.objects=[];m.ground={};
 m.terrainGenerator=normalizeGeneration({version:5,seed:id,vegetation:0});
 for(let y=20;y<60;y++)for(let x=20;x<60;x++)m.ground[x+','+y]=1;
 return m;
}
// The real worker protocol, including structured clone, must install the
// exact hydraulic cache before the portal scene becomes the foreground.
const m=terrain('cold-handoff'),sync=createLiquidCache(),tasks=new Map(),posts=[];
let serial=0;
const worker={postMessage(q){posts.push(structuredClone(q));},terminate(){}};
const get=createDeferredReservoirCache({solve:sync,generated:hasGeneratedTerrain,isLiquid,canReuseRemoval:outsideRemovalDependencies,workerFactory:()=>worker,deferTask:(fn,delay)=>{tasks.set(++serial,{fn,delay});return serial;},cancelTask:id=>tasks.delete(id)});
const run=()=>{const t=[...tasks].find(([,v])=>v.delay===0);assert(t);tasks.delete(t[0]);t[1].fn();};
assert(get.prepareCold(m,'mj'));run();assert.equal(posts.length,1);assert(posts[0].adoptFrontier);
const reply=structuredClone(solveReservoirJob(posts[0]));
assert(reply.frontier.values instanceof Map);assert(reply.frontier.candidates instanceof Set);
worker.onmessage({data:reply});
assert(!get.prepareCold(m,'mj'));assert.equal(get(m,W,'mj'),reply.result);
assert.deepEqual(reply.result,deriveLiquids(m,W));
assert(!get.waterOnly(m),'foreground collision policy remains exact');
assert.equal(sync.stats().liquidFrontierAdoptions,1);
assert.equal(sync.stats().liquidFrontierAdoptEntries,1600);
assert.equal(sync.stats().liquidSolves,0);
assert.equal(get.stats().liquidWorkerFrontierAdopted,1);
m.ground['20,20']=0;m.blockRevision++;
assert.deepEqual(get(m,W,'mj'),deriveLiquids(m,W));
assert.equal(sync.stats().liquidFrontierBuilds,0,'no cold global rescan on first foreground edit');
assert.equal(sync.stats().liquidFrontierDiffChanges,1);
assert(sync.stats().liquidFrontierChecks<=5);
assert(!sync.adoptReservoirState(m,'mj',reply.result,reply.frontier,reply.proof),'old revision rejected');
assert(!Object.hasOwn(solveReservoirJob({id:99,map:structuredClone(m),mode:'mj'}),'frontier'),'normal impacts do not clone a full frontier');
get.dispose();

// A deterministic artificial lake ensures that a NEW bank opened after
// handoff is discovered, not merely that the old dry result is retained.
const lake=terrain('cold-bank');
primeNaturalTerrain(lake,0,0,64,64,i=>{const wet=i%64===10&&Math.floor(i/64)===10;return {height:wet?-3:2,water:wet?0:null,material:'grass',biome:wet?'lake':'plains',tint:'#ffffff',temperature:.5};});
const background=createLiquidCache(),foreground=createLiquidCache(),old=background(lake,W,'mj');
const snapshot=structuredClone(background.reservoirState(lake)),proof=structuredClone(background.proof(lake));
assert(foreground.adoptReservoirState(lake,'mj',structuredClone(old),snapshot,proof));
lake.ground['11,10']=-1;lake.blockRevision++;
const opened=foreground(lake,W,'mj');
assert.deepEqual(opened,deriveLiquids(lake,W));assert(opened.cells.length>old.cells.length);
assert.equal(foreground.stats().liquidFrontierBuilds,0);assert(foreground.stats().liquidFrontierChecks<=5);
assert(!foreground.adoptReservoirState(lake,'mj',old,snapshot,proof));
console.log('PASS: cold worker frontier handoff, exact first foreground edit, new bank discovery, stale snapshot rejection and bounded transfer protocol.');
