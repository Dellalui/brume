import {updateReservoirFrontier,reservoirGeometryKey} from './reservoir-frontier.mjs';
import {deriveReservoirFlood} from './reservoir-flood.mjs';
import {hasGeneratedTerrain,generatedGroundValue,naturalTerrainAt} from './terrain-generator.mjs';
import {NATURAL_WATER_LEVEL} from './water-reflection.mjs';
import {createLiquidRuns,liquidBoundary,settleLiquidVolumes,liquidTriangleHeight} from './liquid-volume.mjs';
import {structuralBuildRevision} from './stream-revisions.mjs';
import {minBlockHeight,maxBlockHeight} from './vertical-limits.mjs';
import * as W from './world.mjs';
import {normalizeLiquidStyle,liquidVertexStyle} from './liquid-style.mjs';
export const LIQUID_RANGE=Object.freeze({"water":7,"lava":3});
export const MAX_FLOW_CELLS=12000;
const EPS=0.000001,SIDES=[[1,0],[-1,0],[0,1],[0,-1]],OUTLET_SEARCH=3;
export const isLiquid=k=>k==='water'||k==='lava';
const col=(x,y)=>x+','+y,slot=(x,y,z)=>x+','+y+','+Math.round(z*2),aligned=n=>Math.abs(n-Math.round(n))<EPS;
export function deriveLiquids(map,W,mode='mj',limit=MAX_FLOW_CELLS,dependencies=null,frontier=null){
 const sources=[],finiteSources=[],irregular=[],flows=new Map(),slots=new Map(),columns=new Map(),bins=new Map(),groups=new Map((map.groups||[]).map(g=>[g.id,g.visible!==false]));
 const active=(x,y)=>W.activeCell(map,x,y);
 const visible=(id,secret=false)=>groups.get(id)!==false&&(!secret||mode==='mj');
 const touch=(x,y)=>dependencies?.add(col(x,y));
 const record=(x,y,z,h,kind,object=null,finite=false)=>{touch(x,y);if(!active(x,y))return;const s={x,y,z,h,kind,source:true,remaining:LIQUID_RANGE[kind]+1,object,style:normalizeLiquidStyle(kind,object?.liquidStyle)};(finite?finiteSources:sources).push(s);};
 for(const [k,column] of Object.entries(map.blocks||{})){
  let xy=null;
  for(const [base,kind] of Object.entries(column)){
   if(!isLiquid(kind)||!visible(map.blockGroups?.[k+','+base]))continue;
   const [x,y]=xy??=(k.split(',').map(Number)),z=Number(base);
   record(x,y,z,W.blockSize(map,x,y,z),kind);
  }
 }
 // Exact grid-aligned creative blocks participate in the same flow model.
 // Off-grid or rotated sources keep their editable shape instead of being
 // silently snapped or replacing solid geometry.
 const objectVisible=o=>o.visible!==false&&visible(o.group,o.secret)&&!(o.open&&W.isDoor?.(o));
 function shape(o){
  const b=W.bounds(o),z=W.elevation(o,map),h=o.height||1;
  return [b.x,b.y,b.w,b.h,z,h].every(Number.isFinite)&&h>0?{b,z,h}:null;
 }
 const onGrid=(o,b,z,h)=>aligned(b.x)&&aligned(b.y)&&aligned(b.w)&&aligned(b.h)&&aligned(z*2)&&aligned(h*2)&&aligned((o.facing||0)/(Math.PI/2));
 // Discover sources before doing any structural geometry work. A dry map
 // with thousands of placed blocks must not build a throwaway obstacle grid.
 for(const o of map.objects||[]){
  if(o.type!=='block'||!isLiquid(o.material)||!objectVisible(o))continue;
  const s=shape(o);if(!s)continue;
  const {b,z,h}=s,grid=onGrid(o,b,z,h),finite=grid&&o.liquidMode==='volume';
  if(grid){
   for(let y=Math.round(b.y);y<Math.round(b.y+b.h);y++)for(let x=Math.round(b.x);x<Math.round(b.x+b.w);x++)
    for(let base=z;base<z+h-EPS;base+=1)record(x,y,base,Math.min(1,z+h-base),o.material,o,finite);
  }else irregular.push({x:o.x,y:o.y,z,h,kind:o.material,w:o.w,d:o.d,angle:o.facing||0,source:true,object:o,style:normalizeLiquidStyle(o.material,o.liquidStyle)});
 }
 let binsReady=false;
 function ensureBins(){
  if(binsReady)return;binsReady=true;
  // Preserve the original object order, conservative rotated bounds and
  // finite-volume exclusion. Build the bins only if occupancy is queried.
  for(const o of map.objects||[]){
   if(!objectVisible(o))continue;
   const liquid=o.type==='block'&&isLiquid(o.material),structural=o.type==='block'||o.type==='build_door'||W.isSegment(o);
   if(!structural)continue;
   const s=shape(o);if(!s)continue;
   const {b,z,h}=s;
   if(liquid&&o.liquidMode==='volume'&&onGrid(o,b,z,h))continue;
   const bounds={x0:b.x,y0:b.y,x1:b.x+b.w,y1:b.y+b.h,z,h,solid:!liquid};
   for(let by=Math.max(0,Math.floor(b.y/4));by<=Math.min(Math.ceil(map.height/4)-1,Math.floor((b.y+b.h-EPS)/4));by++)
    for(let bx=Math.max(0,Math.floor(b.x/4));bx<=Math.min(Math.ceil(map.width/4)-1,Math.floor((b.x+b.w-EPS)/4));bx++){
     const k=col(bx,by);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(bounds);
    }
  }
 }
 const generated=hasGeneratedTerrain(map),groundEdits=map.ground||{};
 // A supplied exact frontier already replaces the global seed scan. Do
 // not allocate a second set of every excavation just to test membership.
 const spillEdits=generated?(frontier??Object.keys(groundEdits)):null;
 let hasSpillEdits=false;if(generated)for(const k in groundEdits)if(Object.hasOwn(groundEdits,k)){hasSpillEdits=true;break;}
 if(!sources.length&&!irregular.length&&!finiteSources.length&&!hasSpillEdits)return {cells:[],irregular:[],generated:0,limited:false,sourceCount:0,activeSources:0,passiveSources:0,queueVisits:0};
 const solidColumns=new Map(),groundCache=new Map();
 const ground=(x,y)=>{const k=col(x,y);if(!groundCache.has(k))groundCache.set(k,W.groundAt(map,x,y));return groundCache.get(k);};
 const blockedSpans=(x,y)=>{
  const k=col(x,y);
  if(!columns.has(k)){
   ensureBins();
   const spans=[],solids=[];
   for(const [base,kind]of Object.entries(map.blocks?.[k]||{}))if(W.BLOCKS[kind]&&visible(map.blockGroups?.[k+','+base])){const s=[+base,+base+W.blockSize(map,x,y,+base)];spans.push(s);if(W.BLOCKS[kind].solid)solids.push(s);}
   for(const b of bins.get(col(Math.floor(x/4),Math.floor(y/4)))||[])if(x+1>b.x0+EPS&&x<b.x1-EPS&&y+1>b.y0+EPS&&y<b.y1-EPS){const s=[b.z,b.z+b.h];spans.push(s);if(b.solid)solids.push(s);}
   columns.set(k,spans);solidColumns.set(k,solids);
  }
  return columns.get(k);
 };
 // Do not emit from half-cells occupied by solid material. Keep the
 // source record itself in the save so undo and partial cuts remain exact.
 function displace(list){
  const free=[];
  for(const b of list){
   blockedSpans(b.x,b.y);const solid=solidColumns.get(col(b.x,b.y));
   let start=null;
   for(let z=b.z;z<=b.z+b.h+EPS;z+=.5){
    const open=z<b.z+b.h-EPS&&z>=ground(b.x,b.y)-EPS&&!solid.some(([lo,hi])=>z<hi-EPS&&Math.min(z+.5,b.z+b.h)>lo+EPS);
    if(open&&start===null)start=z;
    if(!open&&start!==null){free.push({...b,z:start,h:Math.min(z,b.z+b.h)-start});start=null;}
   }
  }
  list.length=0;list.push(...free);
 }
 displace(sources);displace(finiteSources);
 const sourceSlots=createLiquidRuns(sources),finiteSlots=createLiquidRuns(finiteSources);
 sources.sort((a,b)=>a.z-b.z||a.y-b.y||a.x-b.x||a.kind.localeCompare(b.kind));const queue=[];
 const terrainEmpty=(x,y,z)=>{touch(x,y);return active(x,y)&&z>=minBlockHeight(map)-EPS&&z+.5<=maxBlockHeight(map)+EPS&&z>=ground(x,y)-EPS&&!blockedSpans(x,y).some(([lo,hi])=>z<hi-EPS&&z+.5>lo+EPS)&&!sourceSlots.at(x,y,z)};
 const naturalColumns=new Map(),naturalAt=(x,y)=>{
  const k=col(x,y);if(!naturalColumns.has(k))naturalColumns.set(k,generatedGroundValue(map,x,y));return naturalColumns.get(k);
 };
 const spill=hasSpillEdits?deriveReservoirFlood({edits:spillEdits,active,naturalAt,canSeed:(wx,wy,dx,dy)=>Object.prototype.propertyIsEnumerable.call(groundEdits,col(dx,dy))&&naturalAt(dx,dy).height<naturalTerrainAt(map,dx,dy).height-EPS,blockedAt:(x,y)=>[...blockedSpans(x,y),...finiteSlots.column(x,y).map(r=>[r.lo,r.hi]),...sourceSlots.column(x,y).map(r=>[r.lo,r.hi])],limit,touch}):null;
 const spillSlots=spill?createLiquidRuns(spill.cells):null;
 const naturalOccupied=(x,y,z)=>{if(!generated)return false;const g=naturalAt(x,y);return g.water!==null&&z<g.water-EPS&&z+.5>g.height+EPS;};
 const fluidEmpty=(x,y,z)=>terrainEmpty(x,y,z)&&!spillSlots?.at(x,y,z)&&!naturalOccupied(x,y,z);
 // A source only enters the propagation queue if it can actually emit
 // into an adjacent half-cell. Keep every occupied source in the index
 // for collision, picking, editing and future recomputation after cuts.
 // Static outlet probes are repeated for most neighbouring flow cells.
 const openCache=new Map();
 const legacyEmpty=(x,y,z)=>{const k=slot(x,y,z);if(openCache.has(k))return openCache.get(k);const open=fluidEmpty(x,y,z)&&!finiteSlots.at(x,y,z);openCache.set(k,open);return open;};
 const empty=(x,y,z)=>legacyEmpty(x,y,z)&&!slots.has(slot(x,y,z));
 const open=legacyEmpty;
 for(const b of sources){
  const {x,y,z,kind}=b;
  // Stacked sources can overflow from an exposed upper rim. Enclosed
  // source cells still never enter the propagation queue.
  if(open(x,y,z-.5)||SIDES.some(([dx,dy])=>open(x+dx,y+dy,z)))queue.push(b);
 }
 const activeSources=queue.length;
 let queueVisits=0;
 // Look for the nearest reachable drop BEFORE spreading sideways. This
 // uses only static occupancy, so route decisions do not depend on queue
 // order, camera position, or which derived flow was processed first.
 const outletCache=new Map();
 function lateralDirections(b){
  const reach=Math.min(OUTLET_SEARCH,b.remaining-1);
  const key=slot(b.x,b.y,b.z)+'|'+reach;
  if(outletCache.has(key))return outletCache.get(key);
  const options=SIDES.filter(([dx,dy])=>legacyEmpty(b.x+dx,b.y+dy,b.z));
  let best=Infinity,chosen=[];
  for(const dir of options){
   const [dx,dy]=dir,visited=new Set([col(b.x,b.y)]),search=[[b.x+dx,b.y+dy,1]];let distance=Infinity;
   for(let i=0;i<search.length;i++){
    const [x,y,d]=search[i],id=col(x,y);
    if(visited.has(id)||d>reach||d>best)continue;
    visited.add(id);
    if(legacyEmpty(x,y,b.z-.5)){distance=d;break;}
    if(d<reach)for(const [a,c]of SIDES)if(!visited.has(col(x+a,y+c))&&legacyEmpty(x+a,y+c,b.z))search.push([x+a,y+c,d+1]);
   }
   if(distance<best){best=distance;chosen=[dir];}
   else if(distance===best)chosen.push(dir);
  }
  const result=Number.isFinite(best)?chosen:options;outletCache.set(key,result);return result;
 }
 function strengthen(b,remaining,falling,style){
  const changed=remaining>b.remaining||falling&&!b.falling;
  if(changed){if(remaining>b.remaining)b.style=style;b.remaining=Math.max(b.remaining,remaining);b.falling||=falling;queue.push(b)}
 }
 function add(x,y,z,kind,remaining,falling,h=1,style){
  const k=slot(x,y,z),old=slots.get(k);
  if(old){if(old.kind!==kind||Math.abs(old.z-z)>EPS)return false;strengthen(old,remaining,falling,style);return true}
  if(flows.size+(spill?.runs||0)>=limit||!empty(x,y,z))return false;
  h=h===1&&empty(x,y,z+.5)?1:.5;
  const b={x,y,z,h,kind,remaining,falling,source:false,style};
  flows.set(k,b);for(let t=z;t<z+h-EPS;t+=.5)slots.set(slot(x,y,t),b);queue.push(b);return true;
 }
 for(let i=0;i<queue.length&&i<sources.length+limit*8;i++){
  queueVisits++;const b=queue[i],{x,y,z,kind,remaining}=b,below=slot(x,y,z-.5),existing=slots.get(below);
  if(sourceSlots.at(x,y,z-.5)?.kind===kind&&!b.source)continue;
  if(existing?.kind===kind){strengthen(existing,remaining,true,b.style);continue}
  if(empty(x,y,z-.5)){
   const full=empty(x,y,z-1);
   if(add(x,y,z-(full?1:.5),kind,remaining,true,full?1:.5,b.style))continue;
  }
  if(remaining<=1)continue;
  for(const [dx,dy] of lateralDirections(b))add(x+dx,y+dy,z,kind,remaining-1,false,1,b.style);
 }
 const cells=[...sources,...flows.values()];
 for(const b of cells){
  const above=slot(b.x,b.y,b.z+b.h);
  b.renderH=sourceSlots.at(b.x,b.y,b.z+b.h)?.kind===b.kind||slots.get(above)?.kind===b.kind||b.falling?b.h:Math.min(b.h,b.source?b.h*.88:Math.max(.10,.88*b.remaining/(LIQUID_RANGE[b.kind]+1)));
 }
 const finite=finiteSources.length?settleLiquidVolumes(finiteSources,{isOpen:(x,y,z)=>fluidEmpty(x,y,z)&&!slots.has(slot(x,y,z)),maxCells:Math.max(0,limit-flows.size-(spill?.runs||0)),maxVisits:Math.max(2048,Math.min(96000,limit*8))}):null;
 if(finite)for(const b of finite.cells)cells.push(b);
 if(spill)for(const b of spill.cells)cells.push(b);
 return {cells,irregular,generated:flows.size+(finite?.cells.length||0)+(spill?.runs||0),limited:flows.size+(spill?.runs||0)>=limit||!!finite?.limited||!!spill?.limited,sourceCount:sources.length+finiteSources.length,activeSources:activeSources+Math.min(finiteSources.length,finite?.activeSeeds||0),passiveSources:sources.length-activeSources+Math.max(0,finiteSources.length-(finite?.activeSeeds||0)),queueVisits:queueVisits+(finite?.visits||0),finite:finite?{...finite,cells:undefined}:null,sourceRuns:sourceSlots.stats.runs+finiteSlots.stats.runs,reservoir:spill?{...spill,cells:undefined}:null};
}
// Smooth only the render mesh; the source/flow simulation remains grid-based.
const CORNERS=[[0,0],[0,1],[1,1],[1,0]];
export function liquidSurfaceProfiles(cells,buried=new Set()){
 const columns=new Map(),lookup=new Map(),profiles=new Map(),normalSums=new Map();
 const cellKey=(b,x=b.x,y=b.y)=>`${b.kind}|${x},${y},${b.z},${b.h}`;
 for(const b of cells){
  const k=b.kind+'|'+col(b.x,b.y);if(!columns.has(k))columns.set(k,[]);
  columns.get(k).push(b);lookup.set(cellKey(b),b);
 }
 const at=(b,x=b.x,y=b.y)=>columns.get(b.kind+'|'+col(x,y))||[];
 const covered=b=>at(b).some(n=>n!==b&&Math.abs(n.z-(b.z+b.h))<EPS);
 const locked=new Set(cells.filter(b=>b.falling||covered(b)||b.renderH>=b.h-EPS));
 const cornerCache=new Map();
 function corner(b,vx,vy){
  const cacheKey=`${b.kind}|${vx},${vy},${b.z},${b.h}`;
  if(!cornerCache.has(cacheKey)){
   const candidates=[];
   for(const x of [vx-1,vx])for(const y of [vy-1,vy]){
    const c=lookup.get(cellKey(b,x,y));if(c)candidates.push(c);
   }
   // At a diagonal contact only, the two isolated pools must not blend.
   const unseen=new Set(candidates),values=new Map();
   while(unseen.size){
    const first=unseen.values().next().value,component=[first];unseen.delete(first);
    for(let i=0;i<component.length;i++)for(const c of [...unseen]){
     if(Math.abs(c.x-component[i].x)+Math.abs(c.y-component[i].y)===1){component.push(c);unseen.delete(c)}
    }
    const fixed=component.some(c=>locked.has(c));
    let height=component.reduce((s,c)=>s+c.renderH,0)/component.length;
    if(fixed)height=b.h;
    else if(component.every(c=>!c.source)&&height<.32&&component.length<4)height*=.60+.10*component.length;
    height=Math.min(b.h,Math.max(.035,height));
    const id=cacheKey+'|'+first.x+','+first.y;
    for(const c of component)values.set(c,{height:b.z+height,id});
   }
   cornerCache.set(cacheKey,values);
  }
  return cornerCache.get(cacheKey).get(b)||{height:b.z+b.renderH,id:cacheKey};
 }
 function cross(a,b,c){
  const u=b.map((n,i)=>n-a[i]),v=c.map((n,i)=>n-a[i]);
  return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
 }
 for(const b of cells){
  if(b.naturalSpill){const p=CORNERS.map(([dx,dy])=>[b.x+dx,b.z+b.h+(b.spillTop?NATURAL_WATER_LEVEL:0),b.y+dy]);profiles.set(b,{b,p,corners:[],top:b.spillTop&&!covered(b)});continue;}
  if(buried.has(b)){const p=CORNERS.map(([dx,dy])=>[b.x+dx,b.z+b.h,b.y+dy]);profiles.set(b,{b,p,corners:[],top:false});continue;}
  const corners=CORNERS.map(([dx,dy])=>corner(b,b.x+dx,b.y+dy));
  const p=corners.map((c,i)=>[b.x+CORNERS[i][0],c.height,b.y+CORNERS[i][1]]);
  const top=!covered(b);
  profiles.set(b,{b,p,corners,top});
  if(top)for(const indices of [[0,1,2],[0,2,3]]){
   const n=cross(...indices.map(i=>p[i]));
   for(const i of indices){const id=corners[i].id,v=normalSums.get(id)||[0,0,0];normalSums.set(id,v.map((x,j)=>x+n[j]));}
  }
 }
 function normal(id){const n=normalSums.get(id)||[0,1,0],length=Math.hypot(...n)||1;return n.map(x=>x/length)}
 return {profiles,at,normal};
}
const surfaceProfileCache=new WeakMap(),volumeCache=new WeakMap();
function cachedSurfaceProfiles(result,slice){
 let cached=surfaceProfileCache.get(result);
 if(!cached||cached.slice!==slice){const cells=result.cells.filter(b=>b.z<slice),front=liquidBoundary(cells);cached={slice,cells,...front,...liquidSurfaceProfiles(cells,front.buried)};surfaceProfileCache.set(result,cached);}
 return cached;
}
export function liquidVolumeIndex(result){
 if(!result)return null;
 if(!volumeCache.has(result))volumeCache.set(result,createLiquidRuns(result.cells,{mergeStyles:true,join:a=>(a.renderH??a.h)>=a.h-EPS}));
 return volumeCache.get(result);
}
export function liquidVolumeAt(result,x,y,z,slice=Infinity){
 if(!result||z>=slice)return null;
 const run=liquidVolumeIndex(result).at(Math.floor(x),Math.floor(y),z);
 if(run){const b=run.topCell,profile=cachedSurfaceProfiles(result,slice).profiles.get(b);const top=Math.min(slice,profile?liquidTriangleHeight(profile.p,x-b.x,y-b.y):b.z+(b.renderH??b.h));if(z<top-EPS)return {kind:run.kind,style:run.style,bottom:run.lo,surface:top};}
 for(const b of result.irregular||[]){const w=b.w||1,d=b.d||1,cx=b.x+w/2,cy=b.y+d/2,c=Math.cos(b.angle||0),s=Math.sin(b.angle||0),dx=x-cx,dy=y-cy;const top=Math.min(slice,b.z+b.h*.88);if(z>=b.z&&z<top&&Math.abs(dx*c+dy*s)<w/2&&Math.abs(-dx*s+dy*c)<d/2)return {kind:b.kind,style:b.style,bottom:b.z,surface:top};}
 return null;
}
export function liquidVolumeStats(result){const index=liquidVolumeIndex(result);const front=surfaceProfileCache.get(result);return {liquidVolumeColumns:index?.stats.columns||0,liquidVolumeRuns:index?.stats.runs||0,liquidBuriedCells:front?.buried.size||0,liquidBoundaryCells:front?.boundary.length||0,liquidSourceRuns:result?.sourceRuns||0,liquidFiniteUnits:result?.finite?.units||0,liquidFiniteRejected:result?.finite?.rejectedUnits||0,liquidFinitePending:result?.finite?.pending||0,liquidFiniteLimited:Number(!!result?.finite?.limited),liquidReservoirRuns:result?.reservoir?.runs||0,liquidReservoirColumns:result?.reservoir?.columns||0,liquidReservoirLimited:Number(!!result?.reservoir?.limited)};}
const standardWaterStyle=JSON.stringify(normalizeLiquidStyle('water',null));
export function liquidMeshData(result,include=()=>true,slice=32,sectorSize=16,selection=null){
 const cached=cachedSurfaceProfiles(result,slice);
 const {profiles,at,normal}=cached,boundary=selection?.boundary??cached.boundary,batches=new Map(),styleCache=new Map(),naturalCache=new Map(),planes=new Map(),depthCache=new Map();
 const opticalDepth=b=>{
  if(depthCache.has(b))return depthCache.get(b);
  let floor=b.z;
  const stack=at(b).filter(c=>c!==b&&c.z<b.z).sort((a,c)=>c.z-a.z);
  for(const c of stack){if(Math.abs(c.z+c.h-floor)>EPS)break;floor=c.z;}
  const depth=Math.max(.025,Math.min(12,b.z-floor+(b.renderH??b.h??1)));depthCache.set(b,depth);return depth;
 };
 const natural=b=>{
  if(b.kind!=='water')return false;
  const key=b.style||'water';
  if(!naturalCache.has(key))naturalCache.set(key,JSON.stringify(normalizeLiquidStyle('water',b.style))===standardWaterStyle);
  return naturalCache.get(key);
 };
 const batchKey=b=>b.kind+'|'+Math.floor(b.x/sectorSize)+','+Math.floor(b.y/sectorSize)+(natural(b)?'|natural':'');
 const styleOf=b=>{const k=b.style||b.kind;if(!styleCache.has(k))styleCache.set(k,liquidVertexStyle(b.kind,b.style));return styleCache.get(k)};
 const length=v=>Math.hypot(...v),cross=(a,b,c)=>{const u=b.map((n,i)=>n-a[i]),v=c.map((n,i)=>n-a[i]);return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]};
 function triangle(b,p,ns){
  const n=cross(...p),l=length(n);if(l<EPS)return;
  const k=batchKey(b);
  if(!batches.has(k))batches.set(k,{kind:b.kind,natural:natural(b),positions:[],normals:[],colorA:[],colorB:[],styleParams:[],oceanDepth:[]});
  const batch=batches.get(k),flat=n.map(x=>x/l),style=styleOf(b);
  for(let i=0;i<3;i++){batch.positions.push(...p[i]);batch.normals.push(...(ns?.[i]||flat));batch.colorA.push(...style.a);batch.colorB.push(...style.b);batch.styleParams.push(...style.params);batch.oceanDepth.push(natural(b)?opticalDepth(b):Math.max(.1,b.h||1))}
 }
 function rawQuad(b,p,ns){for(const indices of [[0,1,2],[0,2,3]])triangle(b,indices.map(i=>p[i]),ns&&indices.map(i=>ns[i]))}
 // Greedy coplanar rectangles, scoped by sector, kind, visual style,
 // face direction and depth. Sloping faces and smooth corner normals
 // keep their original triangles. No merges across material boundaries.
 const q=n=>Math.round(n*1e6)/1e6;
 function quad(b,p,ns){
  if(b.w)return rawQuad(b,p,ns);
  const normal=cross(p[0],p[1],p[2]),len=length(normal);
  if(len<EPS)return;
  const axis=normal.findIndex(x=>Math.abs(x/len)>1-EPS);
  if(axis<0||p.some(v=>Math.abs(v[axis]-p[0][axis])>EPS)||ns?.some(n=>n.some((v,i)=>Math.abs(v-normal[i]/len)>EPS)))return rawQuad(b,p,ns);
  const [u,v]=axis===1?[0,2]:axis===0?[2,1]:[0,1],sign=Math.sign(normal[axis]);
  const u0=q(Math.min(...p.map(a=>a[u]))),u1=q(Math.max(...p.map(a=>a[u]))),v0=q(Math.min(...p.map(a=>a[v]))),v1=q(Math.max(...p.map(a=>a[v])));
  if(u1-u0<EPS||v1-v0<EPS||p.some(a=>Math.min(Math.abs(a[u]-u0),Math.abs(a[u]-u1))>EPS||Math.min(Math.abs(a[v]-v0),Math.abs(a[v]-v1))>EPS))return rawQuad(b,p,ns);
  const plane=q(p[0][axis]),key=JSON.stringify([batchKey(b),styleOf(b),natural(b)?opticalDepth(b):0,axis,sign,plane]);
  if(!planes.has(key))planes.set(key,{b,axis,u,v,sign,plane,rows:new Map()});
  const rows=planes.get(key).rows,rk=v0+','+v1;
  if(!rows.has(rk))rows.set(rk,{v0,v1,spans:[]});
  rows.get(rk).spans.push([u0,u1]);
 }
 function flushPlanes(){
  for(const {b,axis,u,v,sign,plane,rows}of planes.values()){
   const rectangles=[],last=new Map();
   for(const {v0,v1,spans}of [...rows.values()].sort((a,b)=>a.v0-b.v0||a.v1-b.v1)){
    spans.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let span=null;
    function emit(){
     if(!span)return;const key=span.join(','),prior=last.get(key);
     if(prior&&Math.abs(prior.v1-v0)<EPS)prior.v1=v1;
     else{const rect={u0:span[0],u1:span[1],v0,v1};last.set(key,rect);rectangles.push(rect);}
    }
    for(const pair of spans){if(span&&pair[0]<=span[1]+EPS)span[1]=Math.max(span[1],pair[1]);else{emit();span=pair.slice()}}
    emit();
   }
   const point=(a,c)=>{const p=[0,0,0];p[axis]=plane;p[u]=a;p[v]=c;return p};
   for(const r of rectangles){
    const p=[point(r.u0,r.v0),point(r.u1,r.v0),point(r.u1,r.v1),point(r.u0,r.v1)];
    if(Math.sign(cross(p[0],p[1],p[2])[axis])!==sign)p.reverse();
    rawQuad(b,p);
   }
  }
 }
 const flat=y=>[y,y],value=(l,t)=>l[0]+(l[1]-l[0])*t;
 // For side profiles, split only where two edge lines intersect. Emit the
 // vertical intervals not covered by the neighbouring liquid. This handles
 // waterfalls, half-height sources and unequal corner heights without cracks.
 function side(b,a,c,neighbours){
  const floor=flat(b.z),top=[a[1],c[1]],covers=[];
  const low=b.z,high=Math.max(...top);
  for(const {base,edge}of neighbours)if(base<high-EPS&&Math.max(...edge)>low+EPS)covers.push([flat(base),edge]);
  const lines=[floor,top,...covers.flat()],cuts=[0,1];
  for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++){
   const u=lines[i],v=lines[j],d=(u[1]-u[0])-(v[1]-v[0]);
   if(Math.abs(d)<EPS)continue;
   const t=(v[0]-u[0])/d;if(t>EPS&&t<1-EPS)cuts.push(t);
  }
  cuts.sort((u,v)=>u-v);
  const point=(t,y)=>[a[0]+(c[0]-a[0])*t,y,a[2]+(c[2]-a[2])*t];
  for(let i=1;i<cuts.length;i++){
   const u=cuts[i-1],v=cuts[i];if(v-u<EPS)continue;
   const mid=(u+v)/2,sorted=[...lines].sort((l,r)=>value(l,mid)-value(r,mid));
   for(let j=1;j<sorted.length;j++){
    const lo=sorted[j-1],hi=sorted[j],l=value(lo,mid),h=value(hi,mid);
    if(h-l<EPS)continue;const test=(l+h)/2;
    if(test<value(floor,mid)||test>value(top,mid)||covers.some(([a,c])=>test>value(a,mid)-EPS&&test<value(c,mid)+EPS))continue;
    quad(b,[point(u,value(lo,u)),point(u,value(hi,u)),point(v,value(hi,v)),point(v,value(lo,v))]);
   }
  }
 }
 // Each entry lists the current edge and the opposing neighbour edge in
 // the same horizontal direction, retaining outward winding.
 const edges=[
  {dx:1,dy:0,i:3,j:2,ni:0,nj:1},
  {dx:-1,dy:0,i:1,j:0,ni:2,nj:3},
  {dx:0,dy:1,i:2,j:1,ni:3,nj:0},
  {dx:0,dy:-1,i:0,j:3,ni:1,nj:2}
 ];
 for(const b of boundary){
  if(!include(b))continue;
  const {p,corners,top}=profiles.get(b);
  // Flooded cavities share the natural reservoir surface. Their sides
  // touch solid terrain, a neighbouring interval or the implicit water.
  if(b.naturalSpill){if(top)quad(b,p);continue;}
  if(top)quad(b,p,corners.map(c=>normal(c.id)));
  const under=at(b).some(n=>n!==b&&profiles.get(n).p.every(p=>Math.abs(p[1]-b.z)<EPS));
  if(!under)quad(b,[p[1],p[0],p[3],p[2]].map(q=>[q[0],b.z,q[2]]));
  for(const {dx,dy,i,j,ni,nj} of edges){
   const neighbours=at(b,b.x+dx,b.y+dy).map(n=>({base:n.z,edge:[profiles.get(n).p[ni][1],profiles.get(n).p[nj][1]]}));
   side(b,p[i],p[j],neighbours);
  }
 }
 flushPlanes();
 // Arbitrarily rotated or scaled sources keep their explicit footprint.
 for(const b of selection?.irregular??result.irregular??[])if(b.z<slice&&include(b)){
  const x=b.x,y=b.y,z=b.z,h=b.h*.88,x1=x+b.w,y1=y+b.d,cx=(x+x1)/2,cy=(y+y1)/2,c=Math.cos(b.angle||0),s=Math.sin(b.angle||0);
  const p=[[x,z+h,y],[x,z+h,y1],[x1,z+h,y1],[x1,z+h,y]],q=p.map(v=>[v[0],z,v[2]]);
  const rotate=([x,z,y])=>[cx+(x-cx)*c-(y-cy)*s,z,cy+(x-cx)*s+(y-cy)*c];
  quad(b,p.map(rotate));quad(b,[q[1],q[0],q[3],q[2]].map(rotate));
  for(const {i,j}of edges)quad(b,[q[i],p[i],p[j],q[j]].map(rotate));
 }
 return [...batches.values()];
}
// Sector work shares the full occupancy and normals to avoid seams.
export function* liquidMeshSectors(result,include=()=>true,slice=32,sectorSize=16,focus={x:0,y:0}){
 const sectors=new Map();
 function add(b,type){
  if(!include(b))return;
  const x=Math.floor(b.x/sectorSize),y=Math.floor(b.y/sectorSize),key=x+','+y;
  if(!sectors.has(key))sectors.set(key,{x,y,boundary:[],irregular:[]});
  sectors.get(key)[type].push(b);
 }
 for(const b of cachedSurfaceProfiles(result,slice).boundary)add(b,'boundary');
 for(const b of result.irregular||[])if(b.z<slice)add(b,'irregular');
 const distance=s=>((s.x+.5)*sectorSize-focus.x)**2+((s.y+.5)*sectorSize-focus.y)**2;
 for(const sector of [...sectors.values()].sort((a,b)=>distance(a)-distance(b)||a.y-b.y||a.x-b.x)){
  yield liquidMeshData(result,()=>true,slice,sectorSize,sector);
 }
}
// Preserve the near/far meshes when an exact solve returns identical water.
function sameLiquidResult(a,b){
 if(!a||!b||a.cells.length!==b.cells.length||a.irregular.length!==b.irregular.length)return false;
 const sameRecord=(x,y)=>{
  const keys=Object.keys(x);if(keys.length!==Object.keys(y).length)return false;
  return keys.every(k=>Object.hasOwn(y,k)&&(k==='style'?JSON.stringify(x[k])===JSON.stringify(y[k]):x[k]===y[k]));
 };
 const metadata=r=>Object.fromEntries(Object.entries(r).filter(([k])=>k!=='cells'&&k!=='irregular'));
 return JSON.stringify(metadata(a))===JSON.stringify(metadata(b))&&a.cells.every((v,i)=>sameRecord(v,b.cells[i]))&&a.irregular.every((v,i)=>sameRecord(v,b.irregular[i]));
}
// Exact dependencies include rejected probes, not merely wet cells. A
// fixed solid addition can obstruct the solution only where its footprint
// meets a previously queried column. New sources always run the solver.
function outsideSourceDependencies(c,added,W){
 if(!c.dependencies||!c.fixedStructures||!c.result.cells.length||c.result.limited||c.result.finite||c.result.irregular.length||c.result.queueVisits>=c.result.sourceCount+MAX_FLOW_CELLS*8)return false;
 return added.every(o=>{
  const b=W.bounds(o),x0=Math.floor(b.x-EPS),x1=Math.floor(b.x+b.w+EPS),y0=Math.floor(b.y-EPS),y1=Math.floor(b.y+b.h+EPS);
  if(![x0,x1,y0,y1].every(Number.isFinite)||(x1-x0+1)*(y1-y0+1)>4096)return false;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(c.dependencies.has(col(x,y)))return false;
  return true;
 });
}
// The solver records even rejected outlet/frontier probes. A verified
// terrain-only removal outside those dependencies cannot alter the old
// solution, unless it creates a NEW implicit-reservoir seed. Check the
// edited bank and all four neighbours against the current natural head.
export function outsideRemovalDependencies(c,map,W,edit){
 const changes=edit.changes;
 if(!c?.dependencies||!c.fixedStructures||!changes||(changes.objects?.length!==0&&!(edit.impactOnly&&edit.removedTreesOnly))||!Array.isArray(changes.voxels)||!Array.isArray(changes.groundColumns)||changes.groundColumns.length!==changes.ground||c.result.limited||c.result.finite||c.result.irregular.length||!c.result.cells.length||c.result.queueVisits>=c.result.sourceCount+MAX_FLOW_CELLS*8)return false;
 const keys=new Set(changes.groundColumns);
 for(const id of [...changes.voxels,...(changes.addedVoxels||[])])keys.add(id.split(',').slice(0,2).join(','));
 if(!keys.size||keys.size>512)return false;
 const generated=hasGeneratedTerrain(map),samples=new Map();
 const sample=(x,y)=>{const k=col(x,y);if(!samples.has(k))samples.set(k,W.activeCell(map,x,y)?generatedGroundValue(map,x,y):null);return samples.get(k);};
 const wet=g=>g&&Number.isFinite(g.water)&&g.height<g.water-EPS;
 const seed=(a,b,x,y)=>wet(a)&&b&&!wet(b)&&b.height<a.water-EPS&&Number.isFinite(map.ground?.[col(x,y)])&&b.height<naturalTerrainAt(map,x,y).height-EPS;
 for(const k of keys){
  const [x,y]=k.split(',').map(Number);
  if(!Number.isInteger(x)||!Number.isInteger(y)||c.dependencies.has(k))return false;
  // Changes at a previously unvisited bank can create a new independent
  // flood. Existing explored or potentially blocked banks are in deps.
  if(generated){const a=sample(x,y);for(const [dx,dy]of SIDES){const b=sample(x+dx,y+dy);if(seed(a,b,x+dx,y+dy)||seed(b,a,x,y))return false;}}
 }
 return true;
}
export function createLiquidCache(){
 const cache=new WeakMap();let solves=0,remoteReuses=0,stableResults=0,removalReuses=0,frontierBuilds=0,frontierPatches=0,frontierChecks=0,frontierDiffScans=0,frontierDiffReads=0,frontierDiffChanges=0,frontierAdoptions=0,frontierAdoptEntries=0;
 const cacheKey=(map,mode)=>JSON.stringify([mode,map.width,map.height,map.worldType,map.blockRevision,structuralBuildRevision(map),map.groups?.map(g=>[g.id,g.visible]),map.chunks.length,map.terrainGenerator]);
 function remember(map,mode,key,geometry,result,dependencies,frontierState,fixedStructures){
  cache.set(map,{key,chunks:map.chunks,ground:map.ground,blocks:map.blocks,objects:map.objects,floor:map.floor,dependencies,frontier:frontierState?.candidates??null,frontierState,geometry,generator:map.terrainGenerator,objectCount:map.objects.length,generatorKey:JSON.stringify(map.terrainGenerator),fixedStructures,result,mode,width:map.width,height:map.height,groupKey:JSON.stringify(map.groups?.map(g=>[g.id,g.visible])),blockRevision:map.blockRevision||0,buildRevision:map.buildRevision||0,structuralRevision:structuralBuildRevision(map)});
 }
 const get=(map,W,mode,edit=null)=>{
  // The chunk list is append-only or replaced (chunk-index contract).
  // Avoid serializing the complete finite map's chunk list on every frame.
  const key=cacheKey(map,mode);
  let c=cache.get(map);
  if(c?.key===key&&c.generator===map.terrainGenerator&&c.chunks===map.chunks&&c.ground===map.ground&&c.blocks===map.blocks)return c.result;
  const geometry=reservoirGeometryKey(map),sameGeometry=c?.geometry===geometry&&c.generator===map.terrainGenerator;
  const dry=sameGeometry&&c.chunks===map.chunks&&c.mode===mode&&c.width===map.width&&c.height===map.height&&c.groupKey===JSON.stringify(map.groups?.map(g=>[g.id,g.visible]))&&!c.result.cells.length&&!c.result.irregular.length;
  const verified=edit?.map===map&&edit.previousBlockRevision===c?.blockRevision&&(edit.impactOnly&&Number.isFinite(edit.previousStructuralBuildRevision)?edit.previousStructuralBuildRevision===c?.structuralRevision:edit.previousBuildRevision===c?.buildRevision)&&edit.blockRevision===(map.blockRevision||0)&&edit.buildRevision===(map.buildRevision||0);
  // Non-liquid additions cannot open a dry reservoir; removals can.
  const placement=sameGeometry&&verified&&edit.placementOnly&&c.chunks===map.chunks&&c.ground===map.ground&&c.blocks===map.blocks&&c.objects===map.objects&&c.mode===mode&&c.width===map.width&&c.height===map.height&&c.groupKey===JSON.stringify(map.groups?.map(g=>[g.id,g.visible]))&&c.generatorKey===JSON.stringify(map.terrainGenerator)&&map.objects.length===c.objectCount+edit.addedObjects.length&&edit.addedObjects.every(o=>o.type==='block'&&Number.isFinite(o.baseZ)&&!isLiquid(o.material));
  const remote=placement&&outsideSourceDependencies(c,edit.addedObjects,W);
  const exactImpact=verified&&edit.impactOnly&&edit.removedTreesOnly&&c.objects===edit.previousObjects;
  const sameRemovalContext=sameGeometry&&verified&&!edit.placementOnly&&c.chunks===map.chunks&&c.ground===map.ground&&c.blocks===map.blocks&&c.floor===map.floor&&c.mode===mode&&c.width===map.width&&c.height===map.height&&c.groupKey===JSON.stringify(map.groups?.map(g=>[g.id,g.visible]))&&c.generatorKey===JSON.stringify(map.terrainGenerator)&&(exactImpact||c.objects===map.objects&&map.objects.length===c.objectCount);
  const treeOnly=exactImpact&&sameRemovalContext&&!edit.changes.ground&&!edit.changes.voxels.length&&!(edit.changes.addedVoxels||[]).length;
  const removal=sameRemovalContext&&(treeOnly||outsideRemovalDependencies(c,map,W,edit));
  const reuse=remote||removal||dry&&verified&&(placement||edit.manualRemoval&&!hasGeneratedTerrain(map)&&c.dependencies?.size===0);
  if(remote)remoteReuses++;if(removal)removalReuses++;if(!reuse)solves++;
  const dependencies=reuse?c.dependencies:new Set();
  let frontier=null,frontierState=null;
  if(hasGeneratedTerrain(map)){
   // A semantic journal can avoid even the value diff. Otherwise compare
   // the exact height table; do not make a rejected impact or a solid-only
   // edit resample every old excavation. The actual solver still runs
   // synchronously whenever its previous dependency proof is unavailable.
   const local=placement||sameRemovalContext&&(exactImpact||edit.manualRemoval)&&Array.isArray(edit.changes?.groundColumns)&&edit.changes.groundColumns.length===edit.changes.ground;
   const columns=local?(placement?[]:[...edit.changes.groundColumns,...(edit.changes.addedVoxels||[]).map(id=>id.split(',').slice(0,2).join(','))]):null;
   frontierState=updateReservoirFrontier(map,W,c?.frontierState,columns,geometry);frontier=frontierState.candidates;
   frontierChecks+=frontierState.checked;if(frontierState.incremental)frontierPatches++;else frontierBuilds++;
   if(frontierState.mode==='diff'){frontierDiffScans++;frontierDiffReads+=frontierState.diffReads;frontierDiffChanges+=frontierState.changed;}
  }
  const next=reuse?c.result:deriveLiquids(map,W,mode,MAX_FLOW_CELLS,dependencies,frontier);
  // Never reuse across replaced chunks, visibility contexts or map geometry.
  const stableResult=!reuse&&sameGeometry&&c?.chunks===map.chunks&&c.mode===mode&&c.width===map.width&&c.height===map.height&&c.groupKey===JSON.stringify(map.groups?.map(g=>[g.id,g.visible]))&&c.generatorKey===JSON.stringify(map.terrainGenerator)&&(next.cells.length>0||next.irregular.length>0)&&sameLiquidResult(c.result,next);
  if(stableResult)stableResults++;
  const result=stableResult?c.result:next;
  remember(map,mode,key,geometry,result,dependencies,frontierState,placement?c.fixedStructures:map.objects.every(o=>!(o.type==='block'||o.type==='build_door'||W.isSegment?.(o))||Number.isFinite(o.baseZ)));return result;
 };
 // The worker returns this proof only with the exact result it just
 // solved. Its dependency set includes rejected bank/outlet probes.
 get.proof=map=>{const c=cache.get(map);return c?{dependencies:c.dependencies,fixedStructures:c.fixedStructures}:null;};
 // A cold portal worker has already scanned the entire edited ground.
 // Send its exact bank candidates AND value snapshot once, with the
 // result/proof from that same revision. The receiver adopts the cloned
 // Map/Set directly; no second terrain scan or coordinate conversion.
 get.reservoirState=map=>{
  const c=cache.get(map),f=c?.frontierState;
  return f?{mapId:map.id,key:c.key,geometry:c.geometry,canonical:f.canonical,values:f.values,candidates:f.candidates}:null;
 };
 get.adoptReservoirState=(map,mode,result,snapshot,proof)=>{
  if(!hasGeneratedTerrain(map)||!snapshot||snapshot.mapId!==map.id||snapshot.key!==cacheKey(map,mode)||snapshot.geometry!==reservoirGeometryKey(map)||
   typeof snapshot.canonical!=='boolean'||!(snapshot.values instanceof Map)||!(snapshot.candidates instanceof Set)||
   !(proof?.dependencies instanceof Set)||typeof proof.fixedStructures!=='boolean'||!Array.isArray(result?.cells)||!Array.isArray(result.irregular)||result.irregular.length||
   !result.cells.every(b=>b.kind==='water'&&b.naturalSpill===true&&!b.source&&!b.object))return false;
  // Called only after the scene's pending job has passed identity and
  // revision checks. Rebind the structured clone to THIS generator object.
  const frontierState={geometry:snapshot.geometry,generator:map.terrainGenerator,canonical:snapshot.canonical,values:snapshot.values,candidates:snapshot.candidates};
  remember(map,mode,snapshot.key,snapshot.geometry,result,proof.dependencies,frontierState,proof.fixedStructures);
  frontierAdoptions++;frontierAdoptEntries+=snapshot.values.size;return true;
 };
 get.stats=()=>({liquidSolves:solves,liquidRemoteReuses:remoteReuses,liquidStableResults:stableResults,liquidRemovalReuses:removalReuses,liquidFrontierBuilds:frontierBuilds,liquidFrontierPatches:frontierPatches,liquidFrontierChecks:frontierChecks,liquidFrontierDiffScans:frontierDiffScans,liquidFrontierDiffReads:frontierDiffReads,liquidFrontierDiffChanges:frontierDiffChanges,liquidFrontierAdoptions:frontierAdoptions,liquidFrontierAdoptEntries:frontierAdoptEntries});return get;
}
