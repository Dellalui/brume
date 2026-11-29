import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {normalizeGeneration,primeNaturalTerrain} from '../dist/terrain-generator.mjs';
import {createLiquidCache,deriveLiquids} from '../dist/liquid-flow.mjs';
import {createLiquidPublication} from '../dist/liquid-publication.mjs';
import {blockObject} from '../dist/construction.mjs';
import {createProxyObjectSignatures,horizonProxyKey} from '../dist/horizon-revisions.mjs';
import {capture,materialize} from '../dist/history.mjs';

// The actual progressive publisher cannot drop the old water or show
// both versions while the replacement is incomplete or superseded.
const live=new Set(),disposed=new Set(),make=b=>({id:b.id}),pub=createLiquidPublication({make,add:m=>live.add(m),remove:m=>{assert(live.delete(m));disposed.add(m)},dispose:m=>{assert(!live.has(m));disposed.add(m)}});
const ids=()=>[...live].map(m=>m.id),steps=(...ids)=>ids.map(id=>[{id,positions:[0,0,0]}])[Symbol.iterator]();
pub.start(steps('old-a','old-b'));pub.drain(Infinity);assert.deepEqual(ids(),['old-a','old-b']);
const old=[...live];pub.start(steps('new-a','new-b'),true);assert(pub.drain(Infinity,1));assert.deepEqual([...live],old);assert.equal(pub.stats().staged,1);
pub.start(steps('latest-a','latest-b'),true);assert.equal(pub.stats().cancels,1);assert(pub.drain(Infinity,1));assert.deepEqual([...live],old);
pub.drain(Infinity);assert.deepEqual(ids(),['latest-a','latest-b']);assert(old.every(m=>disposed.has(m)));assert.equal(pub.stats().swaps,1);
pub.start(steps('other-region'),false);assert.equal(live.size,0);pub.drain(Infinity);assert.deepEqual(ids(),['other-region']);pub.clear();assert.equal(live.size,0);

// Mixed ordinary water and a natural reservoir: a distant terrain-only
// edit skips the solve, but a new bank opening or flow dependency never does.
const map=W.newMap('deps','Dependencies',64,64);W.prepareBlocks(map);map.objects=[];
map.terrainGenerator=normalizeGeneration({version:5,seed:'deps',vegetation:0});
primeNaturalTerrain(map,0,0,64,64,i=>{const x=i%64,y=Math.floor(i/64),wet=x===10&&y===10;return {height:wet? -3:2,water:wet?0:null,material:'grass',biome:wet?'lake':'plains',tint:'#ffffff',temperature:.5,humidity:.5,erosion:.5,continentalness:.2,mountain:0,drainage:0};});
map.objects.push(blockObject('water',20,20,3,1,1,1,0,'spring'));
for(let i=0;i<3;i++)W.digGround(map,11,10);
const cache=createLiquidCache(),initial=cache(map,W,'mj');assert(initial.reservoir.runs>0&&initial.sourceCount===1);
function dig(x,y){
 const previousBlockRevision=map.blockRevision||0,previousBuildRevision=map.buildRevision||0;
 assert(W.digGround(map,x,y));map.buildRevision=previousBuildRevision+1;
 const result=cache(map,W,'mj',{map,manualRemoval:true,previousBlockRevision,previousBuildRevision,blockRevision:map.blockRevision||0,buildRevision:map.buildRevision,changes:{voxels:[],objects:[],ground:1,groundColumns:[x+','+y]}});
 assert.deepEqual(result,deriveLiquids(map,W,'mj'),'dependency path must agree with complete solve');
 return result;
}
assert.equal(dig(55,55),initial);assert.equal(dig(55,55),initial);assert.equal(cache.stats().liquidRemovalReuses,2);assert.equal(cache.stats().liquidSolves,1);
dig(20,20);assert.equal(cache.stats().liquidSolves,2,'source column must be solved');
dig(9,10);dig(9,10);const opened=dig(9,10);assert(opened.reservoir.runs>initial.reservoir.runs,'new independent bank seed must solve');
// A solid placement far from both the spring and the reservoir also
// reuses the exact solution; a placement at the open bank cannot.
function place(x,y,z){
 const previousBlockRevision=map.blockRevision||0,previousBuildRevision=map.buildRevision||0,o=blockObject('stone',x,y,z,1,1,1,0,'solid-'+x+','+y);
 map.objects.push(o);map.buildRevision=previousBuildRevision+1;
 const r=cache(map,W,'mj',{map,placementOnly:true,addedObjects:[o],previousBlockRevision,previousBuildRevision,blockRevision:map.blockRevision||0,buildRevision:map.buildRevision});
 assert.deepEqual(r,deriveLiquids(map,W,'mj'));return r;
}
assert.equal(place(55,54,3),opened);
assert.notEqual(place(11,10,-1),opened);
const t={...W.newObject('tree',50,50,'tree'),treeGraph:[[0,0,0,.2,-1],[0,0,3,.1,0]]};
map.objects.push(t);map.buildRevision++;
const memo=createProxyObjectSignatures(),region={origin:{x:32,y:32},cell:()=>true,object:()=>false},opts={map,terrainEpoch:1},key=()=>horizonProxyKey(opts,region,100,'terrain',memo);
const before=key(),reads=memo.stats().reads;
function impact(cut){const rev=map.buildRevision,block=map.blockRevision||0,epoch=opts.terrainEpoch;map.buildRevision++;opts.terrainEpoch++;return {map,from:epoch,to:opts.terrainEpoch,previousBuildRevision:rev,buildRevision:map.buildRevision,previousBlockRevision:block,blockRevision:block,changes:{treesCut:cut}};}
assert.equal(horizonProxyKey(opts,region,100,'terrain',memo,impact([])),before);
// Water source signatures may be reread; the surviving tree must be a hit.
assert(memo.stats().hits>0);t.treeGraph[1][2]=2;
assert.notEqual(horizonProxyKey(opts,region,100,'terrain',memo,impact([t.id])),before);
// Snapshots preserve exact undo including dense tuples, sparse arrays,
// custom enumerable properties and in-place mutations.
const world={trees:[t],sparse:[1,,3],dense:[1,2,3]};
const a=capture(world);assert.equal(a,capture(world));t.treeGraph[1][2]=1;world.dense[1]=4;world.sparse[1]=undefined;world.dense.extra='x';
const b=capture(world);assert.equal(a.trees[0].treeGraph[1][2],2);assert.equal(b.trees[0].treeGraph[1][2],1);assert.equal(b.dense.extra,'x');assert(Object.hasOwn(b.sparse,1));assert.deepEqual(materialize(b),structuredClone(world));
world.dense[0]=9;assert.equal(capture(world).dense.extra,'x');
world.sparse.length=8;assert.equal(capture(world).sparse.length,8);
delete world.dense.extra;assert.deepEqual(materialize(capture(world)),structuredClone(world));
console.log('PASS: atomic liquid replacement/cancellation, exact distant hydraulic removal reuse, impacted tree signature and immutable tuple undo.');
