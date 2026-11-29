import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {beginImpactJournal,finishImpactJournal} from '../dist/impact-edit-journal.mjs';
import {createProxyObjectSignatures} from '../dist/horizon-revisions.mjs';
import {createLiquidCache,deriveLiquids} from '../dist/liquid-flow.mjs';
import {blockObject} from '../dist/construction.mjs';
import {createChunkOcclusionCache,buildBlockOcclusion} from '../dist/block-occlusion.mjs';
import {applyImpactBatch,planImpact} from '../dist/throw-effects.mjs';
const map=W.newMap('impact-journal','Impact journal',64,64);W.prepareBlocks(map);
map.buildRevision=0;map.forestBuildRevision=0;map.ground={};
const makeTree=(id,x)=>({...W.newObject('tree',x,52,id),naturalTreeSite:id,baseZ:0,treeGraph:[[0,0,0,.2,-1,'round'],[0,0,3,.1,0,'round']]});
const a=makeTree('a',50),b=makeTree('b',52);map.objects=[blockObject('water',5,5,0,1,1,1,0,'water'),a,b];
const get=createLiquidCache(),initial=get(map,W,'mj'),memo=createProxyObjectSignatures();
let epoch=1;memo.begin({map,terrainEpoch:epoch});const aid=memo.get(a),bid=memo.get(b);
map.objects.push(makeTree('promoted',54));map.buildRevision++;map.forestBuildRevision++;
const token=beginImpactJournal(map,epoch);a.treeGraph[1][2]=2;map.buildRevision++;epoch++;
const changes={voxels:[],objects:[],ground:0,groundColumns:[],addedVoxels:[],treesCut:[a.id],treesRemoved:[]};
const edit=finishImpactJournal(map,epoch,token,changes);assert(edit);
assert.equal(get(map,W,'mj',edit),initial,'tree-only mutation cannot affect hydraulics');assert.equal(get.stats().liquidSolves,1);assert.deepEqual(initial,deriveLiquids(map,W,'mj'));
memo.begin({map,terrainEpoch:epoch},edit);assert.notEqual(memo.get(a),aid);assert.equal(memo.get(b),bid,'forest-only append must not invalidate surviving graph signatures');
memo.begin({map,terrainEpoch:epoch});assert.equal(memo.get(b),bid,'same revision retains verified proof during staged preparation');
const removalToken=beginImpactJournal(map,epoch);map.objects=map.objects.filter(o=>o!==a);map.buildRevision++;epoch++;
const removal=finishImpactJournal(map,epoch,removalToken,{...changes,objects:[a.id],treesCut:[],treesRemoved:[a.id]});assert(removal?.removedTreesOnly);
assert.equal(get(map,W,'mj',removal),initial);assert.deepEqual(initial,deriveLiquids(map,W,'mj'));
const remoteToken=beginImpactJournal(map,epoch);assert(W.digGround(map,59,59));map.buildRevision++;epoch++;
const remote=finishImpactJournal(map,epoch,remoteToken,{...changes,ground:1,groundColumns:['59,59'],treesCut:[]});assert(remote);assert.equal(get(map,W,'mj',remote),initial,'remote terrain change outside the liquid dependency columns retains the solution');assert.deepEqual(get(map,W,'mj'),deriveLiquids(map,W,'mj'));
const stale=beginImpactJournal(map,epoch);map.blockRevision++;map.buildRevision++;epoch++;assert.equal(finishImpactJournal(map,epoch,stale,changes),null,'untracked revisions cannot reuse caches');
const invalid={...W.newObject('tree',4,4,'invalid'),treeGraph:[[0,0,0,9,-1,'round']]};map.objects.push(invalid);
const withInvalid=planImpact(map,{x:4,y:4,z:2},{power:2},W);assert(!withInvalid.trees.some(t=>t.id===invalid.id));
const p={x:35,y:35,z:0};let blastToken;const result=applyImpactBatch(map,[{point:p,item:{power:3}}],W,()=>blastToken=beginImpactJournal(map,epoch));if(result.changed){map.buildRevision++;epoch++;assert(finishImpactJournal(map,epoch,blastToken,result.changes));}
const mixed=W.newMap('mixed','Mixed',64,64);W.prepareBlocks(mixed);mixed.ground={};assert(W.setBlock(mixed,1,1,0,'stone',.5));
const occ=createChunkOcclusionCache();occ.collect(mixed,{epoch:0});const old=occ.beginRemoval(mixed,0);assert(old);
for(const x of [20,21]){assert(W.digGround(mixed,x,20));assert(W.setBlock(mixed,x,20,-.5,'dirt',.5));}
mixed.buildRevision=1;const journal={voxels:[],objects:[],ground:2,groundColumns:['20,20','21,20'],addedVoxels:['20,20,-0.5','21,20,-0.5']};
assert(occ.finishRemoval(mixed,1,old,journal,()=>{},true),'verified mixed multi-column journal');assert.deepEqual(occ.collect(mixed,{epoch:1}),buildBlockOcclusion(mixed));assert.equal(occ.stats().occlusionIndexBuilds,1);
console.log('PASS: exact impact journal, forest append, changed tree signatures, hydraulic parity, and conservative stale edit fallback.');

// A batch can create partial soil, replace its interval, then remove a
// transient voxel. The operation journal remains exact; its final columns
// are authoritative even when addedVoxels includes the same id twice.
const churn=W.newMap('churn','Repeated lateral cuts',64,64);W.prepareBlocks(churn);churn.ground={};churn.objects=[];
for(let x=1;x<5;x++)for(let y=1;y<5;y++)for(let z=0;z<3;z++)W.setBlock(churn,x,y,z,'stone');
const ccache=createChunkOcclusionCache();ccache.collect(churn,{epoch:1});
const ct=ccache.beginRemoval(churn,1),jt=beginImpactJournal(churn,1);assert(ct);
assert(W.digGround(churn,20,20));assert(W.setBlock(churn,20,20,-.5,'dirt',.5));
assert(W.setBlock(churn,20,20,-.5,null));assert(W.setBlock(churn,20,20,-.5,'stone',.5));
assert(W.setBlock(churn,20,20,0,'stone'));assert(W.setBlock(churn,20,20,0,null));
churn.buildRevision=(churn.buildRevision||0)+1;
const churnChanges={ground:1,groundColumns:['20,20'],voxels:['20,20,-0.5','20,20,0'],addedVoxels:['20,20,-0.5','20,20,-0.5','20,20,0'],objects:[],treesCut:[],treesRemoved:[]};
assert(finishImpactJournal(churn,2,jt,churnChanges));assert(ccache.finishRemoval(churn,2,ct,churnChanges,()=>{},true));
assert.deepEqual(ccache.collect(churn,{epoch:2}),buildBlockOcclusion(churn));assert.equal(ccache.stats().occlusionIndexBuilds,1);assert.equal(ccache.stats().occlusionGridPromotions,1);assert.equal(ccache.stats().occlusionFinalColumnPatches,1);
// Verify a second cut replacing an existing interval, without a separately
// logged removal (setBlock performs that overlap replacement internally).
const ct2=ccache.beginRemoval(churn,2),jt2=beginImpactJournal(churn,2);
assert(W.digGround(churn,20,20));assert(W.setBlock(churn,20,20,-.5,'glass',1));churn.buildRevision++;
const c2={...churnChanges,voxels:[],addedVoxels:['20,20,-0.5']};
assert(finishImpactJournal(churn,3,jt2,c2));assert(ccache.finishRemoval(churn,3,ct2,c2,()=>{},true));assert.deepEqual(ccache.collect(churn,{epoch:3}),buildBlockOcclusion(churn));assert.equal(ccache.stats().occlusionIndexBuilds,1);
console.log('PASS: final-column reconciliation for overlapping and transient impact voxels; exact partial-grid promotion.');
