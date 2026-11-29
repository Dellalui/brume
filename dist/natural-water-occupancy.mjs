import {hasGeneratedTerrain,generatedGroundValue} from './terrain-generator.mjs';
import {BLOCKS,blockSize} from './blocks.mjs';
import {structuralBuildRevision} from './stream-revisions.mjs';
import {hasBlockForm} from './block-forms.mjs';
import * as W from './world.mjs';

// A cut can lower the implicit ground while reconstructing solid voxels
// above it. Water at head+.002 must not cover solid tops at the head.
const EPS=1e-6,cache=new WeakMap(),EMPTY={key:'',rows:new Map()};
export function naturalWaterOccupancy(map,edit=null){
 if(!hasGeneratedTerrain(map))return EMPTY;
 const stamp=JSON.stringify([map.blockRevision||0,structuralBuildRevision(map),map.width,map.height,map.groups?.map(g=>[g.id,g.visible])]);
 const old=cache.get(map);
 if(old?.stamp===stamp&&old.blocks===map.blocks&&old.ground===map.ground&&old.objects===map.objects&&old.generator===map.terrainGenerator&&old.chunks===map.chunks)return old.mask;
 const context=JSON.stringify([map.width,map.height,map.groups?.map(g=>[g.id,g.visible]),map.terrainGenerator]);
 const appendOnly=old&&edit?.map===map&&edit.placementOnly&&edit.previousBlockRevision===old.blockRevision&&edit.previousBuildRevision===old.buildRevision&&edit.blockRevision===(map.blockRevision||0)&&edit.buildRevision===(map.buildRevision||0)&&old.context===context&&old.blocks===map.blocks&&old.ground===map.ground&&old.objects===map.objects&&old.generator===map.terrainGenerator&&old.chunks===map.chunks&&old.fixed&&map.objects.length===old.objectCount+edit.addedObjects.length&&edit.addedObjects.every(o=>o.type==='block'&&Number.isFinite(o.baseZ));
 const holes=new Map(),samples=new Map(),visible=new Map((map.groups||[]).map(g=>[g.id,g.visible!==false]));
 if(appendOnly)for(const row of old.mask.rows.values())for(const v of row)holes.set(v.x+','+v.y,v);
 const check=(x,y,lo,hi)=>{
  if(!W.activeCell(map,x,y))return;
  const key=x+','+y;let g=samples.get(key);
  if(!g){g=generatedGroundValue(map,x,y);samples.set(key,g);}
  if(Number.isFinite(g.water)&&g.height<g.water-EPS&&lo<=g.water+EPS&&hi>=g.water-EPS)holes.set(key,{x,y,level:g.water});
 };
 if(!appendOnly)for(const [key,column]of Object.entries(map.blocks||{})){
  const [x,y]=key.split(',').map(Number);
  for(const [base,kind]of Object.entries(column))if(BLOCKS[kind]?.solid&&visible.get(map.blockGroups?.[key+','+base])!==false){
   const z=+base;check(x,y,z,z+blockSize(map,x,y,z));
  }
 }
 // Only grid-aligned rectangular placed solids cover complete cells.
 const aligned=v=>Math.abs(v-Math.round(v))<EPS;
 for(const o of appendOnly?edit.addedObjects:(map.objects||[])){
  if(o.type!=='block'||!BLOCKS[o.material]?.solid||o.visible===false||o.secret||visible.get(o.group)===false||hasBlockForm(o)||!aligned((o.facing||0)/(Math.PI/2)))continue;
  const b=W.bounds(o),z=W.elevation(o,map),h=o.height||1;
  if(![b.x,b.y,b.w,b.h].every(aligned)||!Number.isFinite(z)||!Number.isFinite(h))continue;
  for(let y=Math.max(0,Math.round(b.y));y<Math.min(map.height,Math.round(b.y+b.h));y++)for(let x=Math.max(0,Math.round(b.x));x<Math.min(map.width,Math.round(b.x+b.w));x++)check(x,y,z,z+h);
 }
 const sorted=[...holes.values()].sort((a,b)=>a.y-b.y||a.x-b.x),rows=new Map();
 for(const p of sorted){if(!rows.has(p.y))rows.set(p.y,[]);rows.get(p.y).push(p);}
 const mask=sorted.length?{key:JSON.stringify(sorted.map(p=>[p.x,p.y,p.level])),rows}:EMPTY;
 const result=old?.mask.key===mask.key?old.mask:mask;
 cache.set(map,{stamp,context,blockRevision:map.blockRevision||0,buildRevision:map.buildRevision||0,objectCount:map.objects.length,fixed:appendOnly||map.objects.every(o=>o.type!=='block'||Number.isFinite(o.baseZ)),blocks:map.blocks,ground:map.ground,objects:map.objects,generator:map.terrainGenerator,chunks:map.chunks,mask:result});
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
   for(const p of holes){band(x,y,p.x-x,1);x=p.x+1;}
   band(x,y,endX-x,1);start=y+1;
  }
  if(hit)band(r.x,start,r.w,endY-start);else out.push(r);
 }
 return changed?out:rects;
}
