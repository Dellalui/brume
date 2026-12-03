// Fixed-resolution sector surfaces, independent of the origin of a block.
// A face uses four uint16 values (8 bytes), not a matrix or a tree mesh.
// World horizontal axes are x/y; z is counted in half-block units.
import {BLOCKS} from './blocks.mjs';
import {packCollisionColumns} from './resident-voxel-collision.mjs';
import {naturalBlockTreeLayout,naturalBlockTreeTransform} from './voxel-tree.mjs';
import {treeVariant} from './tree-types.mjs';
import {treeFoliage} from './tree-foliage.mjs';
import {isVoxelFoliage} from './voxel-foliage-texture.mjs';
export const VOXEL_MATERIALS=Object.freeze(['',...Object.keys(BLOCKS)]);
const materialIds=new Map(VOXEL_MATERIALS.map((k,i)=>[k,i]));
const leafIds=new Set(['treeleaves','darktreeleaves','leaves','darkleaves'].map(k=>materialIds.get(k)));const leaf=id=>leafIds.has(id);
export const packedOpaqueKind=kind=>!!BLOCKS[kind]?.opaque&&!BLOCKS[kind].emissive&&!['grass','crystal'].includes(kind);
const key=(x,y)=>x+','+y,MIN_Z=-320,MAX_Z=640,WIDTH_Z=MAX_Z-MIN_Z;
const cutoutIds=new Set(VOXEL_MATERIALS.map((kind,id)=>isVoxelFoliage(kind)?id:-1).filter(id=>id>=0));
// A cutout shell may hide another leaf face, never a solid face behind it.
const hides=(source,neighbor)=>!cutoutIds.has(neighbor)||cutoutIds.has(source);
const woodIds=new Set(['oak','pinewood','birchwood'].map(k=>materialIds.get(k)));const role=(id,dir)=>woodIds.has(id)&&dir>=4?(dir===5?'top':'bottom'):'side';
const blueprintCache=new Map();
const BLUEPRINT_BUDGET=4*1024*1024;let blueprintBytes=0,blueprintAdoptions=0;
function rememberBlueprint(value){
 const old=blueprintCache.get(value.id);if(old){blueprintCache.delete(value.id);blueprintCache.set(value.id,old);return false;}
 const bytes=value.runs.byteLength;
 while(blueprintCache.size&&blueprintBytes+bytes>BLUEPRINT_BUDGET){const k=blueprintCache.keys().next().value;blueprintBytes-=blueprintCache.get(k).runs.byteLength;blueprintCache.delete(k);}
 if(bytes>BLUEPRINT_BUDGET)return false;
 blueprintCache.set(value.id,value);blueprintBytes+=bytes;return true;
}
// Worker and foreground use the same deterministic recipe/transform.
// Reuse the already computed collision blueprints before a later exact
// synchronous edit. The original 4 MiB cache budget is unchanged.
export function adoptPackedBlueprints(plans){
 const seen=new Set();let adopted=0;
 for(const p of plans)for(const t of p.projectileTrees||[]){
  const v=t.layout;if(!v||typeof v.id!=='string'||seen.has(v.id)||!(v.runs instanceof Int16Array)||v.runs.length%5!==0||
   ![v.minX,v.minY,v.maxX,v.maxY,v.minZ,v.maxZ].every(Number.isFinite))continue;
  seen.add(v.id);if(rememberBlueprint(v))adopted++;
 }
 blueprintAdoptions+=adopted;return adopted;
}
function blueprint(site,recipe){
 const tr=naturalBlockTreeTransform(site,recipe),id=recipe.key+':'+tr.scale+':'+tr.turns;
 let value=blueprintCache.get(id);
 if(value){blueprintCache.delete(id);blueprintCache.set(id,value);return value;}
 const v=treeVariant(recipe.config,recipe.variant),tree={type:'tree',treeGraph:v.graph,treeConfig:recipe.config,treeVariantSeed:v.seed};
 const columns=new Map();
 for(const b of naturalBlockTreeLayout(v.graph,treeFoliage(tree),recipe.config,v.seed,tr.scale)){
  let x=b.x,y=b.y;for(let i=0;i<tr.turns;i++)[x,y]=[-y,x];
  const k=key(x,y),m=materialIds.get(b.material);if(!m)continue;
  if(!columns.has(k))columns.set(k,{x,y,runs:[]});
  columns.get(k).runs.push([b.z*2,b.height*2,m]);
 }
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,minZ=Infinity,maxZ=-Infinity;const data=[];
 for(const {x,y,runs}of columns.values()){
  minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
  let prev=null;
  for(const [z,h,m]of runs.sort((a,b)=>a[0]-b[0])){
   minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z+h);
   if(prev&&prev[2]+prev[3]===z&&prev[4]===m)prev[3]+=h;
   else{prev=[x,y,z,h,m];data.push(prev);}
  }
 }
 // Sort columns for binary lookup by projectile collision. The same compact
 // immutable blueprint is shared by every tree of this variant and rotation.
 data.sort((a,b)=>a[1]-b[1]||a[0]-b[0]||a[2]-b[2]);
 const runs=Int16Array.from(data.flat());value={id,runs,minX,minY,maxX,maxY,minZ,maxZ};
 rememberBlueprint(value);return value;
}
// A visual-only LOD for very distant natural canopies. Never modify the
// authoritative layout (including all holes and half-blocks) used for
// projectile collision. Wood, explicit blocks and close trees stay exact.
// A 2x2x2 world-cell bin uses the dominant existing leaf material. Clip
// every bin to the original canopy extent so it cannot grow the tree's AABB.
const coarseLayouts=new WeakMap();
function coarseLeafLayout(layout){
 let cached=coarseLayouts.get(layout);if(cached)return cached;
 const exact=layout.runs,bins=new Map(),out=[];
 let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
 for(let i=0;i<exact.length;i+=5){
  const [x,y,z,h,m]=exact.subarray(i,i+5);
  if(!leaf(m)){out.push(x,y,z,h,m);continue;}
  minX=Math.min(minX,x);minY=Math.min(minY,y);minZ=Math.min(minZ,z);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);maxZ=Math.max(maxZ,z+h);
  for(let k=Math.floor(z/4);k<=Math.floor((z+h-1)/4);k++){
   const bx=Math.floor(x/2)*2,by=Math.floor(y/2)*2,bz=k*4,id=bx+','+by+','+bz;
   let b=bins.get(id);if(!b){b={x:bx,y:by,z:bz,materials:new Map()};bins.set(id,b);}
   b.materials.set(m,(b.materials.get(m)||0)+Math.min(z+h,bz+4)-Math.max(z,bz));
  }
 }
 if(!bins.size)return layout;
 for(const b of bins.values()){
  const m=[...b.materials].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0][0],z=Math.max(minZ,b.z),h=Math.min(maxZ,b.z+4)-z;
  for(let y=Math.max(minY,b.y);y<=Math.min(maxY,b.y+1);y++)for(let x=Math.max(minX,b.x);x<=Math.min(maxX,b.x+1);x++)out.push(x,y,z,h,m);
 }
 cached={id:layout.id+'|leaf-lod2',runs:Int16Array.from(out)};
 coarseLayouts.set(layout,cached);return cached;
}
export function farVoxelDetail(origin,radius,quality){
 // Keep existing small horizons exact. Max is always the old full mesh.
 if(radius<1024||quality==='max'||quality==='off')return null;
 const distance=quality==='high'?1024:quality==='low'?384:quality==='extreme'?256:512;
 return {x:Math.floor(origin.x/128)*128+64,y:Math.floor(origin.y/128)*128+64,distance};
}
// Rectangles are greedy merged across all blocks in a sector, not per
// tree. A one-column halo participates in visibility but never owns faces.
function bitRows(rows,emit){
 for(const y of [...rows.keys()].sort((a,b)=>a-b)){
  let r=rows.get(y)||0n;
  while(r){const x=(r&-r).toString(2).length-1;let bits=r>>BigInt(x),w=0,h=1;while(bits&1n){w++;bits>>=1n;}
   const mask=((1n<<BigInt(w))-1n)<<BigInt(x);
   while(((rows.get(y+h)||0n)&mask)===mask)h++;
   for(let j=0;j<h;j++)rows.set(y+j,(rows.get(y+j)||0n)&~mask);
   emit(x,y,w,h);r=rows.get(y)||0n;
  }
 }
}
// A permanent directional ordering lets one instanced draw discard
// a trailing range of provably back-facing quads without new buffers.
// Bounds are exact for each material, not the entire sector envelope.
const DRAW_ORDER=[5,1,3,0,2,4];
function finishGroup(g){
 let length=0;for(const d of g.dirs)length+=d.length;
 const data=new Uint16Array(length),ranges=[],bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
 let offset=0;
 for(const dir of DRAW_ORDER){
  const src=g.dirs[dir];if(!src.length)continue;
  let plane=dir%2?Infinity:-Infinity;
  for(let i=0;i<src.length;i+=4){
   const a=src[i],b=src[i+1],x=a&255,z=a>>>8,y=(b&1023)*.5,w=src[i+2],h=src[i+3];
   const hiX=x+(dir<2?0:w),hiY=y+(dir<4?h*.5:0),hiZ=z+(dir<2?w:dir>=4?h:0);
   bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y);bounds[2]=Math.min(bounds[2],z);
   bounds[3]=Math.max(bounds[3],hiX);bounds[4]=Math.max(bounds[4],hiY);bounds[5]=Math.max(bounds[5],hiZ);
   const p=dir<2?x:dir<4?z:y;plane=dir%2?Math.min(plane,p):Math.max(plane,p);
  }
  data.set(src,offset);offset+=src.length;ranges.push({dir,end:offset/4,plane});
 }
 return {kind:g.kind,face:g.face,data,ranges,bounds};
}
// Partition already-merged quads, never their covered area. A large
// distant sector gets at most four batches per material, with exact bounds.
// Large rectangles crossing the middle stay whole in their owning batch.
// Small groups keep their original draw count.
function finishGroups(g,size,cluster){
 let length=0;for(const d of g.dirs)length+=d.length;
 if(!cluster||size!==128||length<1024*4)return [finishGroup(g)];
 const bins=new Map(),half=size/2;
 for(let dir=0;dir<6;dir++){
  const src=g.dirs[dir];
  for(let i=0;i<src.length;i+=4){
   const a=src[i],x=a&255,y=a>>>8,k=Number(x>=half)+2*Number(y>=half);
   let bin=bins.get(k);if(!bin){bin={kind:g.kind,face:g.face,dirs:Array.from({length:6},()=>[])};bins.set(k,bin);}
   bin.dirs[dir].push(a,src[i+1],src[i+2],src[i+3]);
  }
 }
 if(bins.size<2)return [finishGroup(g)];
 return [...bins.values()].map(finishGroup);
}
// Greedy merging along both axes. Keep the former interval strips when
// the new rectangular partition would produce more quads.
function sideRectangles(strips){
 const rows=new Map(),old=[];
 for(const {z,end,bits}of strips){
  for(let y=z;y<end;y++)rows.set(y,(rows.get(y)||0n)|bits);
  let r=bits;
  while(r){const u=(r&-r).toString(2).length-1;let b=r>>BigInt(u),w=0;while(b&1n){w++;b>>=1n;}r&=~(((1n<<BigInt(w))-1n)<<BigInt(u));old.push([u,z,w,end-z]);}
 }
 const merged=[];bitRows(rows,(u,z,w,h)=>merged.push([u,z,w,h]));
 return merged.length<=old.length?merged:old;
}
function buildSector(job,size,cluster){
 const {x:ox,y:oy,sites,blocks}=job,side=size+2,columns=new Map(),scratch=new Uint8Array(WIDTH_Z),occupied=new Map();
 const append=(x,y,z,h,m,priority)=>{
  x-=ox;y-=oy;if(x< -1||x>size||y< -1||y>size||!m)return;
  const lo=Math.max(MIN_Z,z),hi=Math.min(MAX_Z,z+h);if(hi<=lo)return;
  const i=(y+1)*side+x+1;let c=columns.get(i);if(!c){c=[];columns.set(i,c);}c.push(lo,hi,m,priority);
 };
 for(const s of sites){const a=(s.renderLayout||s.layout).runs;for(let i=0;i<a.length;i+=5)append(s.x+a[i],s.y+a[i+1],s.z+a[i+2],a[i+3],a[i+4],leaf(a[i+4])?0:1);}
 for(const b of blocks)append(b[0],b[1],b[2],b[3],b[4],2);
 let minZ=Infinity,maxZ=-Infinity,voxels=0;
 for(const [i,c]of columns){
  let lo=MAX_Z,hi=MIN_Z;
  for(let j=0;j<c.length;j+=4){lo=Math.min(lo,c[j]);hi=Math.max(hi,c[j+1]);}
  scratch.fill(0,lo-MIN_Z,hi-MIN_Z);
  for(let priority=0;priority<=2;priority++)for(let j=0;j<c.length;j+=4)if(c[j+3]===priority)scratch.fill(c[j+2],c[j]-MIN_Z,c[j+1]-MIN_Z);
  const runs=[];
  for(let z=lo;z<hi;){const m=scratch[z-MIN_Z];let end=z+1;while(end<hi&&scratch[end-MIN_Z]===m)end++;
   if(m){runs.push(z,end,m);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,end);voxels+=end-z;}z=end;
  }
  if(runs.length)occupied.set(i,runs);
 }
 columns.clear();
 if(!occupied.size)return {key:job.key,x:ox,y:oy,size,z:0,height:0,groups:[],voxels:0,faces:0,bytes:0};
 const tops=new Map(),sides=new Map(),groups=new Map(),empty=[];
 function top(x,y,z,m,dir){const k=[dir,z,m].join(',');let e=tops.get(k);if(!e){e={dir,z,m,rows:new Map()};tops.set(k,e);}e.rows.set(y,(e.rows.get(y)||0n)|(1n<<BigInt(x)));}
 function strip(dir,plane,u,z,end,m){const k=[dir,plane,z,end,m].join(',');let e=sides.get(k);if(!e){e={dir,plane,z,end,m,bits:0n};sides.set(k,e);}e.bits|=1n<<BigInt(u);}
 function visibleIntervals(lo,hi,neighbor,m,emit){
  let at=lo;for(let j=0;j<neighbor.length&&at<hi;j+=3){const a=neighbor[j],b=neighbor[j+1];if(b<=at||!hides(m,neighbor[j+2]))continue;if(a>=hi)break;if(a>at)emit(at,Math.min(a,hi));at=Math.max(at,b);}
  if(at<hi)emit(at,hi);
 }
 for(const [i,c]of occupied){
  const x=i%side-1,y=Math.floor(i/side)-1;if(x<0||y<0||x>=size||y>=size)continue;
  const neighbors=[occupied.get(i-1)||empty,occupied.get(i+1)||empty,occupied.get(i-side)||empty,occupied.get(i+side)||empty];
  for(let j=0;j<c.length;j+=3){
   const lo=c[j],hi=c[j+1],m=c[j+2];
   if(j===0||c[j-2]<lo||!hides(m,c[j-1]))top(x,y,lo,m,4);
   if(j+3===c.length||c[j+3]>hi||!hides(m,c[j+5]))top(x,y,hi,m,5);
   for(let dir=0;dir<4;dir++)visibleIntervals(lo,hi,neighbors[dir],m,(z,end)=>strip(dir,dir<2?x+(dir===1?1:0):y+(dir===3?1:0),dir<2?y:x,z,end,m));
  }
 }
 function emit(x,y,z,dir,w,h,m){
  const k=m+':'+role(m,dir);let g=groups.get(k);if(!g){g={kind:VOXEL_MATERIALS[m],face:role(m,dir),dirs:Array.from({length:6},()=>[])};groups.set(k,g);}
  if(x<0||x>size||y<0||y>size||z<minZ||z-minZ>=1024||w<1||h<1)throw Error('Packed voxel face outside sector');
  g.dirs[dir].push(x+(y<<8),z-minZ+(dir<<10),w,h);
 }
 for(const {dir,z,m,rows}of tops.values())bitRows(rows,(x,y,w,h)=>emit(x,y,z,dir,w,h,m));
 const sidePlanes=new Map();
 for(const s of sides.values()){const k=s.dir+','+s.plane+','+s.m;if(!sidePlanes.has(k))sidePlanes.set(k,[]);sidePlanes.get(k).push(s);}
 for(const list of sidePlanes.values()){
  const {dir,plane,m}=list[0];for(const [u,z,w,h]of sideRectangles(list))emit(dir<2?plane:u,dir<2?u:plane,z,dir,w,h,m);
 }
 let bytes=0,faces=0;const packed=[];
 for(const g of groups.values())for(const p of finishGroups(g,size,cluster)){bytes+=p.data.byteLength;faces+=p.data.length/4;packed.push(p);}
 return {key:job.key,x:ox,y:oy,size,z:minZ,height:maxZ-minZ,groups:packed,voxels,faces,bytes,projectileTrees:sites.map(s=>s.renderLayout?{x:s.x,y:s.y,z:s.z,site:s.site,layout:s.layout}:s),...(size===32?{collision:packCollisionColumns(occupied,size)}:{})};
}
export function decodePackedFace(data,i,sector){
 const a=data[i],b=data[i+1];return {x:sector.x+(a&255),y:sector.y+(a>>>8),z:sector.z+(b&1023),dir:b>>>10,w:data[i+2],h:data[i+3]};
}
// Explicit blocks use the same voxel runs and override overlapping
// procedural cells. Exact descriptors authorize reuse of a resident
// buffer; never infer equality from a hash or a merely similar shape.
export function packVoxelSectors(sites,recipeFor,explicit=[],{size=64,known=[],cluster=true,farDetail=null,retainedSector=null}={}){
 if(![32,64,128].includes(size))throw Error('Invalid voxel sector side');
 const jobs=new Map(),old=new Map(known);
 function job(ix,iy){const id=key(ix,iy);let j=jobs.get(id);if(!j){j={key:size+':'+id,x:ix*size,y:iy*size,sites:[],blocks:[]};jobs.set(id,j);}return j;}
 function bins(x0,y0,x1,y1,fn){for(let iy=Math.floor((y0-1)/size);iy<=Math.floor((y1+1)/size);iy++)for(let ix=Math.floor((x0-1)/size);ix<=Math.floor((x1+1)/size);ix++)fn(job(ix,iy));}
 const ordered=sites.slice().sort((a,b)=>a.x-b.x||a.y-b.y||a.z-b.z);
 for(const site of ordered){const recipe=recipeFor(site);if(!recipe)continue;const layout=blueprint(site,recipe);if(!layout.runs.length)continue;
  const x=Math.floor(site.x),y=Math.floor(site.y),z=Math.floor(site.z*2+1e-7),coarse=size===128&&farDetail&&Math.max(Math.abs(x-farDetail.x),Math.abs(y-farDetail.y))>=farDetail.distance,s={x,y,z,site,layout,...(coarse?{renderLayout:coarseLeafLayout(layout)}:{})};
  bins(x+layout.minX,y+layout.minY,x+layout.maxX,y+layout.maxY,j=>j.sites.push(s));
 }
 for(const b of explicit){if(!packedOpaqueKind(b.material)||!Number.isInteger(b.x)||!Number.isInteger(b.y)||!Number.isInteger(b.z*2)||![.5,1].includes(b.height))continue;const v=[b.x,b.y,b.z*2,b.height*2,materialIds.get(b.material)];bins(b.x,b.y,b.x,b.y,j=>j.blocks.push(v));}
 const result=[];
 for(const j of jobs.values()){
  j.blocks.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]||a[3]-b[3]||a[4]-b[4]);
  const signature=JSON.stringify([j.sites.map(s=>[s.x,s.y,s.z,s.layout.id,s.renderLayout?.id||null]),j.blocks,size===128&&cluster?1:0]);
  if(old.get(j.key)===signature){result.push({key:j.key,signature,reuse:true});continue;}
  // Match the exact sector descriptor including its one-cell halo. Only
  // near sectors are admitted. Rebind the current site metadata even when
  // the immutable face/collision arrays are reused from an older window.
  const retained=size===32?retainedSector?.(j.key,signature):null;
  if(retained?.key===j.key&&retained.signature===signature&&retained.size===size&&retained.faces>0){
   result.push({...retained,projectileTrees:j.sites});continue;
  }
  const plan=buildSector(j,size,cluster);if(plan.faces)result.push({...plan,signature});
 }
 return result;
}
export function packedBlueprintStats(){return {packedBlueprints:blueprintCache.size,packedBlueprintBytes:blueprintBytes,packedBlueprintAdoptions:blueprintAdoptions};}
