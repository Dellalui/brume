import {hasGeneratedTerrain,generatedGroundValue} from './terrain-generator.mjs';
import {BLOCKS,blockSize} from './blocks.mjs';
import {structuralBuildRevision} from './stream-revisions.mjs';
import {hasBlockForm} from './block-forms.mjs';
import * as W from './world.mjs';

// A cut can lower the implicit ground while reconstructing solid voxels
// above it. Water at head+.002 must not cover solid tops at the head.
const EPS=1e-6,cache=new WeakMap(),EMPTY={key:'',rows:new Map()};
let localPatches=0,localColumns=0,fullBuilds=0;
export const waterOccupancyStats=()=>({waterOccupancyLocalPatches:localPatches,waterOccupancyLocalColumns:localColumns,waterOccupancyFullBuilds:fullBuilds});
const square=(x,y)=>[[x,y],[x+1,y],[x+1,y+1],[x,y+1]];
function area(p){if(p.length<3)return 0;const [x,y]=p[0];return p.reduce((n,a,i)=>{const b=p[(i+1)%p.length];return n+(a[0]-x)*(b[1]-y)-(a[1]-y)*(b[0]-x)},0)/2;}
const valid=p=>p.length>=3&&Math.abs(area(p))>EPS;
// Convex half-plane clipping retains fractional and rotated footprints.
function clip(p,a,b,inside=true){
 const sign=inside?1:-1,side=q=>sign*((b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0])),out=[];
 for(let i=0;i<p.length;i++){
  const u=p[i],v=p[(i+1)%p.length],du=side(u),dv=side(v);
  if(du>=0)out.push(u);
  if((du>=0)!==(dv>=0)){const t=du/(du-dv);out.push([u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t]);}
 }
 return out;
}
function intersect(p,q){for(let i=0;i<q.length&&p.length;i++)p=clip(p,q[i],q[(i+1)%q.length]);return p;}
function subtract(p,q){
 const outside=[];
 for(let i=0;i<q.length&&valid(p);i++){
  const a=q[i],b=q[(i+1)%q.length];
  if(Math.hypot(a[0]-b[0],a[1]-b[1])<EPS)continue;
  const part=clip(p,a,b,false);
  if(valid(part))outside.push(part);p=clip(p,a,b);
 }
 return outside;
}
export function naturalWaterOccupancy(map,edit=null){
 if(!hasGeneratedTerrain(map))return EMPTY;
 const stamp=JSON.stringify([map.blockRevision||0,structuralBuildRevision(map),map.width,map.height,map.groups?.map(g=>[g.id,g.visible])]);
 const old=cache.get(map);
 if(old?.stamp===stamp&&old.blocks===map.blocks&&old.ground===map.ground&&old.objects===map.objects&&old.generator===map.terrainGenerator&&old.chunks===map.chunks)return old.mask;
 const context=JSON.stringify([map.width,map.height,map.groups?.map(g=>[g.id,g.visible]),map.terrainGenerator]);
 const appendOnly=old&&edit?.map===map&&edit.placementOnly&&edit.previousBlockRevision===old.blockRevision&&edit.previousBuildRevision===old.buildRevision&&edit.blockRevision===(map.blockRevision||0)&&edit.buildRevision===(map.buildRevision||0)&&old.context===context&&old.blocks===map.blocks&&old.ground===map.ground&&old.objects===map.objects&&old.generator===map.terrainGenerator&&old.chunks===map.chunks&&old.fixed&&map.objects.length===old.objectCount+edit.addedObjects.length&&edit.addedObjects.every(o=>o.type==='block'&&Number.isFinite(o.baseZ));
 // An impact can change voxel occupancy only in the journal's columns.
 // Re-evaluate every solid in those columns, including placed footprints.
 // Unknown edits and dynamic-elevation objects keep the full path.
 const local=old&&edit?.impactOnly&&edit.map===map&&edit.previousBlockRevision===old.blockRevision&&edit.previousStructuralBuildRevision===old.structural&&edit.blockRevision===(map.blockRevision||0)&&edit.buildRevision===(map.buildRevision||0)&&edit.previousObjects===old.objects&&old.context===context&&old.blocks===map.blocks&&old.ground===map.ground&&old.generator===map.terrainGenerator&&old.chunks===map.chunks&&old.fixed&&edit.removedTreesOnly&&Array.isArray(edit.changes.groundColumns)&&edit.changes.groundColumns.length===edit.changes.ground;
 const voxelPlacement=old&&edit?.manualRemoval&&edit.changes?.voxelPlacement===true&&edit.map===map&&edit.previousBlockRevision===old.blockRevision&&edit.previousBuildRevision===old.buildRevision&&edit.blockRevision===(map.blockRevision||0)&&edit.buildRevision===(map.buildRevision||0)&&old.context===context&&old.blocks===map.blocks&&old.ground===map.ground&&old.objects===map.objects&&old.generator===map.terrainGenerator&&old.chunks===map.chunks&&old.fixed&&old.objectCount===map.objects.length;
 const dirty=(local||voxelPlacement)?new Set([...edit.changes.groundColumns,...[...edit.changes.voxels,...(edit.changes.addedVoxels||[])].map(k=>k.split(',').slice(0,2).join(','))]):null;
 const dirtyCells=dirty?[...dirty].map(k=>k.split(',').map(Number)):null;
 const holes=new Map(),samples=new Map(),visible=new Map((map.groups||[]).map(g=>[g.id,g.visible!==false]));
 if(local||voxelPlacement||appendOnly)for(const row of old.mask.rows.values())for(const v of row){const k=v.x+','+v.y;if(!dirty?.has(k))holes.set(k,v);}
 if(local||voxelPlacement){localPatches++;localColumns+=dirty.size;}else if(!appendOnly)fullBuilds++;
 const check=(x,y,lo,hi,polygon=null)=>{
  if(!W.activeCell(map,x,y))return;
  const key=x+','+y;let g=samples.get(key);
  if(!g){g=generatedGroundValue(map,x,y);samples.set(key,g);}
  if(!Number.isFinite(g.water)||g.height>=g.water-EPS||lo>g.water+EPS||hi<g.water-EPS)return;
  const previous=holes.get(key);
  if(previous&&!previous.polygons)return;
  if(!polygon||Math.abs(area(polygon))>=1-EPS){holes.set(key,{x,y,level:g.water});return;}
  if(!valid(polygon))return;
  holes.set(key,{x,y,level:g.water,polygons:[...(previous?.polygons||[]),polygon]});
 };
 if(!appendOnly)for(const [key,column]of dirty?[...dirty].map(k=>[k,map.blocks?.[k]||{}]):Object.entries(map.blocks||{})){
  const [x,y]=key.split(',').map(Number);
  for(const [base,kind]of Object.entries(column))if(BLOCKS[kind]?.solid&&visible.get(map.blockGroups?.[key+','+base])!==false){
   const z=+base;check(x,y,z,z+blockSize(map,x,y,z));
  }
 }
 // Rectangular placed solids may use fractional snaps and arbitrary yaw.
 for(const o of appendOnly?edit.addedObjects:(map.objects||[])){
  if(o.type!=='block'||!BLOCKS[o.material]?.solid||o.visible===false||o.secret||visible.get(o.group)===false||hasBlockForm(o))continue;
  const b=W.bounds(o),z=W.elevation(o,map),h=o.height||1;
  if(![b.x,b.y,b.w,b.h,z,h].every(Number.isFinite))continue;
  const x0=Math.max(0,Math.floor(b.x+EPS)),x1=Math.min(map.width,Math.ceil(b.x+b.w-EPS)),y0=Math.max(0,Math.floor(b.y+EPS)),y1=Math.min(map.height,Math.ceil(b.y+b.h-EPS));
  const targets=dirtyCells?.filter(([x,y])=>x>=x0&&x<x1&&y>=y0&&y<y1);if(targets&&!targets.length)continue;
  let polygon=W.footprint(o).map(p=>[p.x,p.y]);if(area(polygon)<0)polygon=polygon.reverse();
  const aligned=[b.x,b.y,b.w,b.h,(o.facing||0)/(Math.PI/2)].every(v=>Math.abs(v-Math.round(v))<EPS);
  const cell=(x,y)=>{if(aligned){check(x,y,z,z+h);return;}const part=intersect(polygon,square(x,y));if(valid(part))check(x,y,z,z+h,part);};
  if(targets){for(const [x,y]of targets)cell(x,y);}else for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)cell(x,y);
 }
 const sorted=[...holes.values()].sort((a,b)=>a.y-b.y||a.x-b.x),rows=new Map();
 for(const p of sorted){if(!rows.has(p.y))rows.set(p.y,[]);rows.get(p.y).push(p);}
 const mask=sorted.length?{key:JSON.stringify(sorted.map(p=>[p.x,p.y,p.level,p.polygons||null])),rows}:EMPTY;
 const result=old?.mask.key===mask.key?old.mask:mask;
 cache.set(map,{stamp,context,structural:structuralBuildRevision(map),blockRevision:map.blockRevision||0,buildRevision:map.buildRevision||0,objectCount:map.objects.length,fixed:appendOnly||map.objects.every(o=>o.type!=='block'||Number.isFinite(o.baseZ)),blocks:map.blocks,ground:map.ground,objects:map.objects,generator:map.terrainGenerator,chunks:map.chunks,mask:result});
 return result;
}
// Subtract only covered cells, preserving merged rectangles elsewhere.
export function clipNaturalWaterRects(rects,mask){
 if(!mask?.rows.size)return rects;
 const out=[];let changed=false;
 for(const r of rects){
  if(!Number.isFinite(r.water)||r.water<=r.height){out.push(r);continue;}
  let start=r.y,hit=false;const endX=r.x+r.w,endY=r.y+r.d;
  const band=(x,y,w,d)=>{if(w>EPS&&d>EPS)out.push({...r,x,y,w,d});};
  for(let y=r.y;y<endY;y++){
   const row=mask.rows.get(y);if(!row)continue;
   const holes=row.filter(p=>p.level===r.water&&p.x>=r.x&&p.x<endX);
   if(!holes.length)continue;
   hit=changed=true;band(r.x,start,r.w,y-start);
   let x=r.x;
   for(const p of holes){band(x,y,p.x-x,1);if(p.polygons){let pieces=[square(p.x,y)];for(const q of p.polygons)pieces=pieces.flatMap(part=>subtract(part,q));for(const polygon of pieces)out.push({...r,x:p.x,y,w:1,d:1,waterPolygon:polygon});}x=p.x+1;}
   band(x,y,endX-x,1);start=y+1;
  }
  if(hit)band(r.x,start,r.w,endY-start);else out.push(r);
 }
 return changed?out:rects;
}
