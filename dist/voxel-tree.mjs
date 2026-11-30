// Experimental voxel tree: one deterministic volume, one greedy surface.
// Coordinates use the growth graph convention: x/y horizontal, z vertical.
import {prepareVoxelDirectionalRanges} from './voxel-face-culling.mjs';
const key=(x,y,z)=>x+','+y+','+z;
export function voxelTree(graph,clusters,{step=.5,density=.8,seed=0}={}){
 const cells=new Map(),put=(x,y,z,m)=>{const k=key(x,y,z);if(m===0||!cells.has(k))cells.set(k,{x,y,z,m})};
 const hash=(x,y,z)=>{let n=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791)^seed;n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296};
 const cell=n=>Math.floor(n/step);
 for(const n of graph){
  const p=graph[n[4]]||n,d=Math.hypot(n[0]-p[0],n[1]-p[1],n[2]-p[2]),count=Math.max(1,Math.ceil(d/step*3));
  let prev=null;
  for(let i=0;i<=count;i++){
   const t=i/count,q=[0,1,2].map(a=>cell(p[a]+(n[a]-p[a])*t));
   if(prev){const v=prev.slice();for(let a=0;a<3;a++)while(v[a]!==q[a]){v[a]+=Math.sign(q[a]-v[a]);put(...v,0)}}
   put(...q,0);prev=q;
   const r=p[3]+(n[3]-p[3])*t;if(r>step*.65)for(const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]])put(q[0]+x,q[1]+y,q[2],0);
  }
 }
 for(const c of clusters){
  const {x,y,z,rx,ry,rz}=c;if(![x,y,z,rx,ry,rz].every(Number.isFinite)||Math.min(rx,ry,rz)<=0)continue;
  for(let k=cell(z-rz);k<=cell(z+rz);k++)for(let j=cell(y-ry);j<=cell(y+ry);j++)for(let i=cell(x-rx);i<=cell(x+rx);i++){
   const d=((i+.5)*step-x)**2/rx**2+((j+.5)*step-y)**2/ry**2+((k+.5)*step-z)**2/rz**2;
   if(d<=1&&(d<.60||hash(i,j,k)<density))put(i,j,k,1);
  }
 }
 return cells;
}
function partitionFaceMaskReference(source,transpose=false){
 const mask=new Set(transpose?[...source].map(k=>k.split(',').reverse().join(',')):source),rects=[];
 const ordered=[...mask].map(k=>k.split(',').map(Number)).sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
 for(const [x,y]of ordered){if(!mask.has(x+','+y))continue;let w=1,h=1;while(mask.has((x+w)+','+y))w++;
  outer:while(true){for(let i=0;i<w;i++)if(!mask.has((x+i)+','+(y+h)))break outer;h++;}
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)mask.delete((x+i)+','+(y+j));
  rects.push(transpose?[y,x,h,w]:[x,y,w,h]);
 }
 return rects;
}
// Sparse rows of occupancy bits. Merge a run with subsequent rows using
// AND and clear the whole rectangle at once. Keep the exact old traversal
// order and a safe fallback for unusually wide custom trees.
function partitionFaceMaskBinary(source,transpose=false){
 const points=[];let minX=Infinity,maxX=-Infinity;
 for(const k of source){const sep=k.indexOf(','),a=Number(k.slice(0,sep)),b=Number(k.slice(sep+1)),x=transpose?b:a,y=transpose?a:b;points.push([x,y]);minX=Math.min(minX,x);maxX=Math.max(maxX,x);}
 if(!points.length)return [];
 if(maxX-minX>4096)return partitionFaceMaskReference(source,transpose);
 const rows=new Map();
 for(const [x,y]of points)rows.set(y,(rows.get(y)||0n)|(1n<<BigInt(x-minX)));
 const result=[];
 for(const y of [...rows.keys()].sort((a,b)=>a-b)){
  let row=rows.get(y)||0n;
  while(row){
   const shift=(row&-row).toString(2).length-1;let runBits=row>>BigInt(shift),w=0,h=1;
   while(runBits&1n){w++;runBits>>=1n;}
   const run=((1n<<BigInt(w))-1n)<<BigInt(shift);
   while(((rows.get(y+h)||0n)&run)===run)h++;
   for(let j=0;j<h;j++)rows.set(y+j,(rows.get(y+j)||0n)&~run);
   const x=minX+shift;result.push(transpose?[y,x,h,w]:[x,y,w,h]);row=rows.get(y)||0n;
  }
 }
 return result;
}
export function greedyTreeFaces(cells,step=.5,{compareAxes=true,binary=true}={}){
 const partitionFaceMask=binary?partitionFaceMaskBinary:partitionFaceMaskReference;
 const planes=new Map();
 for(const c of cells.values())for(let a=0;a<3;a++)for(const sign of [-1,1]){
  const p=[c.x,c.y,c.z],n=p.slice();n[a]+=sign;
  const neighbor=cells.get(key(...n));if(neighbor&&!(c.m===0&&neighbor.m===1))continue;
  const u=(a+1)%3,v=(a+2)%3,plane=p[a]+(sign>0?1:0),id=[a,sign,plane,c.m].join(',');
  if(!planes.has(id))planes.set(id,new Set());planes.get(id).add(p[u]+','+p[v]);
 }
 const faces=[];
 for(const [id,mask] of planes){
  const [a,sign,plane,m]=id.split(',').map(Number),u=(a+1)%3,v=(a+2)%3;
  const rows=partitionFaceMask(mask),cols=compareAxes?partitionFaceMask(mask,true):rows;
  for(const [x,y,w,h]of (cols.length<rows.length?cols:rows)){
   const points=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([i,j])=>{const p=[];p[a]=plane*step;p[u]=i*step;p[v]=j*step;return p});
   if(sign<0)points.reverse();faces.push({points,m,axis:a,sign});
  }
 }
 return faces;
}

// A block tree uses a half-cell lattice, with full leaf blocks and half-height
// slabs. Thin wood occupies quarter-block footprints; all surfaces are merged.
// The lattice is transient, not a collection of scene objects.
export function blockTreeCells(graph,clusters,config={},seed=0){
 const cells=voxelTree(graph,[],{step:.5,seed});
 const hash=(x,y,z)=>{let n=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791)^seed;n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296};
 const leafBlocks=new Map(),density=config.foliageDensity??.8;
 if(density>0)for(const c of clusters){
  const {x,y,z,rx,ry,rz}=c;if(![x,y,z,rx,ry,rz].every(Number.isFinite)||Math.min(rx,ry,rz)<=0)continue;
  for(let k=Math.floor(z-rz);k<=Math.floor(z+rz);k++)for(let j=Math.floor(y-ry);j<=Math.floor(y+ry);j++)for(let i=Math.floor(x-rx);i<=Math.floor(x+rx);i++){
   const q=((i+.5-x)/rx)**2+((j+.5-y)/ry)**2+((k+.5-z)/rz)**2;
   if(q>1.15||q>.75&&hash(i,j,k)>.55+density*.45)continue;
   const id=key(i,j,k),old=leafBlocks.get(id),height=q>.82&&hash(i,j,k)<.5?1:2;
   leafBlocks.set(id,{i,j,k,height:Math.max(old?.height||0,height)});
  }
 }
 for(const {i,j,k,height} of leafBlocks.values()){
  const h=leafBlocks.has(key(i,j,k+1))?2:height;
  for(let z=0;z<h;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++){
   const p={x:i*2+x,y:j*2+y,z:k*2+z,m:1},id=key(p.x,p.y,p.z);if(!cells.has(id))cells.set(id,p);
  }
 }
 return cells;
}
// Indexed two-material geometry. Graph coordinates x/y/z map to Three x/z/y,
// a handedness change: reverse winding so the outer surfaces face outward.
export function blockTreeGeometry(T,graph,clusters,config={},seed=0){
 return blockFacesGeometry(T,greedyTreeFaces(blockTreeCells(graph,clusters,config,seed)));
}
function blockFacesGeometry(T,faces,offsetX=0,offsetY=0){
 function geometry(material){
  const pos=[],normal=[],uv=[],index=[],occluders=[],vertices=new Map(),g=new T.BufferGeometry();
  for(const f of faces){
   if(f.m!==material)continue;
   const n=[0,0,0];n[f.axis]=f.sign;
   const a=(f.axis+1)%3,b=(f.axis+2)%3,ids=[];
   // Reuse exact corner/normal/UV tuples across adjoining quads. This
   // reduces vertex transforms and vertex memory without moving a face.
   for(const p of f.points){const id=f.axis+','+f.sign+','+p.join(',');let i=vertices.get(id);if(i===undefined){i=pos.length/3;vertices.set(id,i);pos.push(p[0]-offsetX,p[2],p[1]-offsetY);normal.push(n[0],n[2],n[1]);uv.push(p[a],p[b]);}ids.push(i);}
   const area=Math.abs((f.points[2][a]-f.points[0][a])*(f.points[2][b]-f.points[0][b]));
   if(area>=.5)occluders.push({points:f.points.flatMap(p=>[p[0]-offsetX,p[2],p[1]-offsetY]),normal:[n[0],n[2],n[1]],area});
   index.push(ids[0],ids[2],ids[1],ids[0],ids[3],ids[2]);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Int8BufferAttribute(normal.map(n=>n*127),3,true));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
  if(index.length){g.computeBoundingBox();g.computeBoundingSphere();prepareVoxelDirectionalRanges(g);}
  g.userData.voxelOccluders=occluders.sort((a,b)=>b.area-a.area).slice(0,16);
  return g;
 }
 return {wood:geometry(0),leaves:geometry(1)};
}
export const usesBlockTrees=map=>map?.terrainGenerator?.treeMode==='blocks';
export const treeLeafMaterialKind=config=>config?.foliageColor&&config.foliageColor.toLowerCase()<'#52763a'?'darktreeleaves':'treeleaves';

// World storage accepts integer horizontal cells and half-height vertical
// slots. Quantize the procedural recipe once into exactly those blocks.
export function treeWorldBlocks(graph,clusters,config={},seed=0,{x=0,y=0,z=0,angle=0,scale=1}={}){
 const cells=blockTreeCells(graph,clusters,config,seed),slots=new Map(),co=Math.cos(angle),si=Math.sin(angle);
 for(const c of cells.values()){
  const a=(c.x+.5)*.5*scale,b=(c.y+.5)*.5*scale,ix=Math.floor(x+a*co-b*si),iy=Math.floor(y+a*si+b*co),iz=Math.floor((z+(c.z+.5)*.5*scale)*2)/2;
  const id=key(ix,iy,iz),old=slots.get(id);if(!old||c.m===0)slots.set(id,{x:ix,y:iy,z:iz,m:c.m});
 }
 return worldBlocksFromSlots(slots,config);
}
function worldBlocksFromSlots(slots,config){
 const out=[],used=new Set();
 for(const p of [...slots.values()].sort((a,b)=>a.z-b.z||a.x-b.x||a.y-b.y)){
  const id=key(p.x,p.y,p.z);if(used.has(id))continue;
  const next=key(p.x,p.y,p.z+.5),height=slots.get(next)?.m===p.m?1:.5;if(height===1)used.add(next);
  out.push({...p,height,material:p.m===0?(config.material||'oak'):treeLeafMaterialKind(config)});
 }
 return out;
}

// Natural tree variants are quantized once in world units, independently
// of the camera. Only the four grid-preserving rotations are allowed.
// A single block layout is shared by the preview mesh and actual placement.
export function naturalBlockTreeTransform(site,recipe){
 const turns=((Math.round((site.angle||0)/(Math.PI/2))%4)+4)%4;
 return {turns,angle:turns*Math.PI/2,scale:Math.max(.25,Math.round((recipe.scale||1)*4)/4)};
}
export function naturalBlockTreeLayout(graph,clusters,config,seed,scale=1){
 // Scaling just the centres of half-cells skips vertical slots when
 // scale exceeds one. Rasterize the actual scaled cell volume instead.
 // Keep the old small-tree layout and material priority unchanged.
 if(scale<=1)return treeWorldBlocks(graph,clusters,config,seed,{x:.5,y:.5,z:0,scale});
 const slots=new Map(),step=.5*scale,eps=1e-9;
 for(const c of blockTreeCells(graph,clusters,config,seed).values()){
  const x0=Math.floor(.5+c.x*step+eps),x1=Math.ceil(.5+(c.x+1)*step-eps);
  const y0=Math.floor(.5+c.y*step+eps),y1=Math.ceil(.5+(c.y+1)*step-eps);
  const z0=Math.floor(c.z*scale+eps),z1=Math.ceil((c.z+1)*scale-eps);
  for(let iz=z0;iz<z1;iz++)for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   const z=iz*.5,k=key(x,y,z),old=slots.get(k);if(!old||c.m===0)slots.set(k,{x,y,z,m:c.m});
  }
 }
 return worldBlocksFromSlots(slots,config);
}
export function naturalBlockTreeWorldBlocks(graph,clusters,config,seed,{x=0,y=0,z=0,angle=0,scale=1}={}){
 const turns=naturalBlockTreeTransform({angle},{scale}).turns,bz=Math.floor(z*2+1e-7)/2;
 return naturalBlockTreeLayout(graph,clusters,config,seed,scale).map(b=>{
  let a=b.x,c=b.y;for(let i=0;i<turns;i++)[a,c]=[-c,a];
  return {...b,x:Math.floor(x)+a,y:Math.floor(y)+c,z:bz+b.z};
 });
}
export function naturalBlockTreeGeometry(T,graph,clusters,config,seed,scale=1){
 const cells=new Map();
 for(const b of naturalBlockTreeLayout(graph,clusters,config,seed,scale)){
  for(let k=0;k<Math.round(b.height*2);k++)for(let j=0;j<2;j++)for(let i=0;i<2;i++){
   const x=b.x*2+i,y=b.y*2+j,z=Math.round(b.z*2)+k;cells.set(key(x,y,z),{x,y,z,m:b.m});
  }
 }
 return blockFacesGeometry(T,greedyTreeFaces(cells),.5,.5);
}
