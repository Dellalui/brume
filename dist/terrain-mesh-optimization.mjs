// Exact surface consolidation, separate from terrain generation, picking,
// vegetation sites and water levels. Each sweep joins adjacent rectangles
// only if their whole shared edge and all rendering attributes agree.
const sameGround=(a,b)=>a.height===b.height&&a.type===b.type&&a.paint===b.paint&&a.tint===b.tint&&a.biome===b.biome&&a.water===b.water;
function sweep(source,sort,join){
 if(source.length<2)return source;
 const sorted=source.slice().sort(sort),out=[];
 for(const r of sorted){
  const last=out.at(-1),merged=last&&join(last,r);
  if(merged)out[out.length-1]=merged;else out.push(r);
 }
 return out;
}
export function mergeTerrainRects(rects){
 // First combine horizontal runs, then equal-width vertical runs.
 const rows=sweep(rects,(a,b)=>a.y-b.y||a.d-b.d||a.x-b.x,(a,b)=>a.y===b.y&&a.d===b.d&&a.x+a.w===b.x&&sameGround(a,b)?{...a,w:a.w+b.w}:null);
 return sweep(rows,(a,b)=>a.x-b.x||a.w-b.w||a.y-b.y,(a,b)=>a.x===b.x&&a.w===b.w&&a.y+a.d===b.y&&sameGround(a,b)?{...a,d:a.d+b.d}:null);
}
const plane=p=>p.dx?p.x:p.y,along=p=>p.dx?p.y:p.x;
const orientation=(a,b)=>a.dx-b.dx||a.dy-b.dy||plane(a)-plane(b);
const sameWall=(a,b)=>a.dx===b.dx&&a.dy===b.dy&&plane(a)===plane(b);
export function mergeTerrainWalls(walls){
 const rows=sweep(walls,(a,b)=>orientation(a,b)||a.z-b.z||a.h-b.h||along(a)-along(b),(a,b)=>{
  if(!sameWall(a,b)||a.z!==b.z||a.h!==b.h||along(a)+a.w/2!==along(b)-b.w/2)return null;
  const center=along(a)+b.w/2;return {...a,[a.dx?'y':'x']:center,w:a.w+b.w};
 });
 return sweep(rows,(a,b)=>orientation(a,b)||along(a)-along(b)||a.w-b.w||a.z-b.z,(a,b)=>sameWall(a,b)&&along(a)===along(b)&&a.w===b.w&&a.z+a.h/2===b.z-b.h/2?{...a,z:a.z+b.h/2,h:a.h+b.h}:null);
}
// Select actual large opaque faces, not synthetic solid mountain boxes.
// Retain at most two plates per subcell so a whole horizon cannot flood
// the frame thread with millions of occluder candidates.
export function terrainOccluderPlates(rects,walls,ox,oy,size){
 const step=Math.max(8,size/8),tops=new Map(),sides=new Map();
 function offer(bins,p,x,y,area){
  if(area<4)return;
  const key=Math.max(0,Math.min(7,Math.floor((x-ox)/step)))+8*Math.max(0,Math.min(7,Math.floor((y-oy)/step)));
  const old=bins.get(key);if(!old||area>old.area)bins.set(key,{p,area});
 }
 for(const p of rects)offer(tops,p,p.x+p.w/2,p.y+p.d/2,p.w*p.d);
 for(const p of walls)offer(sides,p,p.x,p.y,p.w*p.h);
 // World x, elevation, world y; ground is front-facing from above.
 const out=[];
 for(const {p}of tops.values())out.push({top:p.height,area:p.w*p.d,points:[p.x,p.height,p.y,p.x+p.w,p.height,p.y,p.x+p.w,p.height,p.y+p.d,p.x,p.height,p.y+p.d]});
 for(const {p}of sides.values()){
  const x=p.dx?0:p.w/2,y=p.dy?0:p.w/2,h=p.h/2;
  out.push({area:p.w*p.h,points:[p.x-x,p.z-h,p.y-y,p.x+x,p.z-h,p.y+y,p.x+x,p.z+h,p.y+y,p.x-x,p.z+h,p.y-y]});
 }
 return out;
}
