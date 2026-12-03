import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {packVoxelSectors,decodePackedFace} from '../dist/voxel-sector-meshing.mjs';
import {packedSectorGeometry,patchPackedVoxelShader,createPackedVoxelLayer,packedVisiblePrefix} from '../dist/voxel-sector-renderer.mjs';
import {forestDrawTriangles} from '../dist/forest-clusters.mjs';
const block=(x,y,z=0,height=1,material='stone')=>({x,y,z,height,material});
const b=[block(31,0),block(32,0),block(32,1,.5,.5,'oak')];
function coverage(plans){
 const faces=[];
 for(const p of plans)for(const g of p.groups)for(let i=0;i<g.data.length;i+=4){
  const {x,y,z,dir,w,h}=decodePackedFace(g.data,i,p);
  for(let u=0;u<w;u++)for(let v=0;v<h;v++)faces.push([g.kind,dir,x+(dir>=2?u:0),y+(dir<2?u:dir>=4?v:0),z+(dir<4?v:0)].join(','));
 }
 return faces.sort();
}
function reference(blocks){
 const cells=new Map(),faces=[];
 for(const b of blocks)for(let j=0;j<b.height*2;j++)cells.set([b.x,b.y,b.z*2+j].join(','),b.material);
 const dirs=[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]];
 for(const [k,m]of cells){const [x,y,z]=k.split(',').map(Number);for(let dir=0;dir<6;dir++){const [dx,dy,dz]=dirs[dir];const neighbor=cells.get([x+dx,y+dy,z+dz].join(',')),cutout=k=>['treeleaves','darktreeleaves'].includes(k);if(!neighbor||cutout(neighbor)&&!cutout(m))faces.push([m,dir,x+Math.max(0,dx),y+Math.max(0,dy),z+Math.max(0,dz)].join(','));}}
 return faces.sort();
}
const plans=packVoxelSectors([],()=>null,b,{size:32});assert.deepEqual(coverage(plans),reference(b));
assert(plans.every(p=>p.bytes===p.faces*8));assert(plans.every(p=>p.groups.every(g=>g.data instanceof Uint16Array)));
const reused=packVoxelSectors([],()=>null,b,{size:32,known:plans.map(p=>[p.key,p.signature])});assert.equal(reused.filter(p=>p.reuse).length,plans.length);
const solid=[];for(let x=0;x<4;x++)for(let y=0;y<4;y++)for(let z=0;z<4;z++)solid.push(block(x,y,z));
const merged=packVoxelSectors([],()=>null,solid,{size:32});assert.equal(merged.reduce((n,p)=>n+p.faces,0),6);assert.deepEqual(coverage(merged),reference(solid));
let seed=13;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
for(let trial=0;trial<8;trial++){const blocks=[];for(let x=29;x<35;x++)for(let y=-3;y<3;y++)for(let z=-2;z<3;z++)if(rand()<.45)blocks.push(block(x,y,z,rand()<.5?.5:1,rand()<.5?'stone':'treeleaves'));assert.deepEqual(coverage(packVoxelSectors([],()=>null,blocks,{size:32})),reference(blocks));}
const p=merged[0],g=packedSectorGeometry(p,p.groups[0].data,p.groups[0]),m=new T.Mesh(g);assert.equal(forestDrawTriangles(m,g),g.instanceCount*2);assert(!m.isInstancedMesh);
assert.deepEqual(g.boundingBox.min.toArray(),[0,0,0]);assert.deepEqual(g.boundingBox.max.toArray(),[4,4,4]);
const ranges=p.groups[0].ranges,data=p.groups[0].data;
for(const x of [-8,2,10])for(const y of [-8,2,10])for(const z of [-8,2,10]){
 const eye=new T.Vector3(x,y,z),count=packedVisiblePrefix(ranges,eye,data.length/4);
 for(let i=count*4;i<data.length;i+=4){const f=decodePackedFace(data,i,p),v=f.dir<2?eye.x:f.dir<4?eye.z:eye.y,plane=f.dir<2?f.x-p.x:f.dir<4?f.y-p.y:(f.z-p.z)/2;assert(f.dir%2?v<plane:v>plane,'must not skip any potentially visible face');}
}
assert(packedVisiblePrefix(ranges,new T.Vector3(2,10,2),data.length/4)<data.length/4);
const shader={vertexShader:'#include <beginnormal_vertex>\n#include <begin_vertex>\nbrumesSurfaceNormal=normal;\nvec3 tacticalN=normal;'};
patchPackedVoxelShader(shader);assert(shader.vertexShader.includes('attribute vec4 voxelFace;'));assert(shader.vertexShader.includes('objectNormal=voxelNormal();'));assert(shader.vertexShader.includes('transformed=voxelPosition(position.xy)'));assert(shader.vertexShader.includes('tacticalN=voxelNormal()'));
const root=new T.Group(),map={},layer=createPackedVoxelLayer(root,null,()=>null,{workerFactory:()=>null});
assert(!layer.isCurrent(map,'a'));assert(layer.prepare(map,'a',[],solid,true,false));assert(!layer.isCurrent(map,'a'),'prepared buffers are not yet displayed');assert(layer.commit(map,'a'));assert(layer.isCurrent(map,'a'));assert.equal(root.children.length,1);assert.equal(layer.stats().packedVoxelFaces,6);
const mesh=root.children[0];assert(layer.prepare(map,'b',[],solid,true,false));assert(layer.isCurrent(map,'a'));assert(!layer.isCurrent(map,'b'));assert(layer.commit(map,'b'));assert(layer.isCurrent(map,'b'));assert.equal(root.children[0],mesh);assert(layer.stats().batchReuses>0);
assert(layer.prepare(map,'c',[],[],true,false));assert(layer.commit(map,'c'));assert.equal(root.children.length,0);layer.dispose();g.dispose();
console.log('PASS: exact cross-sector voxel faces, half blocks, compact 8-byte quads, reusable geometry and no tree object rendering.');

// A staged near region is built by the same worker protocol as the far
// region, without replacing its currently displayed geometry prematurely.
const mock={postMessage(data){this.sent=data},terminate(){}},asyncRoot=new T.Group(),asyncLayer=createPackedVoxelLayer(asyncRoot,null,()=>null,{workerFactory:()=>mock});
assert(asyncLayer.prepare(map,'live',[],solid,true,false));assert(asyncLayer.commit(map,'live'));
const liveMesh=asyncRoot.children[0];assert(!asyncLayer.prepare(map,'incoming',[],b,true,false,true));assert.equal(mock.sent.size,32);assert.equal(asyncRoot.children[0],liveMesh);
mock.onmessage({data:{id:mock.sent.id,plans:packVoxelSectors([],()=>null,b,{size:32,known:mock.sent.known}),ms:2}});
assert(asyncLayer.prepare(map,'incoming',[],b,true,false,true));assert(asyncLayer.isCurrent(map,'live'));assert(asyncLayer.commit(map,'incoming'));assert(asyncLayer.isCurrent(map,'incoming'));
assert(asyncLayer.prepare(map,'edit',[],[],true,false),'direct edits must not wait on a worker');assert(asyncLayer.commit(map,'edit'));assert.equal(asyncRoot.children.length,0);asyncLayer.dispose();
console.log('PASS: asynchronous incoming near voxel sectors and synchronous live edits.');

// Distant culling groups preserve every greedy quad, byte for byte. The
// collision/sector address and the original face count remain unchanged.
const wide=[];for(const ox of [8,72])for(const oy of [8,72])for(let x=0;x<8;x++)for(let y=0;y<8;y++)wide.push(block(ox+x*2,oy+y*2));
const flat=packVoxelSectors([],()=>null,wide,{size:128,cluster:false}),clustered=packVoxelSectors([],()=>null,wide,{size:128});
assert.equal(flat.length,1);assert.equal(clustered.length,1);assert.equal(flat[0].groups.length,1);assert.equal(clustered[0].groups.length,4);
assert.equal(flat[0].faces,clustered[0].faces);assert.equal(flat[0].bytes,clustered[0].bytes);
const quads=plans=>plans.flatMap(p=>p.groups.flatMap(g=>Array.from({length:g.data.length/4},(_,i)=>[g.kind,g.face,...g.data.subarray(i*4,i*4+4)].join(',')))).sort();
assert.deepEqual(quads(flat),quads(clustered));assert.deepEqual(coverage(clustered),reference(wide));
assert(clustered[0].groups.every(g=>g.bounds[3]-g.bounds[0]<=16&&g.bounds[5]-g.bounds[2]<=16));
assert(packVoxelSectors([],()=>null,wide,{size:128,known:flat.map(p=>[p.key,p.signature])}).every(p=>!p.reuse),'layout signature includes cluster policy');
console.log('PASS: exact packed far clusters with identical quads, tighter bounds and no extra face bytes.');

// A real jump must not wait for an obsolete distant forest computation.
// Cancelling detached work preserves published geometry and collision;
// late messages/errors from terminated workers cannot poison the new job.
const abortWorkers=[],abortRoot=new T.Group(),abortLayer=createPackedVoxelLayer(abortRoot,null,()=>null,{workerFactory:()=>{const w={postMessage(q){this.sent=q},terminate(){this.dead=true}};abortWorkers.push(w);return w;}});
assert(abortLayer.prepare(map,'published',[],solid,true,false));assert(abortLayer.commit(map,'published'));
const publishedMesh=abortRoot.children[0];assert(!abortLayer.prepare(map,'old-flight',[],b,true,false,true));
const oldWorker=abortWorkers[0],oldJob=oldWorker.sent;abortLayer.cancelPreparation(true);
assert(oldWorker.dead);assert(!abortLayer.pending());assert(abortLayer.isCurrent(map,'published'));assert.equal(abortRoot.children[0],publishedMesh);assert.equal(abortLayer.stats().packedVoxelWorkerCancels,1);
assert(!abortLayer.prepare(map,'new-destination',[],b,true,false,true));const newWorker=abortWorkers[1],newJob=newWorker.sent;
oldWorker.onmessage({data:{id:oldJob.id,plans:[]}});oldWorker.onerror();assert(abortLayer.pending());assert(!newWorker.dead);assert.equal(abortLayer.stats().planFallbacks,0);
newWorker.onmessage({data:{id:newJob.id,plans:packVoxelSectors([],()=>null,b,{size:32,known:newJob.known}),ms:1}});
assert(abortLayer.prepare(map,'new-destination',[],b,true,false,true));assert(abortLayer.isCurrent(map,'published'));assert(abortLayer.commit(map,'new-destination'));assert(abortLayer.isCurrent(map,'new-destination'));abortLayer.dispose();
console.log('PASS: obsolete packed-forest worker cancellation, stale-event isolation and unchanged atomic publication.');
