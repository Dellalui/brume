import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {createPackedVoxelLayer} from '../dist/voxel-sector-renderer.mjs';
import {packVoxelSectors} from '../dist/voxel-sector-meshing.mjs';
import {visitResidentVoxelCollision} from '../dist/resident-voxel-collision.mjs';
const map=W.newMap('staged-near','Staged near',256,256);W.prepareBlocks(map);map.objects=[];
const root=new T.Group(),mock={postMessage(q){this.sent=q},terminate(){}},warmed=[],disposed=new Set();
const layer=createPackedVoxelLayer(root,null,()=>null,{stageNear:true,workerFactory:()=>mock,preflight:{warm(meshes){for(const m of meshes){assert.equal(m.parent,null);warmed.push(m);m.geometry.addEventListener('dispose',()=>disposed.add(m));}}}});
const leaf=(x,y)=>({x,y,z:2,height:1,material:'treeleaves'});
const initial=[leaf(1,1)],incoming=Array.from({length:6},(_,i)=>leaf(32*i+5,8));
const collision=()=>{const out=[];visitResidentVoxelCollision(map,0,200,0,20,(...args)=>out.push(args));return out.sort((a,b)=>a[0]-b[0]);};
assert(layer.prepare(map,'live',[],initial,true,false));assert(layer.commit(map,'live'));
const live=root.children.slice(),oldCollision=collision();assert.equal(oldCollision.length,1);
function submit(key,blocks){
 assert(!layer.prepare(map,key,[],blocks,true,false,true));const q=mock.sent;
 mock.onmessage({data:{id:q.id,plans:packVoxelSectors([],()=>null,blocks,{size:q.size,known:q.known}),ms:1}});
}
submit('incoming',incoming);
assert(!layer.prepare(map,'incoming',[],incoming,true,false,true),'more than two changed sectors require multiple slices');
assert(layer.stats().packedVoxelStagePending>0);
assert.deepEqual(root.children,live);assert.deepEqual(collision(),oldCollision);
let slices=0;
while(!layer.prepare(map,'incoming',[],incoming,true,false,true)){
 assert(++slices<20);assert.deepEqual(root.children,live);assert.deepEqual(collision(),oldCollision);
}
assert.equal(layer.stats().packedVoxelStageSectors,6);
assert.equal(layer.stats().packedVoxelStagePending,0);
assert(warmed.length>0&&warmed.every(m=>m.parent===null));
const plans=packVoxelSectors([],()=>null,incoming,{size:32});
assert(layer.commit(map,'incoming'));assert(layer.isCurrent(map,'incoming'));
assert.equal(layer.stats().packedVoxelFaces,plans.reduce((n,p)=>n+p.faces,0));
assert.equal(layer.stats().packedVoxelBytes,plans.reduce((n,p)=>n+p.bytes,0));
assert(warmed.every(m=>root.children.includes(m)),'same detached geometry is published');
assert.equal(collision().length,6);assert.deepEqual(collision().map(a=>a[0]),incoming.map(b=>b.x+.5));
assert.equal(Object.keys(map.blocks).length,0);
const before=root.children.slice(),beforeCollision=collision(),start=warmed.length;
const obsolete=incoming.map(b=>leaf(b.x,b.y+1));submit('obsolete',obsolete);
assert(!layer.prepare(map,'obsolete',[],obsolete,true,false,true));
const abandoned=warmed.slice(start);assert(abandoned.length>0);
layer.cancelPreparation(true);
assert(abandoned.every(m=>disposed.has(m)),'cancel frees unpublished buffers');
assert.deepEqual(root.children,before);assert.deepEqual(collision(),beforeCollision);
const syncBefore=layer.stats().packedVoxelSyncPacks;
assert(layer.prepare(map,'destroyed',[],[],true,false),'live destruction never waits on detached staging');
assert(layer.commit(map,'destroyed'));assert.equal(root.children.length,0);assert.equal(collision().length,0);
assert.equal(layer.stats().packedVoxelSyncPacks,syncBefore+1);
layer.dispose();
console.log('PASS: paced near voxel staging, detached GPU preflight, exact geometry and atomic collision publication, stale staging disposal and immediate destruction.');
