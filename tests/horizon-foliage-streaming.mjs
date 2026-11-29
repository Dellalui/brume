import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createHorizonFoliage,buildHorizonFoliageBatches,foliageBatchTransfers,snapshotHorizonFoliage,HORIZON_FOLIAGE_PROTOCOL} from '../dist/horizon-foliage.mjs';
const region={origin:{x:0,y:0}},opts={map:{renderSettings:{far:80}},localVideo:{lod:'max'}};
const tree=(id,x)=>({o:{id,treeConfig:{key:'oak',foliageStyle:'dense',foliageDensity:1,foliageStart:0,foliageColor:'#496b32'},treeGraph:[[0,0,0,.2,-1],[0,0,3,.1,0],[1,0,4,.05,1]],facing:0},p:{x,y:0},z:0,dist:x});
const trees=[tree('a',100),tree('b',350)],input=snapshotHorizonFoliage(trees,opts,region);
const batches=[...buildHorizonFoliageBatches(input)].filter(Boolean);
assert(batches.length>=2,'spatial batches');
const total=batches.reduce((n,b)=>n+b.triangles,0);assert(total>0&&total<=700000);
for(const b of batches){assert(b.index.length===b.triangles*3);assert(foliageBatchTransfers(b).every(a=>a instanceof ArrayBuffer));assert(b.bounds.every(Number.isFinite));}
// Every leafy tree must get a representation under a tight budget,
// including the far end of the list. A deliberately bare tree stays bare.
const crowded=Array.from({length:100},(_,i)=>tree('crowded'+i,100+i*2));
const bare=tree('bare',500);bare.o.treeConfig={...bare.o.treeConfig,foliageStyle:'none'};
const cover=[...buildHorizonFoliageBatches({...snapshotHorizonFoliage([...crowded,bare],opts,region),perTreeBudget:24})].filter(Boolean);
const ids=new Set(cover.flatMap(b=>b.spans.map(s=>s.id)));
assert(crowded.every(t=>ids.has(t.o.id)));assert(!ids.has('bare'));
assert(cover.reduce((n,b)=>n+b.triangles,0)<=crowded.length*24);
let worker,notified=0,warmed=0;
const group=new T.Group(),layer=createHorizonFoliage(group,{workerFactory:()=>worker={postMessage(v){this.sent=v},terminate(){this.dead=true}},onReady:()=>notified++,preflight:{warm(ms){assert.equal(ms.length,1);assert.equal(ms[0].parent,null);warmed++;}}});
const visibleIds=()=>new Set(group.children.filter(m=>m.visible).flatMap(m=>m.userData.horizonFoliageTreeIds));
function complete(){
 const w=worker,req=w.sent;assert.equal(req.protocol,HORIZON_FOLIAGE_PROTOCOL);
 const results=[...buildHorizonFoliageBatches(req.input)].filter(Boolean);
 const prior=warmed;for(const batch of results)w.onmessage({data:{id:req.id,protocol:req.protocol,batch}});
 w.onmessage({data:{id:req.id,protocol:req.protocol,done:true}});
 assert.equal(warmed,prior,'worker handler must not upload');
 for(let i=0;i<Math.max(1,results.length);i++){const n=warmed;layer.advance();assert(warmed-n<=1);}
}
assert(layer.rebuild(trees,opts,region));assert.equal(group.children.length,0);
complete();assert(visibleIds().has('a'));const firstMesh=group.children.find(m=>m.userData.horizonFoliageTreeIds.includes('a'));
complete();assert(visibleIds().has('b'));assert.equal(layer.stats().horizonFoliageTriangles,total);
const shifted={origin:{x:16,y:0}};
assert.equal(layer.rebuild(trees.map(t=>({...t,dist:t.dist-16})),opts,shifted),false,'small motion reuses stable sectors');
const c=tree('c',370),w=worker;
assert(layer.rebuild([...trees,c],opts,shifted));
assert(visibleIds().has('a')&&visibleIds().has('b'),'keep unaffected canopy while worker runs');
assert(group.children.includes(firstMesh));assert(!w.dead);
assert(layer.rebuild([trees[0],c],opts,shifted));
assert(!visibleIds().has('b'),'removed or near-resident tree is masked immediately');
assert(visibleIds().has('a'));assert(!w.dead,'overlapping requests do not terminate the worker');
complete();assert(visibleIds().has('a')&&visibleIds().has('c'));assert(!visibleIds().has('b'));
while(layer.stats().horizonFoliagePending)complete();
assert(group.children.includes(firstMesh));assert(notified>0);
assert(layer.rebuild(trees,opts,region));const stale=worker.sent,staleWorker=worker;
assert(layer.rebuild([],opts,region));assert(staleWorker.dead,'cancel wholly obsolete running generation');
staleWorker.onmessage({data:{id:stale.id,protocol:stale.protocol,batch:batches[0]}});
assert.equal(layer.advance(),false);assert.equal(group.children.length,0);layer.dispose();
const fallback=createHorizonFoliage(new T.Group(),{workerFactory:()=>null,onReady:()=>{}});
fallback.rebuild(trees,opts,region);assert.equal(fallback.stats().horizonFoliageTriangles,0);
for(let i=0;i<100&&fallback.stats().horizonFoliagePending;i++)fallback.advance();
assert.equal(fallback.stats().horizonFoliageTriangles,total);fallback.dispose();
const experimentalOpts={...opts,localVideo:{...opts.localVideo,forestLOD:'extreme'}};
const fixedRoot=new T.Group(),fixed=createHorizonFoliage(fixedRoot);
const experimentalInput=snapshotHorizonFoliage(trees,experimentalOpts,region);
assert.equal(experimentalInput.extreme,true);
const cheap=[...buildHorizonFoliageBatches({...experimentalInput,perTreeBudget:12})].filter(Boolean);
assert(cheap.every(b=>b.canopy));assert(cheap.reduce((n,b)=>n+b.triangles,0)<=trees.length*12);
assert.deepEqual(new Set(cheap.flatMap(b=>b.spans.map(s=>s.id))),new Set(trees.map(t=>t.o.id)));
assert(fixed.rebuild(trees,experimentalOpts,region));
assert(fixed.stats().horizonFoliageTriangles>0&&fixed.stats().horizonFoliageTriangles<=trees.length*12);
const previousMeshes=fixedRoot.children.slice();
assert.equal(fixed.rebuild(trees.map(t=>({...t,dist:t.dist+600})),experimentalOpts,{origin:{x:600,y:0}}),false,'fixed diagnostic ignores distance-band changes');
assert.deepEqual(fixedRoot.children,previousMeshes);
assert(fixed.rebuild(trees,opts,region),'normal mode is still available');
assert.equal(fixed.stats().horizonFoliageTriangles,total);
const lowOpts={...opts,localVideo:{...opts.localVideo,forestLOD:'low'}},offOpts={...opts,localVideo:{...opts.localVideo,forestLOD:'off'}};
assert(fixed.rebuild(trees,lowOpts,region));assert(fixed.stats().horizonFoliageTriangles>0&&fixed.stats().horizonFoliageTriangles<=trees.length*24);
assert.equal(fixed.rebuild(trees.map(t=>({...t,dist:t.dist+600})),lowOpts,{origin:{x:600,y:0}}),false);
assert(fixed.rebuild(trees,offOpts,region));assert.equal(fixedRoot.children.length,0);assert.equal(fixed.stats().horizonFoliageTriangles,0);
assert(fixed.rebuild(trees,opts,region));assert.equal(fixed.stats().horizonFoliageTriangles,total);fixed.dispose();
let pendingWorker;const pendingRoot=new T.Group(),pendingLayer=createHorizonFoliage(pendingRoot,{workerFactory:()=>pendingWorker={postMessage(v){this.sent=v},terminate(){this.dead=true}},onReady(){}});
pendingLayer.rebuild(trees,opts,region);const inFlight=pendingWorker.sent;
pendingLayer.rebuild(trees,offOpts,region);assert(pendingWorker.dead);
pendingWorker.onmessage({data:{id:inFlight.id,protocol:inFlight.protocol,batch:batches[0]}});
assert.equal(pendingLayer.advance(),false);assert.equal(pendingRoot.children.length,0);assert.equal(pendingLayer.stats().horizonFoliagePending,0);pendingLayer.dispose();

console.log('PASS: transferable spatial foliage batches, one publication per frame, reuse, cancellation and cooperative fallback.');
