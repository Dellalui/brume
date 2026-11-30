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
const sameWall=(a,b)=>a.dx===b.dx&&a.dy===b.dy&&plane(a)===plane(b)&&(a.cover||'')===(b.cover||'')&&(!a.cover||a.z+a.h/2===b.z+b.h/2);
function mergeEqualTerrainWalls(walls){
 const rows=sweep(walls,(a,b)=>orientation(a,b)||a.z-b.z||a.h-b.h||along(a)-along(b),(a,b)=>{
  if(!sameWall(a,b)||a.z!==b.z||a.h!==b.h||along(a)+a.w/2!==along(b)-b.w/2)return null;
  const center=along(a)+b.w/2;return {...a,[a.dx?'y':'x']:center,w:a.w+b.w};
 });
 return sweep(rows,(a,b)=>orientation(a,b)||along(a)-along(b)||a.w-b.w||a.z-b.z,(a,b)=>sameWall(a,b)&&along(a)===along(b)&&a.w===b.w&&a.z+a.h/2===b.z-b.h/2?{...a,z:a.z+b.h/2,h:a.h+b.h}:null);
}
function repartitionWallPlane(list){
 if(list.length<3)return list;
 const us=new Set(),zs=new Set(),rects=[];
 for(const p of list){
  const u=along(p),r=[u-p.w/2,u+p.w/2,p.z-p.h/2,p.z+p.h/2];
  if(!r.every(Number.isFinite)||r[0]>=r[1]||r[2]>=r[3])return list;
  us.add(r[0]);us.add(r[1]);zs.add(r[2]);zs.add(r[3]);rects.push(r);
 }
 const u=[...us].sort((a,b)=>a-b),z=[...zs].sort((a,b)=>a-b);
 // Cap temporary work on extremely irregular planes. The old exact
 // partition remains valid and never loses geometry.
 if((u.length-1)*(z.length-1)>65536||u.length>1025)return list;
 const ui=new Map(u.map((v,i)=>[v,i])),zi=new Map(z.map((v,i)=>[v,i])),rows=new Array(z.length-1).fill(0n);
 let work=0;
 for(const r of rects){
  const a=ui.get(r[0]),b=ui.get(r[1]),c=zi.get(r[2]),d=zi.get(r[3]);
  if((work+=d-c)>131072)return list;
  const mask=((1n<<BigInt(b-a))-1n)<<BigInt(a);
  for(let j=c;j<d;j++)rows[j]|=mask;
 }
 const out=[],p=list[0];
 for(let j=0;j<rows.length;j++){
  let row=rows[j];
  while(row){
   const i=(row&-row).toString(2).length-1;let bits=row>>BigInt(i),w=0,h=1;
   while(bits&1n){w++;bits>>=1n;}
   const mask=((1n<<BigInt(w))-1n)<<BigInt(i);
   while(j+h<rows.length&&(rows[j+h]&mask)===mask)h++;
   for(let k=j;k<j+h;k++)rows[k]&=~mask;
   const center=(u[i]+u[i+w])/2;
   out.push({...p,[p.dx?'y':'x']:center,w:u[i+w]-u[i],z:(z[j]+z[j+h])/2,h:z[j+h]-z[j]});
   if(out.length>=list.length)return list;
   row=rows[j];
  }
 }
 return out;
}
export function mergeTerrainWalls(walls){
 const equal=mergeEqualTerrainWalls(walls),planes=new Map(),out=[];
 for(const p of equal){const k=p.dx+','+p.dy+','+plane(p)+','+(p.cover||'')+(p.cover?','+(p.z+p.h/2):'');let group=planes.get(k);if(!group){group=[];planes.set(k,group);}group.push(p);}
 for(const group of planes.values())out.push(...(group[0].cover?group:repartitionWallPlane(group)));
 return out;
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
