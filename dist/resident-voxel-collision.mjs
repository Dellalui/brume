// Compact occupancy of published nearby voxel sectors. The rendering
// layer and the collision system read the same immutable half-cell runs.
// No generation in a camera input handler, no per-tree collision objects.
const sources=new WeakMap();
export function packCollisionColumns(occupied,size){
 const stride=size+2,offsets=new Uint32Array(size*size+1),runs=[];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=y*size+x,c=occupied.get((y+1)*stride+x+1)||[];
  let start=null,end=null;
  for(let j=0;j<c.length;j+=3){
   const lo=c[j],hi=c[j+1];
   if(end===lo){end=hi;continue;}
   if(start!==null)runs.push(start,end);
   start=lo;end=hi;
  }
  if(start!==null)runs.push(start,end);
  offsets[i+1]=runs.length;
 }
 return {size,offsets,runs:Int16Array.from(runs)};
}
export function setResidentVoxelCollision(map,owner,sectors){
 if(!map)return;
 let registered=sources.get(map);
 if(sectors){if(!registered){registered=new Map();sources.set(map,registered);}registered.set(owner,sectors);}
 else if(registered){registered.delete(owner);if(!registered.size)sources.delete(map);}
}
export function visitResidentVoxelCollision(map,x0,x1,y0,y1,emit){
 const owners=sources.get(map);if(!owners)return;
 const size=32,left=Math.floor(x0),right=Math.ceil(x1),top=Math.floor(y0),bottom=Math.ceil(y1);
 for(const sectors of owners.values())for(let cy=Math.floor(top/size);cy<Math.ceil(bottom/size);cy++)for(let cx=Math.floor(left/size);cx<Math.ceil(right/size);cx++){
  const s=sectors.get(size+':'+cx+','+cy)?.collision;if(!s)continue;
  const ox=cx*size,oy=cy*size;
  for(let y=Math.max(oy,top);y<Math.min(oy+size,bottom);y++)for(let x=Math.max(ox,left);x<Math.min(ox+size,right);x++){
   const i=(y-oy)*size+x-ox;
   for(let j=s.offsets[i];j<s.offsets[i+1];j+=2)emit(x+.5,s.runs[j]/2,y+.5,1,(s.runs[j+1]-s.runs[j])/2,1);
  }
 }
}

// Projectiles also query the published far tree layouts. Do not duplicate the
// far forest into dense collision columns or introduce distant camera walls.
// Each source references a shared, sorted template, not individual objects.
const treeSources=new WeakMap(),naturalKinds=new Set(['conifer','deciduous','tropical','savanna']);
export function setResidentTreeCollision(map,owner,sectors){
 if(!map)return;
 let owners=treeSources.get(map);
 if(sectors){if(!owners){owners=new Map();treeSources.set(map,owners);}owners.set(owner,sectors);}
 else if(owners){owners.delete(owner);if(!owners.size)treeSources.delete(map);}
}
function liveTree(map,t){
 const {x,y,site}=t,key=x+','+y;
 if(map.terrainGenerator?.debug?.trees===false&&naturalKinds.has(site.kind))return false;
 if(map.ground?.[key]!==undefined||map.floor?.[key]||map.blocks?.[key])return false;
 const claim=map.naturalForest?.[Math.floor(x/16)+','+Math.floor(y/16)];
 return !naturalKinds.has(site.kind)||!(claim===true||Array.isArray(claim)&&claim.includes(key));
}
export function visitResidentTreeColumn(map,x,y,z0,z1,emit){
 const owners=treeSources.get(map);if(!owners)return;
 for(const sectors of owners.values())for(const size of [32,64,128]){
  const sector=sectors.get(size+':'+Math.floor(x/size)+','+Math.floor(y/size));if(!sector)continue;
  for(const t of sector.projectileTrees||[]){
   const {layout,z,site}=t,a=x-t.x,b=y-t.y;
   if(a<layout.minX||a>layout.maxX||b<layout.minY||b>layout.maxY||(z+layout.minZ)/2>z1||(z+layout.maxZ)/2<z0||!liveTree(map,t))continue;
   const runs=layout.runs;let lo=0,hi=runs.length/5;
   while(lo<hi){const mid=(lo+hi)>>>1,i=mid*5;if(runs[i+1]<b||runs[i+1]===b&&runs[i]<a)lo=mid+1;else hi=mid;}
   for(let i=lo*5;i<runs.length&&runs[i]===a&&runs[i+1]===b;i+=5){
    const base=(z+runs[i+2])/2,height=runs[i+3]/2;
    if(base<=z1&&base+height>=z0)emit(base,height,site,runs[i+4]);
   }
  }
 }
}
