import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createVoxelGpuOcclusion,voxelOpaqueSort} from '../dist/voxel-gpu-occlusion.mjs';
import {naturalBlockTreeGeometry} from '../dist/voxel-tree.mjs';
const g=new T.BoxGeometry(2,2,2,8,8,8);g.clearGroups();g.computeBoundingSphere();
const mat=new T.MeshStandardMaterial(),root=new T.Group(),cam=new T.PerspectiveCamera(60,1,.1,100);cam.lookAt(0,0,-1);cam.updateMatrixWorld();
function mesh(z){const m=new T.InstancedMesh(g,mat,1);m.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,z));m.computeBoundingSphere();m.userData.voxelForest=true;root.add(m);return m;}
const a=mesh(-20),b=mesh(-40),map={};let query=null,ready=false,results=0,deleted=0,draws=0;
const gl={ANY_SAMPLES_PASSED_CONSERVATIVE:1,QUERY_RESULT_AVAILABLE:2,QUERY_RESULT:3,createQuery:()=>({visible:false}),beginQuery(t,q){assert(!query);query=q;},endQuery(){assert(query);query=null;},getQueryParameter(q,p){if(p===2)return ready;assert(ready,'never wait for a query');results++;return q.visible;},deleteQuery(){deleted++;}};
const renderer={getContext:()=>gl},cull=createVoxelGpuOcclusion({settleFrames:0,maxQueries:2});
const opts={key:'world:1',map,width:800,height:600};
a.onBeforeRender=()=>draws++;const original=a.onBeforeRender;
function draw(m,visible){m.onBeforeRender(renderer,null,cam);assert(query);query.visible=visible;m.onAfterRender(renderer,null,cam);assert(!query);}
cull.begin(renderer,cam,[root],opts);draw(a,true);draw(b,false);cull.restore();assert.equal(a.onBeforeRender,original);assert.equal(draws,1);
cull.begin(renderer,cam,[root],opts);assert(a.visible&&b.visible);assert.equal(results,0);cull.restore();
ready=true;cull.begin(renderer,cam,[root],opts);assert(a.visible&&!b.visible);assert(cull.stats().voxelGpuOcclusionTriangles>=512);assert.equal(results,2);cull.restore();assert(b.visible);
cam.position.x=1;cam.updateMatrixWorld();cull.begin(renderer,cam,[root],opts);assert(b.visible,'camera motion invalidates old results');cull.restore();
cull.begin(renderer,cam,[root],{...opts,key:null});assert(b.visible);cull.dispose();assert.equal(deleted,2);assert(!query);
// Same conservative query protocol for a shader-expanded sector. The
// full immutable attribute count, not a temporary draw prefix, is the key.
const pg=new T.InstancedBufferGeometry();pg.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));pg.setAttribute('voxelFace',new T.InstancedBufferAttribute(new Uint16Array(4*1024),4));pg.instanceCount=1024;pg.boundingSphere=new T.Sphere(new T.Vector3(0,0,-15),3);
const pm=new T.Mesh(pg,mat),pr=new T.Group();pm.userData.packedVoxelSector=true;pr.add(pm);
const pc=createVoxelGpuOcclusion({settleFrames:0,maxQueries:1});pc.begin(renderer,cam,[pr],opts);draw(pm,false);pc.restore();pc.begin(renderer,cam,[pr],opts);assert(!pm.visible);pc.restore();assert(pm.visible);pg.attributes.voxelFace.needsUpdate=true;pc.begin(renderer,cam,[pr],opts);assert(pm.visible,'changed packed buffer invalidates hidden query');pc.dispose();pg.dispose();
// Terrain shadow casters may be hidden in the main camera only when
// the caller guarantees that the current frame has no shadow update.
const ground=mesh(-18);ground.userData.voxelForest=false;ground.userData.horizonGround=true;ground.castShadow=true;
const tc=createVoxelGpuOcclusion({settleFrames:0,maxQueries:1});
tc.begin(renderer,cam,[root],{...opts,terrainShadowSafe:true});draw(ground,false);tc.restore();
tc.begin(renderer,cam,[root],{...opts,terrainShadowSafe:true});assert(!ground.visible);assert(tc.stats().voxelGpuOcclusionTerrainTriangles>0);tc.restore();
tc.begin(renderer,cam,[root],opts);assert(ground.visible,'shadow pass retains the ground');tc.restore();
cam.position.x+=.1;cam.updateMatrixWorld();tc.begin(renderer,cam,[root],{...opts,terrainShadowSafe:true});assert(ground.visible,'moving camera invalidates the ground query');tc.dispose();ground.dispose();root.remove(ground);
const item=(id,z,material=0,order=0)=>({id,z,material:{id:material},groupOrder:0,renderOrder:order});
assert.deepEqual([item(1,.99,0),item(2,.1,4),item(3,.5,1,-1)].sort(voxelOpaqueSort).map(x=>x.id),[3,2,1]);
const graph=[[0,0,.5,.2,-1,'round'],[0,0,3,.2,0,'round'],[1,0,4,.1,1,'round']],clusters=[{x:0,y:0,z:4,rx:2,ry:2,rz:2}];
const {wood,leaves}=naturalBlockTreeGeometry(T,graph,clusters,{foliageDensity:.8},42,1);
for(const geo of [wood,leaves]){const p=geo.attributes.position,n=geo.attributes.normal,u=geo.attributes.uv,keys=new Set();for(let i=0;i<p.count;i++){const k=[p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),u.getX(i),u.getY(i)].join(',');assert(!keys.has(k),'exact duplicate vertex');keys.add(k);}assert(geo.index.count>0);geo.dispose();}
g.dispose();mat.dispose();
console.log('PASS: non-blocking GPU query reuse, strict view invalidation, opaque depth ordering and exact shared voxel corners.');
