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
