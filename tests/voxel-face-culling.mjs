import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {voxelInstanceExtents,voxelBackfaceMask,voxelDirectionalIndex,createVoxelFaceCulling,prepareVoxelDirectionalRanges,installVoxelDirectionalDraw} from '../dist/voxel-face-culling.mjs';
import {canReusePlanarMirror} from '../dist/water-screen-reflection.mjs';
import {greedyTreeFaces,blockTreeCells} from '../dist/voxel-tree.mjs';
import {treeTypeConfig,treeVariant} from '../dist/tree-types.mjs';
import {treeFoliage} from '../dist/tree-foliage.mjs';
const g=new T.BoxGeometry(2,2,2);g.clearGroups();g.computeBoundingBox();g.computeBoundingSphere();
const mat=new T.MeshStandardMaterial(),mesh=new T.InstancedMesh(g,mat,2);
mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,0));mesh.setMatrixAt(1,new T.Matrix4().makeRotationY(Math.PI/2).setPosition(4,0,0));mesh.computeBoundingSphere();mesh.userData.voxelForest=true;
const groups=voxelInstanceExtents(mesh);assert.equal(groups.length,2);
const mask=voxelBackfaceMask(groups,new T.Vector3(2,12,8),g.boundingBox);assert(mask&4,'bottom faces hidden from above');
const ix=voxelDirectionalIndex(g,mask);assert(ix.length<g.index.count);
for(let i=0;i<g.index.count;i+=3){const index=g.index.array[i];if(ix.includes(index))continue;const n=new T.Vector3().fromBufferAttribute(g.attributes.normal,index),p=new T.Vector3().fromBufferAttribute(g.attributes.position,index);
 for(let j=0;j<mesh.count;j++){const m=new T.Matrix4();mesh.getMatrixAt(j,m);const nn=n.clone().transformDirection(m),pp=p.clone().applyMatrix4(m);assert(nn.dot(new T.Vector3(2,12,8).sub(pp))<0);}
}
const root=new T.Group(),camera=new T.PerspectiveCamera(60,1,.1,100);root.add(mesh);camera.position.set(2,12,8);camera.lookAt(2,0,0);camera.updateMatrixWorld();const plan=prepareVoxelDirectionalRanges(g),index=g.index,fullCount=g.index.count;
assert(plan);installVoxelDirectionalDraw(mesh);
const cull=createVoxelFaceCulling({minTriangles:0,clock:()=>0});
function draw(m,cam=camera){m.onBeforeRender(null,null,cam,g,mat,null);const count=g.drawRange.count;m.onAfterRender(null,null,cam,g,mat,null);return count;}
const originalTriangles=new Set();
for(let i=0;i<index.count;i+=3)originalTriangles.add(Array.from(index.array.slice(i,i+3)).join(','));
assert.equal(originalTriangles.size,index.count/3);
for(let pass=0;pass<300;pass++){
 camera.position.set(12*Math.sin(pass*.13),pass%2?12:-12,12*Math.cos(pass*.13));camera.lookAt(2,0,0);camera.updateMatrixWorld();
 cull.startFrame();cull.begin(camera,[root]);mesh.onBeforeRender(null,null,camera,g,mat,null);
 const {start,count}=g.drawRange;
 if(Number.isFinite(count)){
  const end=start+count,localMask=voxelBackfaceMask(groups,camera.position,g.boundingBox);
  for(let j=0;j<index.count;j+=3)if(j<start||j>=end){const n=index.array[j],nn=[g.attributes.normal.getX(n),g.attributes.normal.getY(n),g.attributes.normal.getZ(n)];let bit=0;for(let k=0;k<3;k++)if(Math.abs(nn[k])>.999)bit=1<<(2*k+(nn[k]>0?1:0));assert(localMask&bit,'must only skip proven backfaces');}
 }
 mesh.onAfterRender(null,null,camera,g,mat,null);assert.equal(g.drawRange.count,Infinity);assert.equal(mesh.geometry,g);assert.equal(g.index,index);assert.equal(cull.stats().voxelBackfaceCacheEvictions,0);assert.equal(cull.stats().voxelBackfaceVariants,0);
}
camera.position.set(2,12,8);camera.lookAt(2,0,0);camera.updateMatrixWorld();
cull.startFrame();cull.begin(camera,[root]);assert(draw(mesh)<fullCount);assert(cull.stats().voxelBackfaceTriangles>0);
const other=new T.InstancedMesh(g,mat,1);other.setMatrixAt(0,new T.Matrix4().makeTranslation(0,50,0));installVoxelDirectionalDraw(other);
assert(draw(other)<=fullCount||g.drawRange.count===Infinity);assert.equal(g.drawRange.count,Infinity);
const shadowCamera=camera.clone();assert.equal(draw(mesh,shadowCamera),Infinity);
mesh.castShadow=true;assert.equal(draw(mesh),Infinity);mesh.castShadow=false;
mesh.onBeforeRender(null,null,camera,g,mat,null);assert(g.drawRange.count<fullCount);cull.restore();assert.equal(g.drawRange.count,Infinity,'recover range after interrupted draw');
const capped=createVoxelFaceCulling({budgetMs:0,minTriangles:0});capped.begin(camera,[root]);assert.equal(draw(mesh),Infinity);capped.dispose();cull.dispose();other.dispose();mesh.dispose();g.dispose();mat.dispose();
const pose=[1,2,3],projection=[4,5],entry={key:'a',level:6,now:100,pose,projection,layers:1},request={key:'a',level:6,now:200,maxAge:500,pose,projection,layers:1};
assert(canReusePlanarMirror(entry,request));assert(!canReusePlanarMirror(entry,{...request,now:600}));assert(!canReusePlanarMirror(entry,{...request,pose:[1,2,4]}));assert(!canReusePlanarMirror(entry,{...request,key:'b'}));assert(!canReusePlanarMirror(entry,{...request,key:null}));assert(!canReusePlanarMirror(entry,{...request,level:0}));
function coverage(faces){const covered=[];for(const f of faces){const a=f.axis,u=(a+1)%3,v=(a+2)%3,p=f.points,loU=Math.round(Math.min(...p.map(x=>x[u]))*2),hiU=Math.round(Math.max(...p.map(x=>x[u]))*2),loV=Math.round(Math.min(...p.map(x=>x[v]))*2),hiV=Math.round(Math.max(...p.map(x=>x[v]))*2);for(let x=loU;x<hiU;x++)for(let y=loV;y<hiV;y++)covered.push([a,f.sign,p[0][a],f.m,x,y].join(','));}return covered.sort();}
let before=0,after=0;
for(const key of ['oak','birch','fir','spruce','willow','chestnut'])for(let i=0;i<2;i++){
 const config=treeTypeConfig({key,variation:14}),v=treeVariant(config,i),tree={type:'tree',treeGraph:v.graph,treeConfig:config,treeVariantSeed:v.seed};
 const cells=blockTreeCells(v.graph,treeFoliage(tree),config,v.seed),old=greedyTreeFaces(cells,.5,{compareAxes:false,binary:false}),next=greedyTreeFaces(cells),reference=greedyTreeFaces(cells,.5,{binary:false});assert.deepEqual(next,reference);
 assert(next.length<=old.length);assert.deepEqual(coverage(next),coverage(old));before+=old.length*2;after+=next.length*2;
}
console.log('PASS: permanent direction ranges, zero variant churn, binary row meshing, static mirror invalidation and surface parity. Template triangles:',before,'->',after);
