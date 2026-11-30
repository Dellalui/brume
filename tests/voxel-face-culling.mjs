import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {voxelInstanceExtents,voxelBackfaceMask,voxelDirectionalIndex,createVoxelFaceCulling} from '../dist/voxel-face-culling.mjs';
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
const root=new T.Group(),camera=new T.PerspectiveCamera(60,1,.1,100);root.add(mesh);camera.position.set(2,12,8);camera.lookAt(2,0,0);camera.updateMatrixWorld();const cull=createVoxelFaceCulling();cull.startFrame();cull.begin(camera,[root]);assert(mesh.geometry!==g);assert(cull.stats().voxelBackfaceTriangles>0);cull.restore();assert.equal(mesh.geometry,g);mesh.castShadow=true;cull.begin(camera,[root]);assert.equal(mesh.geometry,g);cull.dispose();g.dispose();mat.dispose();
const pose=[1,2,3],projection=[4,5],entry={key:'a',level:6,now:100,pose,projection,layers:1},request={key:'a',level:6,now:200,maxAge:500,pose,projection,layers:1};
assert(canReusePlanarMirror(entry,request));assert(!canReusePlanarMirror(entry,{...request,now:600}));assert(!canReusePlanarMirror(entry,{...request,pose:[1,2,4]}));assert(!canReusePlanarMirror(entry,{...request,key:'b'}));assert(!canReusePlanarMirror(entry,{...request,key:null}));assert(!canReusePlanarMirror(entry,{...request,level:0}));
function coverage(faces){const covered=[];for(const f of faces){const a=f.axis,u=(a+1)%3,v=(a+2)%3,p=f.points,loU=Math.round(Math.min(...p.map(x=>x[u]))*2),hiU=Math.round(Math.max(...p.map(x=>x[u]))*2),loV=Math.round(Math.min(...p.map(x=>x[v]))*2),hiV=Math.round(Math.max(...p.map(x=>x[v]))*2);for(let x=loU;x<hiU;x++)for(let y=loV;y<hiV;y++)covered.push([a,f.sign,p[0][a],f.m,x,y].join(','));}return covered.sort();}
let before=0,after=0;
for(const key of ['oak','birch','fir','spruce','willow','chestnut'])for(let i=0;i<2;i++){
 const config=treeTypeConfig({key,variation:14}),v=treeVariant(config,i),tree={type:'tree',treeGraph:v.graph,treeConfig:config,treeVariantSeed:v.seed};
 const cells=blockTreeCells(v.graph,treeFoliage(tree),config,v.seed),old=greedyTreeFaces(cells,.5,{compareAxes:false}),next=greedyTreeFaces(cells);
 assert(next.length<=old.length);assert.deepEqual(coverage(next),coverage(old));before+=old.length*2;after+=next.length*2;
}
console.log('PASS: exact direction culling, static mirror invalidation and surface parity. Template triangles:',before,'->',after);
