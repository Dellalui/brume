import {finishPlan} from './cooperative-plan.mjs';
import * as T from './vendor/three.module.min.js';
import {foliageGeometry,foliageMaterial,treeFoliage} from './tree-foliage.mjs';
import {foliageTextureKind} from './foliage-cards.mjs';
import {canopyMaterial,canopyImpostorGeometry} from './canopy-impostor.mjs';
import {normalizeLOD,normalizeForestLOD} from './render-detail.mjs';
import {createProxyObjectSignatures} from './horizon-revisions.mjs';
const MAX_TRIANGLES=700000;
export function horizonFoliageBands(o,level,nearRadius=80){
 const lod=normalizeLOD(level),factor=lod==='max'?3:Number(lod);
 const forced=o.treeConfig?.foliageDetail==='high'||lod==='max',low=o.treeConfig?.foliageDetail==='low';
 const start=low?0:forced?Math.max(nearRadius+32,140):35*factor;
 return {start,end:low?0:start+Math.max(18,24*factor),factor:Math.max(.5,factor),mid:Math.max(nearRadius+48,240*factor),far:Math.max(nearRadius+128,500*factor)};
}
export function horizonFoliageQuality(distance,bands){
 // Reserve enough detail for movement within the resident sector. The
 // shader fades the discarded cards before a later sector rebuild omits them.
 if(distance<bands.end+32)return 'horizon-high';
 if(distance<bands.mid+100*bands.factor+32)return 'horizon-low';
 if(distance<bands.far+180*bands.factor+32)return 'horizon-mid';
 return 'horizon-far';
}
const vertexDecl=`
attribute float horizonRank;
attribute vec3 horizonLowPosition;
attribute vec3 horizonTreeCenter;
attribute vec4 horizonBands;
uniform vec3 horizonViewer;
uniform float horizonFactor;
varying float horizonOpacity;
`;
const vertexBody=`
#include <begin_vertex>
float hd=distance(horizonTreeCenter,horizonViewer);
float hb=horizonBands.y>0.0?1.0-smoothstep(horizonBands.x,horizonBands.y,hd):0.0;
transformed=mix(horizonLowPosition,position,hb);
float hm=1.0-smoothstep(horizonBands.z,horizonBands.z+100.0*horizonFactor,hd);
float hf=1.0-smoothstep(horizonBands.w,horizonBands.w+180.0*horizonFactor,hd);
horizonOpacity=horizonRank>2.5?hb:horizonRank>1.5?hm:horizonRank>0.5?hf:1.0;
`;
export function applyHorizonFoliageFade(material,uniforms){
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=vertexDecl+shader.vertexShader.replace('#include <begin_vertex>',vertexBody);
  // Raise the effective alpha threshold continuously until each discarded
  // card vanishes; the exact same test runs in directional and point shadows.
  shader.fragmentShader='varying float horizonOpacity;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a *= horizonOpacity;\n#include <alphatest_fragment>');
 };
 material.customProgramCacheKey=()=>key+'|brume-horizon-leaf-fade-v1';material.needsUpdate=true;
}
// Keep the original global quality/triangle budget. Split only the publication
// units, so a complete forest is never uploaded to WebGL in one frame.
const ATTRS=[['position',3],['normal',3],['uv',2],['color',3],['horizonRank',1],['horizonLowPosition',3],['horizonTreeCenter',3],['horizonBands',4]];
const BATCH_TRIANGLES=24000,SECTOR_SIZE=128;
export const HORIZON_FOLIAGE_PROTOCOL=2;
function bin(){return Object.fromEntries([...ATTRS.map(([k])=>[k,[]]),['index',[]]])}
function append(b,g,o,p,z,origin,bands){
 const co=Math.cos(o.facing||0),si=Math.sin(o.facing||0),offset=b.position.length/3,tx=p.x-origin.x,ty=z,tz=p.y-origin.y,a=g.attributes;
 const pos=a.position.array,low=a.horizonLowPosition.array,normal=a.normal.array,uv=a.uv.array,color=a.color.array,rank=a.horizonRank.array;
 for(let i=0,j=0;i<a.position.count;i++,j+=3){
  let x=pos[j],y=pos[j+1],z=pos[j+2];b.position.push(tx+x*co-z*si,ty+y,tz+x*si+z*co);
  x=low[j];y=low[j+1];z=low[j+2];b.horizonLowPosition.push(tx+x*co-z*si,ty+y,tz+x*si+z*co);
  x=normal[j];z=normal[j+2];b.normal.push(x*co-z*si,normal[j+1],x*si+z*co);
  b.uv.push(uv[i*2],uv[i*2+1]);b.color.push(color[j],color[j+1],color[j+2]);
  b.horizonRank.push(rank[i]);b.horizonTreeCenter.push(p.x,ty,p.y);b.horizonBands.push(bands.start,bands.end,bands.mid,bands.far);
 }
 for(const i of g.index.array)b.index.push(offset+i);
}
function pack({data,config,casts,sector,origin,spans,canopy}){
 const attributes=Object.fromEntries(ATTRS.map(([k])=>[k,new Float32Array(data[k])]));
 const index=data.position.length/3<=65536?new Uint16Array(data.index):new Uint32Array(data.index);
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 // Both card layouts must be covered, including enlarged fading cards.
 for(const a of [attributes.position,attributes.horizonLowPosition])for(let i=0;i<a.length;i+=3)for(let j=0;j<3;j++){const v=a[i+j];if(v<min[j])min[j]=v;if(v>max[j])max[j]=v;}
 return {attributes,index,bounds:[...min,...max],triangles:index.length/3,config,casts,sector,origin,spans,canopy};
}
export function foliageBatchTransfers(batch){return [...Object.values(batch.attributes).map(a=>a.buffer),batch.index.buffer]}
export function snapshotHorizonFoliage(trees,opts,region){
 return {origin:{x:region.origin.x,y:region.origin.y},near:opts.map.renderSettings?.far??80,level:opts.localVideo?.forestLOD==='high'?'max':opts.localVideo?.lod,quality:normalizeForestLOD(opts.localVideo?.forestLOD),extreme:opts.localVideo?.forestLOD==='extreme',trees:trees.map(({o,p,z,dist})=>({o:{id:o.id,facing:o.facing,shadow:o.shadow,treeConfig:o.treeConfig,treeGraph:o.treeGraph,treeVariantSeed:o.treeVariantSeed,foliageMask:o.foliageMask},p:{x:p.x,y:p.y},z,dist}))};
}
// Pure geometry work; the worker never creates materials, WebGL resources
// or scene objects. Null yields allow a cooperative fallback, one tree at a time.
export function* buildHorizonFoliageBatches({trees,near,level,origin,extreme=false,quality='normal',perTreeBudget=Math.floor(MAX_TRIANGLES/Math.max(1,trees.length))}){
 const fixed=extreme||quality==='low';
 const bins=new Map();
 for(const {o,p,z,dist}of trees){
  const clusters=treeFoliage(o);if(!clusters.length){yield null;continue;}
  const bands=horizonFoliageBands(o,level,near),config=o.treeConfig;
  let canopy=fixed,leafLOD=fixed?'horizon-far':horizonFoliageQuality(dist,bands),g=fixed?canopyImpostorGeometry(T,clusters,config,Math.max(1,Math.min(extreme?2:4,Math.floor(perTreeBudget/6))),true):foliageGeometry(T,clusters,config,leafLOD);
  while(g.index.count/3>perTreeBudget&&leafLOD!=='horizon-far'){
   g.dispose();leafLOD=leafLOD==='horizon-high'?'horizon-low':leafLOD==='horizon-low'?'horizon-mid':'horizon-far';g=foliageGeometry(T,clusters,config,leafLOD);
  }
  // Never exhaust the budget on nearby crowns and leave bare distant
  // trunks. Every leafy tree gets a bounded share, with real cutout cards
  // from its surviving crown envelopes as the cheapest representation.
  if(g.index.count/3>perTreeBudget){g.dispose();g=canopyImpostorGeometry(T,clusters,config,Math.max(1,Math.min(4,Math.floor(perTreeBudget/6))),true);canopy=true;}
  const n=g.index.count/3;
  if(n>perTreeBudget){g.dispose();yield null;continue;}
  const casts=o.shadow!==false&&config.foliageShadow!=='off',sector=Math.floor(p.x/SECTOR_SIZE)+','+Math.floor(p.y/SECTOR_SIZE),key=sector+'|'+foliageTextureKind(config)+'|'+Number(casts)+'|'+Number(canopy);
  if(bins.has(key)&&bins.get(key).data.index.length/3+n>BATCH_TRIANGLES){const batch=pack(bins.get(key));bins.delete(key);yield batch;}
  if(!bins.has(key))bins.set(key,{data:bin(),config,casts,sector,origin,spans:[],canopy});
  const entry=bins.get(key),start=entry.data.index.length;
  append(entry.data,g,o,p,z,origin,bands);entry.spans.push({id:o.id,start,count:entry.data.index.length-start});g.dispose();
  if(entry.data.index.length/3>=BATCH_TRIANGLES){bins.delete(key);yield pack(entry);}
  yield null;
 }
 for(const entry of bins.values())if(entry.data.index.length)yield pack(entry);
}
// World-fixed sector jobs keep the still-valid canopy resident. A camera
// movement can change the near/far boundary, never invalidate an entire forest.
export function createHorizonFoliage(group,{workerFactory=null,onReady=null,preflight=null,clock=()=>performance.now()}={}){
 const materials=new Map(),uniforms={horizonViewer:{value:new T.Vector3()},horizonFactor:{value:1}};
 const signatures=createProxyObjectSignatures(o=>[o.id,o.facing,o.shadow,o.treeConfig,o.treeGraph,o.treeVariantSeed,o.foliageMask]);
 const live=new Map();let wanted=new Map(),worker=null,unavailable=false,serial=0,job=null,requestKey=null,lastShadowViewer=new T.Vector3(Infinity,0,Infinity);
 let submitted=0,completed=0,failures=0,published=0,reused=0,discarded=0;
 const notify=()=>onReady?.();
 function remove(entry){if(!entry)return;for(const {mesh}of entry.meshes){group.remove(mesh);mesh.geometry.dispose();}}
 function cancel(){serial++;if(job?.active){worker?.terminate();worker=null;}if(job)remove(job);job=null;}
 function clear(){cancel();for(const entry of live.values())remove(entry);live.clear();wanted.clear();requestKey=null;}
 function material(config,canopy=false){
  const kind=foliageTextureKind(config)+'|'+Number(canopy);if(materials.has(kind))return materials.get(kind);
  const color=canopy?canopyMaterial(T,config):foliageMaterial(T,config),depth=new T.MeshDepthMaterial({map:color.map,alphaTest:color.alphaTest,side:T.DoubleSide,depthPacking:T.RGBADepthPacking}),distance=new T.MeshDistanceMaterial({map:color.map,alphaTest:color.alphaTest,side:T.DoubleSide});
  for(const m of [color,depth,distance]){m.shadowSide=T.DoubleSide;applyHorizonFoliageFade(m,uniforms);}
  const entry={color,depth,distance};materials.set(kind,entry);return entry;
 }
 function prepare(batch){
  const g=new T.BufferGeometry();for(const [k,n]of ATTRS)g.setAttribute(k,new T.BufferAttribute(batch.attributes[k],n));
  // Retain immutable original indices to hide only stale trees, rather
  // than discarding their unaffected neighbors at the streaming boundary.
  g.setIndex(new T.BufferAttribute(batch.index.slice(),1));
  g.boundingBox=new T.Box3(new T.Vector3(...batch.bounds.slice(0,3)),new T.Vector3(...batch.bounds.slice(3)));g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
  const m=material(batch.config,batch.canopy),mesh=new T.Mesh(g,m.color);mesh.position.set(batch.origin.x,0,batch.origin.y);
  mesh.customDepthMaterial=m.depth;mesh.customDistanceMaterial=m.distance;mesh.castShadow=batch.casts;mesh.receiveShadow=true;
  mesh.userData.horizonProxy=true;mesh.userData.horizonFoliage=true;mesh.userData.horizonFoliageSector=batch.sector;mesh.raycast=()=>{};
  preflight?.warm([mesh]);return {mesh,batch,mask:null,triangles:batch.triangles};
 }
 function prune(entry,target){
  let count=0;
  for(const item of entry.meshes){
   const {mesh,batch}=item,spans=batch.spans.filter(s=>target?.signatures.has(s.id)&&target.signatures.get(s.id)===entry.target.signatures.get(s.id)),mask=spans.map(s=>s.id).join('|');
   if(mask!==item.mask){
    let n=0;for(const span of spans){mesh.geometry.index.array.set(batch.index.subarray(span.start,span.start+span.count),n);n+=span.count;}
    mesh.geometry.index.needsUpdate=true;mesh.geometry.setDrawRange(0,n);mesh.visible=n>0;item.mask=mask;item.triangles=n/3;
    mesh.userData.horizonFoliageTreeIds=spans.map(s=>s.id);
   }
   count+=item.triangles;
  }
  return count;
 }
 function fail(w){
  if(w!==worker||!job?.active)return;worker?.terminate();worker=null;job.active=false;unavailable=true;failures++;
  remove(job);job.meshes=[];job.queue=[];job.fallback=buildHorizonFoliageBatches(job.target);notify();
 }
 function ensure(){
  if(worker||unavailable||!workerFactory)return worker;
  try{worker=workerFactory();}catch{}
  if(!worker){unavailable=true;failures++;return null;}
  const w=worker;w.onerror=()=>fail(w);w.onmessageerror=()=>fail(w);
  w.onmessage=({data})=>{
   if(w!==worker||!job?.active||data?.id!==job.serial)return;
   if(data.protocol!==HORIZON_FOLIAGE_PROTOCOL||data.error||(!data.batch&&!data.done)){fail(w);return;}
   if(data.batch){job.queue.push(data.batch);notify();}
   if(data.done){job.active=false;job.done=true;completed++;notify();}
  };
  return worker;
 }
 function nextJob(){
  if(job)return;
  const targets=[...wanted.values()].filter(t=>live.get(t.sector)?.target.key!==t.key).sort((a,b)=>Number(live.has(a.sector))-Number(live.has(b.sector))||a.priority-b.priority||a.sector.localeCompare(b.sector));
  const target=targets[0];if(!target)return;
  job={target,serial:++serial,meshes:[],queue:[],active:false,done:false,fallback:null};
  const w=ensure();
  if(w){job.active=true;try{
   const {origin,near,level,trees,perTreeBudget,extreme,quality}=target;
   w.postMessage({id:job.serial,protocol:HORIZON_FOLIAGE_PROTOCOL,input:{origin,near,level,trees,perTreeBudget,extreme,quality}});submitted++;return;
  }catch{fail(w);}}
  if(!job.fallback)job.fallback=buildHorizonFoliageBatches(target);
  notify();
 }
 function commit(){
  const entry=job,target=wanted.get(entry.target.sector),old=live.get(entry.target.sector);job=null;
  if(!target){remove(entry);discarded++;return false;}
  const count=prune(entry,target),oldCount=old?prune(old,target):0;
  if(entry.target.key!==target.key&&oldCount>count){remove(entry);discarded++;return false;}
  remove(old);live.set(target.sector,entry);
  for(const {mesh}of entry.meshes){group.add(mesh);published++;}
  lastShadowViewer.set(Infinity,0,Infinity);return true;
 }
 function* planTargets(trees,opts,region,localEdit=opts.impactEdit||null){
  signatures.begin(opts,localEdit);const ids=new Map();let work=0;
  for(const t of trees){ids.set(t.o.id,signatures.get(t.o));if(++work%8===0)yield;}
  const snapshot=snapshotHorizonFoliage(trees,opts,region),perTreeBudget=snapshot.extreme?12:snapshot.quality==='low'?24:Math.floor(MAX_TRIANGLES*(snapshot.quality==='high'?2:1)/Math.max(1,Math.ceil(trees.length/64)*64)),targets=new Map();
  for(const t of snapshot.trees){
   if(++work%16===0)yield;
   const sx=Math.floor(t.p.x/SECTOR_SIZE),sy=Math.floor(t.p.y/SECTOR_SIZE),sector=sx+','+sy;
   if(!targets.has(sector))targets.set(sector,{sector,origin:{x:sx*SECTOR_SIZE,y:sy*SECTOR_SIZE},near:snapshot.near,level:snapshot.level,extreme:snapshot.extreme,quality:snapshot.quality,trees:[],signatures:new Map(),perTreeBudget,priority:Infinity});
   const target=targets.get(sector);target.trees.push(t);target.signatures.set(t.o.id,JSON.stringify([ids.get(t.o.id),t.p.x,t.p.y,t.z]));target.priority=Math.min(target.priority,t.dist);
  }
  for(const target of targets.values()){
   yield;
   target.trees.sort((a,b)=>String(a.o.id).localeCompare(String(b.o.id)));
   target.key=JSON.stringify([target.near,target.level,perTreeBudget,target.quality,target.trees.map(t=>[target.signatures.get(t.o.id),(target.extreme||target.quality==='low')?'fixed':horizonFoliageQuality(t.dist,horizonFoliageBands(t.o,target.level,target.near))])]);
   target.trees.sort((a,b)=>a.dist-b.dist||String(a.o.id).localeCompare(String(b.o.id)));
  }
  const nextKey=JSON.stringify([...targets.values()].sort((a,b)=>a.sector.localeCompare(b.sector)).map(t=>[t.sector,t.key]));
  return {targets,nextKey,factor:horizonFoliageBands({},snapshot.level,snapshot.near).factor};
 }
 function rebuild(trees,opts,region,prepared=null){
  const {targets,nextKey,factor}=prepared||finishPlan(planTargets(trees,opts,region));
  if(requestKey===nextKey)return false;
  requestKey=nextKey;wanted=targets;uniforms.horizonFactor.value=factor;
  for(const [sector,entry]of live){
   const target=wanted.get(sector);
   if(!target){remove(entry);live.delete(sector);}
   else if(entry.target.key===target.key){reused++;}else prune(entry,target);
  }
  // Only cancel an entirely obsolete spatial job. Even when the desired
  // quality or boundary changes, a completed subset remains useful.
  if(job&&!wanted.has(job.target.sector)){cancel();discarded++;}
  nextJob();
  if(!onReady&&!job?.active)while(job){advance(true);}
  return true;
 }
 function advance(sync=false){
  nextJob();if(!job)return false;
  if(job.fallback&&!job.queue.length){
   const start=clock();
   for(let n=0;sync||n<2&&(n===0||clock()-start<2);n++){
    const step=job.fallback.next();
    if(step.done){job.fallback=null;job.done=true;break;}
    if(step.value){job.queue.push(step.value);break;}
   }
  }
  const batch=job.queue.shift();if(batch)job.meshes.push(prepare(batch));
  let changed=false;if(job.done&&!job.queue.length){changed=commit();nextJob();}
  if(job&&(job.queue.length||job.fallback||job.done))notify();
  return changed||!!batch;
 }
 function updateViewer(camera){
  if(!camera||!live.size)return false;
  uniforms.horizonViewer.value.copy(camera.position);
  if(lastShadowViewer.distanceToSquared(uniforms.horizonViewer.value)<16)return false;
  lastShadowViewer.copy(uniforms.horizonViewer.value);return true;
 }
 function stats(){
  let triangles=0,batches=0,pending=0;for(const entry of live.values())for(const item of entry.meshes){triangles+=item.triangles;batches+=Number(item.mesh.visible);}
  for(const t of wanted.values())pending+=Number(live.get(t.sector)?.target.key!==t.key);
  return {horizonFoliageTriangles:triangles,horizonFoliageBatches:batches,horizonFoliagePending:pending+(job?.queue.length||0),horizonFoliageWorkerSubmitted:submitted,horizonFoliageWorkerCompleted:completed,horizonFoliageWorkerFallbacks:failures,horizonFoliagePublished:published,horizonFoliageSectorReuses:reused,horizonFoliageSectorDiscarded:discarded,horizonFoliageSectors:live.size,horizonFoliageSignatureReads:signatures.stats().reads,horizonFoliageSignatureHits:signatures.stats().hits};
 }
 return {rebuild,planTargets,clear,advance,updateViewer,stats,dispose(){clear();worker?.terminate();worker=null;for(const m of materials.values())for(const a of Object.values(m))a.dispose();materials.clear();}};
}
