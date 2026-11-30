import {activeCell} from './chunk-index.mjs';
import {groundChunkDescriptor} from './ground-rectangles.mjs';
import {sampleGeneratedTerrain,terrainSurfaceValue,generatedGroundValue} from './terrain-generator.mjs';
import {wallCoverForSurface} from './terrain-wall-cover.mjs';
const dirs=[[1,0],[-1,0],[0,1],[0,-1]],id=(x,y)=>x+','+y;
const coarseTiles=new WeakMap();
function coarseTile(generator,x,y,w,d,step,winter){
 let cache=coarseTiles.get(generator);if(!cache)coarseTiles.set(generator,cache=new Map());
 const key=[x,y,w,d,step,winter?1:0].join(',');
 let cells=cache.get(key);
 if(cells){cache.delete(key);cache.set(key,cells);return cells}
 cells=new Map();
 for(let j=y;j<y+d;j+=step)for(let i=x;i<x+w;i+=step){
  const rw=Math.min(step,x+w-i),rd=Math.min(step,y+d-j);
  const p=sampleGeneratedTerrain(generator,i+rw/2,j+rd/2);
  cells.set(id(i,j),{x:i,y:j,w:rw,d:rd,...terrainSurfaceValue(p,winter)});
 }
 cache.set(key,cells);while(cache.size>768)cache.delete(cache.keys().next().value);
 return cells;
}
export function terrainLodStep(size,quality='1'){
 // Gradual powers of two, never a single plateau per quadtree tile.
 const factor=quality==='0.5'?2:quality==='2'||quality==='3'||quality==='max'?.5:1;
 return Math.max(1,Math.min(32,size*factor));
}
export function clipWaterTriangle(triangle,level=0){
 const poly=[];
 for(let i=0;i<3;i++){
  const a=triangle[i],b=triangle[(i+1)%3],inside=a[1]<level,next=b[1]<level;
  if(inside)poly.push([a[0],level+.002,a[2]]);
  if(inside!==next){const t=(level-a[1])/(b[1]-a[1]);poly.push([a[0]+(b[0]-a[0])*t,level+.002,a[2]+(b[2]-a[2])*t]);}
 }
 const out=[];
 for(let i=1;i+1<poly.length;i++){
  const a=poly[0],b=poly[i],c=poly[i+1],area=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
  if(area>1e-10)out.push(...a,...b,...c);
 }
 return out;
}

// Voxel LOD: horizontal surfaces and explicit vertical faces only.
// A one-chunk exact ring preserves real near walls and excavations.
export function generatedHorizonPlan(map,region,tiles,edits,chunks,quality='1'){
 const rects=[],walls=[],owners=new Map(),winter=map.environment?.season==='winter';
 for(const t of tiles){
  const x=t.x*16,y=t.y*16,w=Math.min(t.size*16,map.width-x),d=Math.min(t.size*16,map.height-y);
  if(w<=0||d<=0)continue;
  const exact=t.exact||t.transition,step=exact?1:terrainLodStep(t.size,quality);
  const tile={x,y,w,d,step,exact,cells:new Map()};
  if(exact){const entry=groundChunkDescriptor(map,t.x,t.y,edits);if(!entry)continue;rects.push(...entry.rects);}
  else {tile.cells=coarseTile(map.terrainGenerator,x,y,w,d,step,winter);for(const r of tile.cells.values())rects.push(r);}
   for(let cy=t.y;cy<t.y+t.size;cy++)for(let cx=t.x;cx<t.x+t.size;cx++)owners.set(id(cx,cy),tile);
 }
 function neighbor(x,y,axis){
  if(!activeCell(map,x,y))return null;
  if(region.cell(x,y))return {...generatedGroundValue(map,x,y,winter),end:(axis==='x'?x:y)+1};
  const t=owners.get(id(Math.floor(x/16),Math.floor(y/16)));if(!t)return null;
  if(t.exact)return {...generatedGroundValue(map,x,y,winter),end:(axis==='x'?x:y)+1};
  const i=t.x+Math.floor((x-t.x)/t.step)*t.step,j=t.y+Math.floor((y-t.y)/t.step)*t.step,r=t.cells.get(id(i,j));
  return r?{...r,end:axis==='x'?r.x+r.w:r.y+r.d}:null;
 }
 // The lower side owns every exposed wall, even across different cell sizes.
 // Split on the actual neighbor boundary, merging equal-height runs.
 for(const r of rects)for(const [dx,dy]of dirs){
  const len=dx?r.d:r.w,x=dx?(dx>0?r.x+r.w-1:r.x):r.x,y=dy?(dy>0?r.y+r.d-1:r.y):r.y;
  let start=0,previous=null,previousCover='',i=0;
  const flush=end=>{if(previous===null||previous<=r.height||end<=start)return;const mid=(start+end)/2;walls.push({x:dx?x+.5+dx*.5:x+mid,y:dy?y+.5+dy*.5:y+mid,z:(r.height+previous)/2,h:previous-r.height,w:end-start,dx,dy,cover:previousCover});};
  while(i<len){
   const n=neighbor(x+dx+(dy?i:0),y+dy+(dx?i:0),dx?'y':'x'),high=n?.height??null;
   const cover=wallCoverForSurface(n,map.environment?.season);if(high!==previous||cover!==previousCover){flush(i);start=i;previous=high;previousCover=cover;}
   i=Math.min(len,Math.max(i+1,n?n.end-(dx?y:x):i+1));
  }
  flush(len);
 }
 return {rects,tiles,walls,chunks,generationVersion:map.terrainGenerator.version};
}
