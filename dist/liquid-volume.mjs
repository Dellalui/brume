// Sparse column intervals. Saved construction blocks remain editable seeds;
// fluid occupancy and the render frontier are separate representations.
const EPS=1e-6,key=(x,y)=>x+','+y;
export function createLiquidRuns(cells,{height=b=>b.h,mergeStyles=false,join=()=>true}={}){
 const columns=new Map();let runCount=0,volume=0;
 for(const b of cells){
  const h=height(b);
  if(!Number.isFinite(h)||h<=EPS||![b.x,b.y,b.z].every(Number.isFinite))continue;
  const k=key(b.x,b.y);if(!columns.has(k))columns.set(k,[]);
  columns.get(k).push({lo:b.z,hi:b.z+h,kind:b.kind,style:b.style,topCell:b});
 }
 for(const [k,list]of columns){
  list.sort((a,b)=>a.lo-b.lo||a.hi-b.hi);const runs=[];
  for(const b of list){
   const a=runs.at(-1);
   if(a&&a.kind===b.kind&&(!mergeStyles||JSON.stringify(a.style)===JSON.stringify(b.style))&&b.lo<=a.hi+EPS&&join(a.topCell,b.topCell)){
    if(b.hi>=a.hi){a.hi=b.hi;a.topCell=b.topCell;}
   }else runs.push(b);
  }
  columns.set(k,runs);runCount+=runs.length;for(const r of runs)volume+=r.hi-r.lo;
 }
 const column=(x,y)=>columns.get(key(x,y))||[];
 function at(x,y,z){return column(x,y).find(r=>z>=r.lo-EPS&&z<r.hi-EPS)||null;}
 function covers(x,y,lo,hi,kind){
  let cursor=lo;
  for(const r of column(x,y)){
   if(r.kind!==kind||r.hi<cursor+EPS)continue;
   if(r.lo>cursor+EPS)return false;
   cursor=Math.max(cursor,r.hi);if(cursor>=hi-EPS)return true;
  }
  return false;
 }
 return {column,at,covers,stats:{columns:columns.size,runs:runCount,volume}};
}
export function liquidBoundary(cells){
 const full=createLiquidRuns(cells.filter(b=>(b.renderH??b.h)>=b.h-EPS));
 const boundary=[],buried=new Set();
 for(const b of cells){
  const {x,y,z,h,kind}=b;
  // Require fully occupied neighbours, including the cells above and
  // below. A sloped or fractional surface can never hide a dry face.
  if(full.covers(x,y,z-.001,z+h+.001,kind)&&
     [[1,0],[-1,0],[0,1],[0,-1]].every(([dx,dy])=>full.covers(x+dx,y+dy,z,z+h,kind)))buried.add(b);
  else boundary.push(b);
 }
 return {boundary,buried};
}
export const LIQUID_QUANTA=16;
const CAP=LIQUID_QUANTA/2,dirs=[[1,0],[-1,0],[0,1],[0,-1]],cellKey=(x,y,k)=>x+','+y+','+k;
// Conservative finite-volume solver on half-height cells. A queue entry
// is revisited only after a neighbouring transfer, not once per frame.
// Gravity wins over lateral equalization; lava retains a thicker film.
// No mass is discarded when the budget is reached.
export function settleLiquidVolumes(seeds,{isOpen=()=>true,maxCells=12000,maxVisits=96000}={}){
 const cells=new Map(),openCache=new Map(),pending=new Set(),queue=[];
 let initialUnits=0,rejectedUnits=0,visits=0,moves=0,limited=false,peak=0;
 const open=(x,y,k)=>{const id=cellKey(x,y,k);if(!openCache.has(id))openCache.set(id,!!isOpen(x,y,k/2));return openCache.get(id)};
 const styleKey=b=>b.kind+'|'+JSON.stringify(b.style||null);
 function wake(x,y,k){const id=cellKey(x,y,k);if(cells.has(id)&&!pending.has(id)){pending.add(id);queue.push(id);peak=Math.max(peak,pending.size);}}
 function wakeAround(b){wake(b.x,b.y,b.k);wake(b.x,b.y,b.k+1);wake(b.x,b.y,b.k-1);for(const [dx,dy]of dirs){wake(b.x+dx,b.y+dy,b.k);wake(b.x+dx,b.y+dy,b.k+1);}}
 for(const seed of [...seeds].sort((a,b)=>a.z-b.z||a.y-b.y||a.x-b.x||a.kind.localeCompare(b.kind))){
  const units=Math.max(0,Math.round(seed.h*LIQUID_QUANTA)),start=Math.round(seed.z*2);
  initialUnits+=units;
  for(let left=units,k=start;left>0;k++){
   const fill=Math.min(CAP,left),id=cellKey(seed.x,seed.y,k);left-=fill;
   const old=cells.get(id);
   if(!open(seed.x,seed.y,k)||old&&old.styleKey!==styleKey(seed)){rejectedUnits+=fill;continue;}
   const add=Math.min(fill,CAP-(old?.units||0));rejectedUnits+=fill-add;
   if(add>0){if(old)old.units+=add;else cells.set(id,{x:seed.x,y:seed.y,k,kind:seed.kind,style:seed.style,styleKey:styleKey(seed),units:add});}
  }
 }
 const seedCells=cells.size,cellLimit=Math.max(seedCells,Math.floor(maxCells));
 function capacity(b,x,y,k){
  const id=cellKey(x,y,k),other=cells.get(id);
  if(other)return other.styleKey===b.styleKey?CAP-other.units:0;
  return open(x,y,k)?CAP:0;
 }
 function movable(b){
  if(capacity(b,b.x,b.y,b.k-1)>0)return true;
  const threshold=b.kind==='lava'?2:1;
  return dirs.some(([dx,dy])=>{const cap=capacity(b,b.x+dx,b.y+dy,b.k);return cap>0&&b.units-(CAP-cap)>threshold;});
 }
 for(const b of cells.values())if(movable(b))wake(b.x,b.y,b.k);
 const activeSeeds=pending.size;
 function transfer(b,x,y,k,amount){
  const id=cellKey(x,y,k),other=cells.get(id);
  const n=Math.min(b.units,amount,capacity(b,x,y,k));
  if(n<=0)return false;
  if(!other&&cells.size>=cellLimit&&n!==b.units){limited=true;return false;}
  b.units-=n;if(!b.units)cells.delete(cellKey(b.x,b.y,b.k));
  const dest=other||{x,y,k,kind:b.kind,style:b.style,styleKey:b.styleKey,units:0};
  dest.units+=n;cells.set(id,dest);moves++;wakeAround(b);wakeAround(dest);return true;
 }
 for(let cursor=0;cursor<queue.length&&visits<maxVisits;cursor++){
  const id=queue[cursor];pending.delete(id);const b=cells.get(id);if(!b)continue;
  visits++;
  if(transfer(b,b.x,b.y,b.k-1,b.units))continue;
  const threshold=b.kind==='lava'?2:1;
  for(const [dx,dy]of dirs){
   if(!b.units)break;
   const cap=capacity(b,b.x+dx,b.y+dy,b.k),difference=b.units-(CAP-cap);
   if(cap>0&&difference>threshold)transfer(b,b.x+dx,b.y+dy,b.k,Math.floor(difference/2));
  }
 }
 if(pending.size)limited=true;
 const result=[...cells.values()].sort((a,b)=>a.k-b.k||a.y-b.y||a.x-b.x).map(b=>({x:b.x,y:b.y,z:b.k/2,h:.5,renderH:b.units/LIQUID_QUANTA,kind:b.kind,style:b.style,source:false,finite:true,units:b.units}));
 return {cells:result,initialUnits,rejectedUnits,units:result.reduce((n,b)=>n+b.units,0),seedCells,activeSeeds,visits,moves,peak,pending:pending.size,limited};
}
// Interpolate the same diagonal used by the surface mesh (not a visual
// approximation based on the original source block's full height).
export function liquidTriangleHeight(p,u,v){
 const a=p[0][1],b=p[1][1],c=p[2][1],d=p[3][1];
 return v>=u?a+(b-a)*v+(c-b)*u:a+(d-a)*u+(c-d)*v;
}
