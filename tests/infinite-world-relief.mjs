import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
import {buildReliefWorkerResult} from '../dist/relief-worker.mjs';
import {applyImpactBatch} from '../dist/throw-effects.mjs';
import {treeTypeConfig,treeVariant} from '../dist/tree-types.mjs';
import {earthWallGeometry,localSurfacePositions} from '../dist/local-surface-geometry.mjs';
for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){
 const g=earthWallGeometry(dx,dy),p=g.attributes.position,n=g.attributes.normal;
 for(let i=0;i<p.count;i++){assert.equal(p.getX(i)*dx+p.getZ(i)*dy,0);assert.equal(n.getX(i)*dx+n.getZ(i)*dy,-1)}
 const m=new T.Mesh(g,new T.MeshBasicMaterial()),origin=new T.Vector3(131072,-.5,131072);m.position.copy(origin);m.updateMatrixWorld(true);
 const ray=new T.Raycaster(origin.clone().add(new T.Vector3(-dx,0,-dy)),new T.Vector3(dx,0,dy));
 assert(ray.intersectObject(m).length,'wall front faces crater');g.dispose();m.material.dispose();
}
const local=localSurfacePositions([131072.001,0,131072,131072.002,0,131072]);
assert(Math.abs(local.positions[3]-local.positions[0]-.001)<1e-8);
class WorkerStub{messages=[];postMessage(m){this.messages.push(structuredClone(m))}complete(){const m=this.messages.shift();assert.equal(m.payload.map.worldType,'infinite');const {results,transfer}=buildReliefWorkerResult(m.payload);this.onmessage({data:structuredClone({id:m.id,results},{transfer})})}terminate(){this.messages=[]}}
const map=W.newInfiniteMap('flat','Flat');W.prepareBlocks(map);const {x,y}=W.mapSpawn(map);
for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)W.setBlock(map,x+i,y+j,0,'stone');
const config=treeTypeConfig({key:'oak'}),v=treeVariant(config,0),e=v.extent;
map.objects.push({...W.newObject('tree',x+4,y+4,'tree'),...e,x:x+4-e.w/2,y:y+4-e.d/2,baseZ:0,material:'oak',treeConfig:config,treeGraph:v.graph,treeVariantSeed:v.seed,shadow:true});
Object.assign(map.camera,{mode:'fly',fly:{x:x+2,y:6,z:y+4},angle:0});
const worker=new WorkerStub(),{r}=fixture(undefined,{reliefWorkerFactory:()=>worker});
const opts={map,mode:'mj',building:true,selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[]};
const walls=r=>r.debug().reliefGroup.children.filter(m=>m.userData.earth&&!m.userData.cutOverlay);
function snapshot(r){return walls(r).flatMap(m=>{const result=[],mat=new T.Matrix4();for(let i=0;i<m.count;i++){m.getMatrixAt(i,mat);result.push(JSON.stringify([m.position.toArray(),mat.elements,m.geometry.attributes.normal.getX(0),m.geometry.attributes.normal.getZ(0)]))}return result}).sort()}
r.render(opts);assert(r.debug().cache.has('tree'));
let token;const hit=applyImpactBatch(map,[{point:{x:x+.5,y:y+.5,z:0},item:{power:4}}],W,()=>token=r.beginImpactEdit(map,opts.terrainEpoch));
assert(hit.changed&&hit.changes.ground>0);map.buildRevision=(map.buildRevision||0)+1;opts.terrainEpoch++;assert(r.finishImpactEdit(map,opts.terrainEpoch,token,hit.changes));r.render(opts);
assert.equal(worker.messages.length,1);worker.complete();r.render(opts);
for(let i=0;i<100&&r.stats().reliefUploadPending;i++)r.render(opts);
assert(walls(r).length>0);
const {r:fresh}=fixture(undefined,{reliefWorkerFactory:()=>null});fresh.render(opts);
assert.deepEqual(snapshot(r),snapshot(fresh),'worker and main-thread walls identical in implicit chunks');
const solid=r=>r.debug().reliefGroup.children.filter(m=>m.userData.reliefBatch&&!m.userData.cutOverlay).map(m=>[m.userData.reliefBatch,m.count]).sort();assert.deepEqual(solid(r),solid(fresh));
assert(map.chunks.length===0);
fresh.dispose();r.dispose();
console.log('PASS: infinite-world impact worker, non-degenerate earth walls, exact front-face picking and local liquid/glass precision.');
