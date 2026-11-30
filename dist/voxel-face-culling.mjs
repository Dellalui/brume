import * as T from './vendor/three.module.min.js';
const EPS=.01;
// A batch may contain all four rotations. In each rotation group cache
// translation extrema in template space. No per-tree scan on camera motion.
export function voxelInstanceExtents(mesh){
 const groups=new Map(),m=new T.Matrix4();
 for(let i=0;i<mesh.count;i++){
  mesh.getMatrixAt(i,m);const e=m.elements;
  const a=Math.round(e[0]),b=Math.round(e[2]),c=Math.round(e[8]),d=Math.round(e[10]);
  if(Math.abs(e[0]-a)>1e-5||Math.abs(e[2]-b)>1e-5||Math.abs(e[8]-c)>1e-5||Math.abs(e[10]-d)>1e-5||a*a+b*b!==1||c*c+d*d!==1||a*c+b*d!==0||a*d-b*c!==1||Math.abs(e[5]-1)>1e-5||[1,3,4,6,7,9,11].some(j=>Math.abs(e[j])>1e-5)||e[15]!==1)return null;
  const id=[a,b,c,d].join(',');let g=groups.get(id);
  if(!g){g={a,b,c,d,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};groups.set(id,g);}
  const p=[a*e[12]+b*e[14],e[13],c*e[12]+d*e[14]];
  for(let j=0;j<3;j++){g.min[j]=Math.min(g.min[j],p[j]);g.max[j]=Math.max(g.max[j],p[j]);}
 }
 return [...groups.values()];
}
export function voxelBackfaceMask(groups,eye,box){
 if(!groups?.length||!box||box.isEmpty())return 0;
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const g of groups){const e=[g.a*eye.x+g.b*eye.z,eye.y,g.c*eye.x+g.d*eye.z];for(let j=0;j<3;j++){min[j]=Math.min(min[j],e[j]-g.max[j]);max[j]=Math.max(max[j],e[j]-g.min[j]);}}
 let mask=0;
 for(let j=0;j<3;j++){const k=['x','y','z'][j];if(max[j]<box.min[k]-EPS)mask|=1<<(j*2+1);if(min[j]>box.max[k]+EPS)mask|=1<<(j*2);}
 return mask;
}
export function voxelDirectionalIndex(geometry,mask){
 const normal=geometry.attributes.normal,index=geometry.index?.array;if(!index||!normal)return null;
 const out=[];
 for(let i=0;i<index.length;i+=3){const n=index[i],v=[normal.getX(n),normal.getY(n),normal.getZ(n)];let bit=0;for(let j=0;j<3;j++)if(Math.abs(v[j])>.999)bit=1<<(2*j+(v[j]>0?1:0));
  if(!(mask&bit))out.push(index[i],index[i+1],index[i+2]);
 }
 return out;
}
// A permanent index buffer, partitioned into six direction groups plus an
// optional unclassified group. One WebGL draw can select a contiguous
// range: skip only provably back-facing prefix/suffix groups. Hidden groups
// in the middle remain submitted rather than allocating an index variant.
const ORDER=[2,0,4,6,5,1,3];
const plans=new WeakMap(),passes=new WeakMap(),extents=new WeakMap(),installed=new WeakSet(),drawRecords=new WeakMap();
function vertexDirection(normal,i){
 const x=normal.getX(i),y=normal.getY(i),z=normal.getZ(i);
 if(Math.abs(x)>.999&&Math.abs(y)<.001&&Math.abs(z)<.001)return x>0?1:0;
 if(Math.abs(y)>.999&&Math.abs(x)<.001&&Math.abs(z)<.001)return y>0?3:2;
 if(Math.abs(z)>.999&&Math.abs(x)<.001&&Math.abs(y)<.001)return z>0?5:4;
 return 6;
}
export function prepareVoxelDirectionalRanges(g){
 if(plans.has(g))return plans.get(g);
 if(!g?.index||!g.attributes.normal||g.groups.length||g.index.count%3||g.drawRange.start!==0||g.drawRange.count<g.index.count)return null;
 const source=g.index.array,normal=g.attributes.normal,counts=new Uint32Array(7),dirs=new Uint8Array(source.length/3);
 for(let i=0;i<source.length;i+=3){
  const a=vertexDirection(normal,source[i]),b=vertexDirection(normal,source[i+1]),c=vertexDirection(normal,source[i+2]),d=a===b&&a===c?a:6;
  dirs[i/3]=d;counts[d]+=3;
 }
 const offsets=new Uint32Array(7);let end=0;
 for(const d of ORDER){offsets[d]=end;end+=counts[d];}
 const cursor=offsets.slice(),sorted=new source.constructor(source.length);
 for(let i=0;i<source.length;i+=3){const d=dirs[i/3],j=cursor[d];sorted[j]=source[i];sorted[j+1]=source[i+1];sorted[j+2]=source[i+2];cursor[d]+=3;}
 // Called at template creation, before any WebGL upload. No camera-driven
 // setIndex, BufferGeometry creation or GL buffer disposal is needed.
 g.setIndex(new T.BufferAttribute(sorted,1));
 const ranges=new Uint32Array(128);
 for(let mask=0;mask<64;mask++){
  let first=end,last=0;
  for(const d of ORDER)if(counts[d]&&(d===6||!(mask&(1<<d)))){first=Math.min(first,offsets[d]);last=Math.max(last,offsets[d]+counts[d]);}
  ranges[mask*2]=last>first?first:0;ranges[mask*2+1]=Math.max(0,last-first);
 }
 const plan={ranges,index:g.index,count:source.length};plans.set(g,plan);return plan;
}
function cachedExtents(m){
 const version=m.instanceMatrix.version;
 let e=extents.get(m);
 if(!e||e.version!==version||e.count!==m.count){e={version,count:m.count,groups:voxelInstanceExtents(m)};extents.set(m,e);}
 return e.groups;
}
function release(record){
 if(!record.active)return;
 record.geometry.setDrawRange(record.start,record.count);
 record.active=false;record.pass.active.delete(record);record.geometry=null;record.pass=null;
}
function selectRange(m,camera,g,material,group){
 const pass=passes.get(camera);
 if(!pass||!m.isInstancedMesh||m.castShadow||!m.count||group||!g.boundingBox||material?.side!==T.FrontSide||material.transparent||material.wireframe)return;
 const plan=plans.get(g);
 if(!plan||plan.index!==g.index||g.drawRange.start!==0||g.drawRange.count<plan.count)return;
 const stats=pass.stats;
 if(pass.workMs>=pass.budgetMs){stats.voxelBackfaceBudgetSkips++;return;}
 // Tiny batches do not justify a separate CPU test. Never hide a batch
 // solely because its cost or the per-pass CPU budget is small.
 if(plan.count*m.count/3<pass.minTriangles)return;
 const start=pass.clock();
 try{
  const groups=cachedExtents(m);if(!groups)return;
  pass.inverse.copy(m.matrixWorld).invert();pass.localEye.copy(pass.eye).applyMatrix4(pass.inverse);
  const mask=voxelBackfaceMask(groups,pass.localEye,g.boundingBox),offset=plan.ranges[mask*2],count=plan.ranges[mask*2+1];
  if(count>=plan.count)return;
  let record=drawRecords.get(m);if(record?.active)return;
  if(!record){record={active:false};drawRecords.set(m,record);}
  Object.assign(record,{geometry:g,start:g.drawRange.start,count:g.drawRange.count,pass,active:true});
  pass.active.add(record);g.setDrawRange(offset,count);
  stats[pass.mirror?'voxelBackfaceMirrorTriangles':'voxelBackfaceTriangles']+=(plan.count-count)*m.count/3;stats.voxelBackfaceBatches++;
 }finally{const ms=pass.clock()-start;pass.workMs+=ms;stats.voxelBackfaceMs+=ms;}
}
// Install once, at instance publication. The callbacks use "this" so the
// visibility compactor can share them without capturing the source mesh.
// Three invokes onBeforeRender before reading geometry.drawRange; the
// original callback sees the actual range for profiling. Restore before
// any later draw, including another instance sharing the same geometry.
export function installVoxelDirectionalDraw(m){
 if(installed.has(m))return;installed.add(m);
 const before=m.onBeforeRender,after=m.onAfterRender;
 m.onBeforeRender=function(renderer,scene,camera,g,material,group){
  selectRange(this,camera,g,material,group);
  before?.call(this,renderer,scene,camera,g,material,group);
 };
 m.onAfterRender=function(renderer,scene,camera,g,material,group){
  const r=drawRecords.get(this);if(r?.active&&r.geometry===g)release(r);
  after?.call(this,renderer,scene,camera,g,material,group);
 };
}
export function createVoxelFaceCulling({clock=()=>performance.now(),budgetMs=2,minTriangles=512}={}){
 let camera=null,pass=null;
 const stats={voxelBackfaceTriangles:0,voxelBackfaceMirrorTriangles:0,voxelBackfaceBatches:0,voxelBackfaceMs:0,voxelBackfaceVariants:0,voxelBackfaceBudgetSkips:0};
 const eye=new T.Vector3(),inverse=new T.Matrix4(),localEye=new T.Vector3(),active=new Set();
 function restore(){if(pass){for(const r of active)release(r);if(passes.get(camera)===pass)passes.delete(camera);}camera=null;pass=null;}
 function startFrame(){restore();for(const k in stats)stats[k]=0;}
 function begin(next,roots,mirror=false){
  restore();if(!next?.isPerspectiveCamera||budgetMs<=0)return;
  next.updateMatrixWorld();eye.setFromMatrixPosition(next.matrixWorld);camera=next;
  pass={stats,active,eye,inverse,localEye,clock,budgetMs,minTriangles,workMs:0,mirror};passes.set(camera,pass);
 }
 return {startFrame,begin,restore,stats:()=>({...stats,voxelBackfaceIndexBytes:0,voxelBackfaceCachedVariants:0,voxelBackfaceCacheEvictions:0}),dispose:restore};
}
