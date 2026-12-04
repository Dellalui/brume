import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createNearVoxelPlanCache,createPackedVoxelLayer} from '../dist/voxel-sector-renderer.mjs';
import {packVoxelSectors} from '../dist/voxel-sector-meshing.mjs';
import {visitResidentVoxelCollision} from '../dist/resident-voxel-collision.mjs';

const cache=createNearVoxelPlanCache(),recipe=()=>null;
const blocks=[{x:5,y:8,z:2,height:1,material:'stone'},{x:37,y:8,z:2,height:1,material:'oak'},{x:69,y:8,z:2,height:.5,material:'stone'}];
const map={},root=new T.Group(),mock={postMessage(q){this.sent=structuredClone(q)},terminate(){}};
const layer=createPackedVoxelLayer(root,null,recipe,{nearPlanCache:cache,workerFactory:()=>mock});
assert(!layer.prepare(map,'worker',[],blocks,true,false,true));
const misses=cache.stats().packedVoxelPlanCacheMisses;
for(let i=0;i<100;i++)assert(!layer.prepare(map,'worker',[],blocks,true,false,true));
assert.equal(cache.stats().packedVoxelPlanCacheMisses,misses,'polling a submitted key does not repeat cache lookup');
const q=mock.sent,plans=packVoxelSectors(q.sites,recipe,q.blocks,{size:q.size,known:q.known,cluster:q.cluster});
mock.onmessage({data:{id:q.id,plans:structuredClone(plans),ms:2}});
assert(layer.prepare(map,'worker',[],blocks,true,false,true));
assert(layer.commit(map,'worker'));
assert.equal(cache.stats().packedVoxelPlanCacheEntries,1);
layer.dispose();assert.equal(root.children.length,0);

const other={},dest=new T.Group(),next=createPackedVoxelLayer(dest,null,recipe,{nearPlanCache:cache,workerFactory:()=>{throw Error('cache hit must not request worker')}});
const collisions=()=>{const out=[];visitResidentVoxelCollision(other,0,100,0,16,(...a)=>out.push(a));return out.sort((a,b)=>a[0]-b[0]);};
assert(next.prepare(other,'return',[],structuredClone(blocks),false,false));
assert.equal(next.stats().packedVoxelSyncPacks,0);
assert.equal(dest.children.length,0);assert.equal(collisions().length,0);
assert(next.commit(other,'return'));
assert.equal(cache.stats().packedVoxelPlanCacheHits,1);
assert.deepEqual(collisions().map(a=>a[0]),[5.5,37.5,69.5]);
assert(dest.children.every(m=>!m.castShadow),'cached geometry does not retain previous render policy');
assert.equal(next.stats().packedVoxelFaces,plans.reduce((n,p)=>n+p.faces,0));

// One changed block: the complete key must miss, but exact other sectors
// can reuse the immutable packed arrays and collision runs.
const edited=blocks.map(b=>({...b}));edited[1].height=.5;
const fresh=packVoxelSectors([],recipe,edited,{size:32});
const reused=packVoxelSectors([],recipe,edited,{size:32,retainedSector:cache.findSector});
assert.deepEqual(reused,fresh);
const byKey=new Map(plans.map(p=>[p.key,p]));
assert(reused.some(p=>p.signature===byKey.get(p.key)?.signature&&p.groups[0].data===cache.findSector(p.key,p.signature).groups[0].data));
assert(cache.stats().packedVoxelPlanCacheSectorHits>=2);
assert.equal(cache.get(cache.key(recipe,[],edited,true)),null);
assert(next.prepare(other,'edit',[],edited,false,false));
assert(next.commit(other,'edit'));
assert.equal(collisions().find(a=>a[0]===37.5)[4],.5);
assert.equal(next.stats().packedVoxelFaces,fresh.reduce((n,p)=>n+p.faces,0));
next.dispose();assert.equal(collisions().length,0);

const small=createNearVoxelPlanCache({budget:4096,limit:2}),p=[{key:'32:0,0',signature:'exact',groups:[{data:new Uint16Array(8)}]}];
assert(small.remember('a',p));assert(small.remember('b',p));
assert(small.get('a'));assert(small.remember('c',p));assert.equal(small.get('b'),null);
assert(!small.remember('incomplete',[{reuse:true}]));
assert(!small.remember('large',[{groups:[{data:new Uint16Array(16384)}]}]));
assert.equal(small.key(recipe,[{x:NaN}],[],true),null);
assert.notEqual(cache.key(recipe,[],blocks,true),cache.key(()=>null,[],blocks,true));
assert(small.stats().packedVoxelPlanCacheBytes<=4096);
cache.clear();assert.equal(cache.stats().packedVoxelPlanCacheBytes,0);
console.log('PASS: bounded exact near-worker cache, cross-scene reuse without synchronous packing, partial sector parity, atomic current collisions and budget/invalid-input rejection.');
