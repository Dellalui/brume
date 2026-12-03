import {advancePlan,finishPlan} from './cooperative-plan.mjs';
import {retainInstanceSlots} from './forest-clusters.mjs';
import {createSurfaceSectors,horizonSurfaceSpecs} from './surface-sectors.mjs';
import * as T from './vendor/three.module.min.js';
import * as W from './world.mjs';
import {groundChunkDescriptor} from './ground-rectangles.mjs';
import {seasonColor} from './environment.mjs';
import {HORIZON_FOREST_SITE_LIMIT,createBiomeVegetation,createVegetationDependencyKey,biomeVegetationCandidates} from './biome-vegetation.mjs';
import {normalizeForestLOD} from './render-detail.mjs';
import {createHorizonFoliage} from './horizon-foliage.mjs';
import {usesBlockTrees} from './voxel-tree.mjs';
import {packedOpaqueKind} from './voxel-sector-meshing.mjs';
import {createFullTreeProxies} from './full-tree-proxies.mjs';
import {validTreeGraph} from './unified-trees.mjs';
import {earthWallGeometry} from './local-surface-geometry.mjs';
import {wallCoverAt,wallCoverForSurface,wallCoverColor} from './terrain-wall-cover.mjs';
import {hasGeneratedTerrain} from './terrain-generator.mjs';
import {generatedHorizonPlan} from './generated-horizon.mjs';
import {naturalWaterMesh} from './natural-water.mjs';
import {isLiquid} from './liquid-flow.mjs';
import {horizonTerrainKey,horizonProxyKeySteps,residentForestAppend,createProxyObjectSignatures,createExactSignatureTokens,createHorizonVisibilityToken,proxyElevations,retainProxyImpact} from './horizon-revisions.mjs';
import {structuralBuildRevision} from './stream-revisions.mjs';
const DIRECTIONS=[[1,0],[-1,0],[0,1],[0,-1]];
const CHUNK=16,MAX_BOXES=8192,MAX_TREES=1200,MAX_EDIT_RECTS=12000;
const id=(x,y)=>x+','+y;
const key=(x,y,s)=>s+':'+x+','+y;
function ancestors(keys,max){
 const result=new Map();
 for(const k of keys){
  const [x,y]=k.split(',').map(Number);
  for(let s=1;s<=max;s*=2){const a=key(Math.floor(x/s)*s,Math.floor(y/s)*s,s);result.set(a,(result.get(a)||0)+1)}
 }
 return result;
}
// The far layer represents only non-resident chunks. Aligned quadtree tiles
// merge complete virgin areas and split near the detailed boundary. There
// is never an extra plane underneath the detailed ground or inactive chunks.
export function horizonPlan(map,region,radius,edits=new Map(),quality='1',priorityChunks=[]){
 if(!region||radius<=0)return {rects:[],tiles:[],walls:[],chunks:0};
 region=region.terrainView||region;
 const nx=Math.ceil(map.width/CHUNK),ny=Math.ceil(map.height/CHUNK),max=2**Math.ceil(Math.log2(Math.max(nx,ny,1)));
 const ox=region.origin.x,oy=region.origin.y;
 const left=Math.max(0,Math.floor((ox-radius)/CHUNK)),top=Math.max(0,Math.floor((oy-radius)/CHUNK)),right=Math.min(nx,Math.ceil((ox+radius)/CHUNK)),bottom=Math.min(ny,Math.ceil((oy+radius)/CHUNK));
 const generated=hasGeneratedTerrain(map),infinite=W.isInfiniteMap(map),active=infinite?null:ancestors(new Set(map.chunks),max),near=ancestors(region.chunks,max),edited=ancestors(edits.keys(),max);
 // The immediate boundary of the resident region must use exact ground
 // heights on both sides. Reserve its edited chunks before applying the
 // optional distant detail budget, so a seam cannot open at a LOD change.
 const border=new Set();
 for(const k of region.chunks){const [x,y]=k.split(',').map(Number);for(const [dx,dy]of DIRECTIONS){const n=id(x+dx,y+dy);if((generated||edits.has(n))&&!region.chunks.has(n))border.add(n)}}
 const borderNodes=ancestors(border,max),priority=ancestors(new Set(priorityChunks.filter(k=>edits.has(k))),max),exact=new Set(),excavations=[];
 const rects=[],tiles=[];let chunks=0,editRects=0;
 function visit(x,y,s){
  if(x>=right||y>=bottom||x+s<=left||y+s<=top)return;
  const k=key(x,y,s),count=infinite?s*s:active.get(k)||0,occupied=near.get(k)||0;
  if(!count||occupied===s*s)return;
  const inside=x>=left&&y>=top&&x+s<=right&&y+s<=bottom&&x+s<=nx&&y+s<=ny;
  const distance=Math.hypot(Math.max(x*16-ox,ox-(x+s)*16,0),Math.max(y*16-oy,oy-(y+s)*16,0));
  const step=distance<160?2:distance<320?4:distance<640?8:16;
  const mandatory=borderNodes.has(k),needsEdit=mandatory||priority.has(k)||edited.has(k)&&distance<320&&editRects<MAX_EDIT_RECTS;
  if(s>1&&(!inside||count!==s*s||occupied>0||s>step||needsEdit)){
   const h=s/2;visit(x,y,h);visit(x+h,y,h);visit(x,y+h,h);visit(x+h,y+h,h);return;
  }
  if(s===1&&(region.chunks.has(id(x,y))||!W.activeCell(map,x*16,y*16)))return;
  const w=Math.min(s*16,map.width-x*16),d=Math.min(s*16,map.height-y*16);
  if(w<=0||d<=0)return;
  if(generated){const exact=s===1&&edited.has(k)&&(mandatory||needsEdit);tiles.push({x,y,size:s,exact,transition:s===1&&mandatory&&!exact});chunks+=s*s;if(exact&&!mandatory)editRects+=256;return;}
  const descriptor=s===1&&needsEdit?groundChunkDescriptor(map,x,y,edits):null;
  const base={x:x*16,y:y*16,w,d,height:0,paint:'',type:map.environment?.season==='winter'?3:0};
  if(descriptor&&(mandatory||editRects+descriptor.rects.length<=MAX_EDIT_RECTS)){
   rects.push(...descriptor.rects);exact.add(id(x,y));
   for(const r of descriptor.rects)if(r.height<0)excavations.push(r);
   if(!mandatory)editRects+=descriptor.rects.length;
  }else rects.push(base);
  tiles.push({x,y,size:s});chunks+=s*s;
 }
 visit(0,0,max);
 if(generated)return generatedHorizonPlan(map,region,tiles,edits,chunks,quality);
 // Only the lower rendered cell owns a wall. Compare against the actual
 // displayed neighbor height, not a hidden excavation in a coarser tile.
 // Merge equal-height segments along rectangle edges to keep draw cost low.
 const height=(x,y)=>W.activeCell(map,x,y)&&(region.cell(x,y)||exact.has(id(Math.floor(x/16),Math.floor(y/16))))?W.groundAt(map,x,y):0;
 const walls=[];
 for(const r of excavations)for(const [dx,dy]of DIRECTIONS){
  const length=dx?r.d:r.w;
  const x=dx?(dx>0?r.x+r.w-1:r.x):r.x,y=dy?(dy>0?r.y+r.d-1:r.y):r.y;
  let start=0,previous=null,previousCover='';
  const flush=end=>{
   if(previous===null||previous<=r.height||end<=start)return;
   const middle=(start+end)/2;
   walls.push({x:dx?x+.5+dx*.5:x+middle,y:dy?y+.5+dy*.5:y+middle,z:(r.height+previous)/2,h:previous-r.height,w:end-start,dx,dy,cover:previousCover});
  };
  for(let i=0;i<length;i++){
   const nx=x+dx+(dy?i:0),ny=y+dy+(dx?i:0),high=height(nx,ny),season=map.environment?.season;
   const cover=(region.cell(nx,ny)||exact.has(id(Math.floor(nx/16),Math.floor(ny/16))))?wallCoverAt(map,nx,ny):wallCoverForSurface({type:season==='winter'?3:0},season);
   if(high!==previous||cover!==previousCover){flush(i);start=i;previous=high;previousCover=cover;}
  }
  flush(length);
 }
 return {rects,tiles,walls,chunks};
}
const boxGeometry=new T.BoxGeometry(1,1,1),crownGeometry=new T.IcosahedronGeometry(1,1),woodGeometry=new T.CylinderGeometry(.76,1,1,5);
const up=new T.Vector3(0,1,0);
function* farShapeSteps(map,region,radius,opts,woodCache,signatures){
 const ox=region.origin.x,oy=region.origin.y,groups=new Map(map.groups.map(g=>[g.id,g.visible])),fog=new Set(map.fog||[]),slice=opts.blockSlice??W.maxBlockHeight(map);
 const inRange=(x,y)=>Math.abs(x-ox)<=radius&&Math.abs(y-oy)<=radius;
 const visible=o=>o.visible!==false&&!o.secret&&(o.opacity??1)>.55&&groups.get(o.group)!==false&&W.levelOf(o)<=Math.max(map.editLevel||0,map.transitionLevel||0)&&!fog.has(W.cellKey(W.center(o).x,W.center(o).y));
 const bins=new Map(),shapes=[],trees=[],foliageTrees=[],fullTrees=[],full=usesBlockTrees(map)||normalizeForestLOD(opts.localVideo?.forestLOD)==='max';let work=0;
 const addBox=(x,y,z,w,d,h,kind,casts=true,angle=0,slot)=>{
  if(h<=0||w<=0||d<=0)return;const def=W.BLOCKS[kind]||W.BLOCKS.stone;
  shapes.push({kind:'box',x,y,z,w,d,h,color:def.side,casts:casts&&def.opaque,angle,slot,dist:Math.hypot(x-ox,y-oy)});
 };
 for(const [cell,column]of Object.entries(map.blocks||{})){
  if(++work%32===0)yield;
  const [x,y]=cell.split(',').map(Number);if(!inRange(x+.5,y+.5)||region.cell(x,y)||!W.activeCell(map,x,y)||fog.has(cell))continue;
  let low=Infinity,high=-Infinity,material='';
  for(const [k,kind]of Object.entries(column)){
   const z=Number(k),def=W.BLOCKS[kind];if(!def||isLiquid(kind)||z>=slice||groups.get(map.blockGroups?.[cell+','+k])===false||usesBlockTrees(map)&&packedOpaqueKind(kind)&&slice>=z+W.blockSize(map,x,y,z))continue;
   const end=Math.min(slice,z+W.blockSize(map,x,y,z));if(end>high){high=end;material=kind}low=Math.min(low,z);
  }
  if(high<=low)continue;
  const dist=Math.hypot(x-ox,y-oy),step=dist<128?1:dist<256?2:dist<512?4:dist<1024?8:16;
  const k=step+':'+Math.floor(x/step)+','+Math.floor(y/step)+':'+material;
  const b=bins.get(k);
  if(b){b.x0=Math.min(b.x0,x);b.y0=Math.min(b.y0,y);b.x1=Math.max(b.x1,x+1);b.y1=Math.max(b.y1,y+1);b.low=Math.min(b.low,low);b.high=Math.max(b.high,high)}
  else bins.set(k,{x0:x,y0:y,x1:x+1,y1:y+1,low,high,material});
 }
 for(const [k,b]of bins){if(++work%32===0)yield;addBox((b.x0+b.x1)/2,(b.y0+b.y1)/2,(b.low+b.high)/2,b.x1-b.x0,b.y1-b.y0,b.high-b.low,b.material,true,0,'column:'+k);}
 for(const o of map.objects){
  if(++work%16===0)yield;
  if(!['tree','block'].includes(o.type)||!visible(o)||region.object(o))continue;
  const p=W.center(o);if(!inRange(p.x,p.y)||!W.activeCell(map,p.x,p.y))continue;
  const z=W.elevation(o,map),dist=Math.hypot(p.x-ox,p.y-oy);
  if(o.type==='block'&&!isLiquid(o.material)&&z<slice){const h=Math.min(o.height||1,slice-z);addBox(p.x,p.y,z+h/2,o.w||1,o.d||1,h,o.material,o.shadow!==false,-(o.facing||0),'block:'+o.id);}
  if(o.type==='tree')trees.push({o,p,z,dist});
 }
 shapes.sort((a,b)=>a.dist-b.dist);shapes.length=Math.min(shapes.length,MAX_BOXES);
 trees.sort((a,b)=>a.dist-b.dist||String(a.o.id).localeCompare(String(b.o.id)));
 for(const {o,p,z,dist}of (full?trees:trees.slice(0,MAX_TREES))){
  yield;
  if(full&&validTreeGraph(o.treeGraph)){fullTrees.push({o,p,z,dist,blocks:usesBlockTrees(map)});continue;}
  const quality=normalizeForestLOD(opts.localVideo?.forestLOD),range=quality==='high'?dist/1.5:dist,limit=quality==='extreme'?3:quality==='low'?6:range<160?32:range<320?20:range<640?12:6,token=JSON.stringify([p.x,p.y,z,o.facing,o.material,o.shadow,o.height,o.trunkRadius,o.canopy,o.w,limit,signatures.get(o)]);
  const cached=woodCache.get(o);
  if(cached?.token===token&&cached.graph===o.treeGraph){shapes.push(...cached.shapes);if(cached.real)foliageTrees.push({o,p,z,dist});continue;}
  const start=shapes.length,real=validTreeGraph(o.treeGraph);
  const c=Math.cos(o.facing||0),s=Math.sin(o.facing||0),world=(x,y,h)=>new T.Vector3(p.x+x*c-y*s,z+h,p.y+x*s+y*c);
  const color=W.BLOCKS[o.material]?.side||'#69503a',casts=o.shadow!==false;
  function wood(a,b,r,edge){
   const d=b.clone().sub(a),h=d.length();if(h<.05)return;
   const mid=a.clone().add(b).multiplyScalar(.5);
   shapes.push({kind:'wood',slot:'tree:'+o.id+':'+edge,x:mid.x,y:mid.z,z:mid.y,w:r,d:r,h,color,casts,rotation:new T.Quaternion().setFromUnitVectors(up,d.normalize())});
  }
  if(real){
   const graph=o.treeGraph,edges=graph.map((n,i)=>({n,i})).filter(({n,i})=>i>0&&n[6]!=='root').sort((a,b)=>b.n[3]-a.n[3]).slice(0,limit);
   for(const {n,i}of edges){const a=graph[n[4]];wood(world(a[0],a[1],a[2]),world(n[0],n[1],n[2]),Math.max(.035,(a[3]+n[3])*.5),i)}
   // Keep the real leaf layout, including pruned and destroyed branches.
   // A coarse tree never becomes a stack of opaque crown volumes.
   foliageTrees.push({o,p,z,dist});
  }else{
   const h=o.height||4,r=Math.max(.12,o.trunkRadius||.16),w=Math.max(.5,(o.canopy||o.w||1.5)*.5);
   wood(world(0,0,0),world(0,0,h*.85),r,'trunk');
   shapes.push({kind:'crown',slot:'tree:'+o.id+':crown',x:p.x,y:p.y,z:z+h*.72,w,d:w,h:h*.35,color:'#58743c',casts});
  }
  woodCache.set(o,{token,graph:o.treeGraph,real,shapes:shapes.slice(start)});
 }
 return {shapes,foliageTrees,fullTrees};
}
// Renderer-owned instance buffers; shared geometries/materials are never
// registered in the gameplay raycast, collision, navigation or save systems.
export function createHorizonLayer(scene,floorMaterial,wallMaterial,waterMaterial=null,smoothMaterial=floorMaterial,setupBiomeMaterial=null,preflight=null,foliageOptions={}){
 const group=new T.Group();group.name='Horizon LOD';scene.add(group);
 const fullProxies=createFullTreeProxies(group,setupBiomeMaterial);
 const naturalVegetation=createBiomeVegetation(group,setupBiomeMaterial,{onReady:foliageOptions.onReady||(()=>{}),deferFar:true,preflight}),foliage=createHorizonFoliage(group,{preflight,...foliageOptions}),material=new T.MeshStandardMaterial({roughness:1}),geometries={box:boxGeometry.clone(),crown:crownGeometry.clone(),wood:woodGeometry.clone()};
 const wallGeometries=new Map(DIRECTIONS.map(([dx,dy])=>[id(dx,dy),earthWallGeometry(dx,dy)]));
 const surfaces=createSurfaceSectors(group,{floorMaterial:smoothMaterial,wallMaterial,waterMaterial,wallGeometries,far:true,preflight});let stagedPlan=null;
 const vegetationSignature=createVegetationDependencyKey(),rawPlanSites=new WeakMap(),terrainTokens=createExactSignatureTokens(),regionTokens=createExactSignatureTokens(),visibilityToken=createHorizonVisibilityToken();
 let packedInputMap=null,packedInputSerial=0,packedInputJournalHits=0,livePackedInput=null;const packedInputs=new Map();
 function setPackedInput(opts,region,radius,visibility,live=false){
  const map=opts.map;if(packedInputMap!==map){packedInputs.clear();livePackedInput=null;packedInputMap=map;}
  if(!usesBlockTrees(map)){packedInputs.clear();livePackedInput=null;naturalVegetation.setPackedBlocks(null);return;}
  const slice=opts.blockSlice??W.maxBlockHeight(map),regionKey=JSON.stringify([regionTokens(region.key),region.origin.x,region.origin.y,radius,slice]),stamp=JSON.stringify([map.blockRevision||0,map.buildRevision||0,visibility]),cached=packedInputs.get(regionKey)??(livePackedInput?.regionKey===regionKey?livePackedInput:null);
  const publish=entry=>{entry.regionKey=regionKey;if(live)livePackedInput=entry;naturalVegetation.setPackedBlocks(entry);};
  if(cached?.stamp===stamp&&cached.source===map.blocks&&cached.chunks===map.chunks&&cached.width===map.width&&cached.height===map.height&&cached.worldType===map.worldType){cached.epoch=opts.terrainEpoch;packedInputs.delete(regionKey);packedInputs.set(regionKey,cached);publish(cached);return;}
  const edit=opts.impactEdit;
  const sameScope=!!cached&&cached.source===map.blocks&&cached.chunks===map.chunks&&cached.visibility===visibility&&cached.width===map.width&&cached.height===map.height&&cached.worldType===map.worldType;
  // The semantic impact journal lists every changed explicit voxel.
  // A change in the detailed window cannot alter the far voxel input.
  const irrelevant=k=>{const [x,y]=k.split(',').map(Number);return Number.isInteger(x)&&Number.isInteger(y)&&(region.cell(x,y)||Math.abs(x+.5-region.origin.x)>radius||Math.abs(y+.5-region.origin.y)>radius);};
  if(sameScope&&edit?.impactOnly&&edit.map===map&&edit.from===cached.epoch&&edit.to===opts.terrainEpoch&&edit.previousBlockRevision===cached.blockRevision&&edit.previousBuildRevision===cached.buildRevision&&edit.blockRevision===(map.blockRevision||0)&&edit.buildRevision===(map.buildRevision||0)&&Array.isArray(edit.changes.voxels)&&Array.isArray(edit.changes.addedVoxels)&&edit.changes.voxels.every(irrelevant)&&edit.changes.addedVoxels.every(irrelevant)){
   Object.assign(cached,{stamp,epoch:opts.terrainEpoch,blockRevision:map.blockRevision||0,buildRevision:map.buildRevision||0});packedInputs.delete(regionKey);packedInputs.set(regionKey,cached);publish(cached);packedInputJournalHits++;return;
  }
  const fog=new Set(map.fog||[]),hidden=new Set(map.groups.filter(g=>g.visible===false).map(g=>g.id)),blocks=[];
  for(const [k,c]of Object.entries(map.blocks||{})){
   const [x,y]=k.split(',').map(Number);if(region.cell(x,y)||Math.abs(x+.5-region.origin.x)>radius||Math.abs(y+.5-region.origin.y)>radius||!W.activeCell(map,x,y)||fog.has(k))continue;
   for(const [h,material]of Object.entries(c)){const z=Number(h),height=W.blockSize(map,x,y,z);if(packedOpaqueKind(material)&&z+height<=slice&&!hidden.has(map.blockGroups?.[k+','+h]))blocks.push({x,y,z,height,material});}
  }
  blocks.sort((a,b)=>a.x-b.x||a.y-b.y||a.z-b.z);
  const prev=cached,same=prev&&prev.blocks.length===blocks.length&&blocks.every((b,i)=>{const a=prev.blocks[i];return a.x===b.x&&a.y===b.y&&a.z===b.z&&a.height===b.height&&a.material===b.material;});
  const next={map,stamp,source:map.blocks,chunks:map.chunks,visibility,width:map.width,height:map.height,worldType:map.worldType,epoch:opts.terrainEpoch,blockRevision:map.blockRevision||0,buildRevision:map.buildRevision||0,key:same?prev.key:++packedInputSerial,blocks:same?prev.blocks:blocks};packedInputs.delete(regionKey);packedInputs.set(regionKey,next);while(packedInputs.size>3)packedInputs.delete(packedInputs.keys().next().value);publish(next);
 }
 let vegetationCandidateBuilds=0,vegetationCandidateMs=0;
 // Initial load, teleport and unavailable workers return raw rectangles.
 // Normalize them ONCE, just like the compact worker result. The same
 // candidates drive dependency checks and rendering; never rescan all
 // terrain rectangles on a construction revision.
 function sitesForPlan(map,region,radius,plan){
  if(Array.isArray(plan.vegetationSites))return plan.vegetationSites;
  let sites=rawPlanSites.get(plan);
  if(!sites){
   const start=performance.now();
   sites=biomeVegetationCandidates(map,plan.rects||[],region.origin,radius,true);
   vegetationCandidateMs+=performance.now()-start;vegetationCandidateBuilds++;
   rawPlanSites.set(plan,sites);
  }
  return sites;
 }
 function prepare(opts,region,plan,key,radius,surfaceOnly=false){
  if(opts.map.terrainGenerator?.version!==5)return true;
  // A different map is behind the loading cover (or a hidden portal).
  // Clear the old map before staging, never after the exact plan is ready.
  if(state&&state.map!==opts.map)clear();
  if(stagedPlan?.plan!==plan||stagedPlan.key!==key)stagedPlan={plan,key,specs:plan.packedSectors||horizonSurfaceSpecs(plan,opts.map.environment?.season,radius,opts.localVideo?.terrainMesh==='greedy')};
  if(!surfaces.prepare(opts.map,key,stagedPlan.specs)){surfaces.advance(1,1.5);return false;}
  if(surfaceOnly)return true;
  // Keep the current terrain/forest visible until the incoming vegetation
  // plan is ready as well. The scheduler calls this over successive frames.
  if(!plan.vegetationSites&&!plan.rects)return true;
  const sites=sitesForPlan(opts.map,region,radius,plan),token=terrainTokens(key),visibility=visibilityToken(opts.map);setPackedInput(opts,region,radius,visibility);
  if(!naturalVegetation.prepare(opts.map,[],region.origin,radius,HORIZON_FOREST_SITE_LIMIT,vegetationSignature(opts.map,token,sites,region.origin,radius),false,sites,true,normalizeForestLOD(opts.localVideo?.forestLOD),opts.localVideo?.forestClusters))return false;
  return prepareProxies(opts,region,radius,token,visibility);
 }
 const objectSignatures=createProxyObjectSignatures(),proxyBatches=new Map();
 let proxyBatchReuses=0,proxyBatchBuilds=0,proxyInstanceWrites=0,stagedProxy=null,proxyPlanSlices=0,proxyPlanCommits=0,proxyPlanFallbacks=0,proxyPlanDiscards=0,proxyPlanMs=0,proxyImpactReuses=0;
 function proxyStamps(opts,region,radius,signature,visibility){const map=opts.map;
  const scope=JSON.stringify([regionTokens(region.key),region.origin.x,region.origin.y,radius,map.width,map.height,map.worldType,map.terrainGenerator,map.levelHeight,map.environment?.season,map.editLevel,map.transitionLevel,opts.blockSlice,opts.localVideo?.lod,opts.localVideo?.forestLOD,map.renderSettings?.far,visibility]);
  const stableStamp=JSON.stringify([scope,opts.terrainEpoch,map.blockRevision,structuralBuildRevision(map),signature]);
  return {scope,stableStamp,stamp:JSON.stringify([stableStamp,map.buildRevision,map.objects.length])};
 }
 function* proxyInputs(opts,region,radius,signature,localEdit=opts.impactEdit||null,computedKey=null){
  const key=computedKey??((yield* horizonProxyKeySteps(opts,region,radius,signature,objectSignatures,localEdit))+'|'+opts.localVideo?.lod+'|'+opts.localVideo?.forestLOD);
  const {shapes,foliageTrees,fullTrees}=yield* farShapeSteps(opts.map,region,radius,opts,woodCache,objectSignatures),bins=new Map();let work=0;
  for(const shape of shapes){if(++work%128===0)yield;const sx=Math.floor(shape.x/256),sy=Math.floor(shape.y/256),k=sx+','+sy+'|'+shape.kind+'|'+Number(shape.casts);
   if(!bins.has(k))bins.set(k,{x:sx*256,y:sy*256,list:[]});bins.get(k).list.push(shape);
  }
  const foliagePlan=(usesBlockTrees(opts.map)||normalizeForestLOD(opts.localVideo?.forestLOD)==='max')?null:yield* foliage.planTargets(foliageTrees,opts,region,localEdit);
  return {key,shapes,foliageTrees,fullTrees,bins,foliagePlan};
 }
 function discardProxyPlan(){if(stagedProxy){proxyPlanDiscards++;stagedProxy=null;}}
 function validProxyPlan(opts,stamp){return stagedProxy?.map===opts.map&&stagedProxy.stamp===stamp&&stagedProxy.objects===opts.map.objects&&stagedProxy.blocks===opts.map.blocks;}
 function prepareProxies(opts,region,radius,signature,visibility){
  const {stamp}=proxyStamps(opts,region,radius,signature,visibility),map=opts.map;
  if(proxyState?.stamp===stamp&&proxyState.objects===map.objects&&proxyState.blocks===map.blocks)return true;
  if(!validProxyPlan(opts,stamp)){discardProxyPlan();stagedProxy={map,stamp,objects:map.objects,blocks:map.blocks,iterator:proxyInputs(opts,region,radius,signature),done:false};}
  const before=stagedProxy.slices||0,done=advancePlan(stagedProxy);proxyPlanSlices+=(stagedProxy.slices||0)-before;proxyPlanMs=stagedProxy.lastMs||0;return done;
 }
 let state=null,proxyState=null,vegetationMs=0,proxyMs=0,proxyForestReuses=0,proxyRebuilds=0,woodCache=new WeakMap(),counts={horizonChunks:0,horizonTiles:0,horizonPlanes:0,horizonWalls:0,horizonInstances:0,horizonBuilds:0};
 function clearTerrain(){
  surfaces.clear();stagedPlan=null;naturalVegetation.clear();
  for(const m of [...group.children])if(!m.userData.horizonProxy){group.remove(m);if(m.userData.horizonGround||m.userData.naturalWater||m.userData.horizonSmooth||m.userData.horizonSeam)m.geometry.dispose();m.dispose?.();}
  counts={...counts,horizonChunks:0,horizonTiles:0,horizonPlanes:0,horizonWalls:0,horizonSmoothTriangles:0,horizonSeamTriangles:0};
 }
 function clearProxies(clearFoliage=true){
  if(clearFoliage){foliage.clear();fullProxies.clear();}for(const {mesh}of proxyBatches.values()){group.remove(mesh);mesh.dispose();}proxyBatches.clear();counts.horizonInstances=0;proxyState=null;
 }
 function clear(){packedInputs.clear();livePackedInput=null;packedInputMap=null;terrainTokens.clear();regionTokens.clear();discardProxyPlan();clearTerrain();clearProxies();woodCache=new WeakMap();state=null;}
 function update(opts,region,radius,edits,camera,preparedPlan=null,preparedKey=null,localEdit=null,sectorRadius=radius){
  const map=opts.map,profile=opts.profileCapture===true;vegetationMs=proxyMs=vegetationCandidateMs=0;
  if(!radius||!region){if(!state&&!stagedPlan)return false;clear();return true;}
  if(state&&state.map!==map)clear();
  const signature=preparedKey??horizonTerrainKey(opts,region,radius);
  const terrainChanged=!state||state.signature!==signature,token=terrainTokens(signature),visibility=visibilityToken(map);
  let changed=false;
  const dummy=new T.Object3D(),white=new T.Color('#ffffff'),season=seasonColor('#ffffff',map.environment?.season);
  if(terrainChanged){
   const plan=preparedPlan||horizonPlan(map,region,radius,edits,opts.localVideo?.lod);
   if(map.terrainGenerator?.version===5){
    if(state&&!state.sectorized)clearTerrain();
    const specs=stagedPlan?.plan===plan&&stagedPlan.key===signature?stagedPlan.specs:plan.packedSectors||horizonSurfaceSpecs(plan,map.environment?.season,sectorRadius,opts.localVideo?.terrainMesh==='greedy');
    // Retain the compact immutable site list, not millions of raw terrain
    // rectangles. The surface sectors own their geometry independently.
    const sites=sitesForPlan(map,region,radius,plan);
    surfaces.sync(map,signature,specs);stagedPlan=null;state={map,signature,sectorized:true,vegetationSites:sites};counts.horizonBuilds++;changed=true;
    Object.assign(counts,{horizonChunks:plan.chunks,horizonTiles:plan.tileCount??plan.tiles.length,horizonPlanes:plan.rectCount??plan.rects.length,horizonWalls:plan.wallCount??plan.walls.length,horizonSmoothTriangles:0,horizonSeamTriangles:0});
   }else{
   clearTerrain();state={map,signature};counts.horizonBuilds++;changed=true;
  if(plan.rects.length){
   const geo=new T.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
   const types=new T.InstancedBufferAttribute(new Float32Array(plan.rects.length),1);geo.setAttribute('surfaceGroundType',types);
   const mesh=new T.InstancedMesh(geo,smoothMaterial,plan.rects.length);mesh.position.set(region.origin.x,0,region.origin.y);
   for(let i=0;i<plan.rects.length;i++){const p=plan.rects[i];dummy.position.set(p.x+p.w/2-region.origin.x,p.height,p.y+p.d/2-region.origin.y);dummy.scale.set(p.w,1,p.d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,p.biome?new T.Color(p.tint):p.type===1?new T.Color(p.paint):p.type>=2?white:season);types.setX(i,p.type)}
   mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;types.needsUpdate=true;mesh.computeBoundingSphere();mesh.receiveShadow=true;mesh.castShadow=hasGeneratedTerrain(map);mesh.userData.horizonGround=true;mesh.raycast=()=>{};group.add(mesh);
  }
  if(waterMaterial){const water=naturalWaterMesh(plan.rects,region.origin.x,region.origin.y,waterMaterial);if(water)group.add(water);}
  state.vegetationRects=plan.rects;
  const wallBins=new Map();
  for(const wall of plan.walls){const k=id(wall.dx,wall.dy);if(!wallBins.has(k))wallBins.set(k,[]);wallBins.get(k).push(wall);}
  for(const [k,list]of wallBins){
   const m=new T.InstancedMesh(wallGeometries.get(k),wallMaterial,list.length);
   m.position.set(region.origin.x,0,region.origin.y);m.castShadow=true;m.receiveShadow=true;
   m.userData.horizonWall=true;m.raycast=()=>{};
   dummy.rotation.set(0,0,0);
   for(let i=0;i<list.length;i++){const p=list[i];dummy.position.set(p.x-region.origin.x,p.z,p.y-region.origin.y);dummy.scale.set(p.dy?p.w:1,p.h,p.dx?p.w:1);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);m.setColorAt(i,wallCoverColor(p.cover));}
   m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true;m.computeBoundingSphere();group.add(m);
  }
  Object.assign(counts,{horizonChunks:plan.chunks,horizonTiles:plan.tiles.length,horizonPlanes:plan.rects.length,horizonWalls:plan.walls.length,horizonSmoothTriangles:0,horizonSeamTriangles:0});
  }
  }
  const vegStart=profile?performance.now():0;if(map.terrainGenerator?.version===5&&state.vegetationSites){setPackedInput(opts,region,radius,visibility,true);if(naturalVegetation.rebuild(map,[],region.origin,radius,HORIZON_FOREST_SITE_LIMIT,vegetationSignature(map,token,state.vegetationSites,region.origin,radius),false,state.vegetationSites,true,normalizeForestLOD(opts.localVideo?.forestLOD),opts.localVideo?.forestClusters))changed=true;}if(profile)vegetationMs=performance.now()-vegStart+vegetationCandidateMs;
  const proxyStart=profile?performance.now():0;
  const {scope,stableStamp,stamp:proxyStamp}=proxyStamps(opts,region,radius,token,visibility);
  const proxySnapshot=(key,elevations=proxyElevations(map,region,radius))=>({map,scope,stamp:proxyStamp,stableStamp,key,objects:map.objects,blocks:map.blocks,chunks:map.chunks,epoch:opts.terrainEpoch,blockRevision:map.blockRevision||0,structuralRevision:structuralBuildRevision(map),elevations,length:map.objects.length,forestRevision:map.forestBuildRevision||0,buildRevision:map.buildRevision||0});
  if(!proxyState||proxyState.stamp!==proxyStamp||proxyState.objects!==map.objects||proxyState.blocks!==map.blocks){
   const retained=retainProxyImpact(proxyState,opts,region,radius,scope);
   if(retained){proxyState=proxySnapshot(proxyState.key,retained);proxyImpactReuses++;}
   else if(residentForestAppend(proxyState,map,region,stableStamp)){proxyState=proxySnapshot(proxyState.key);proxyForestReuses++;}
   else{
   let prepared=null;
   if(validProxyPlan(opts,proxyStamp)&&stagedProxy.done){prepared=stagedProxy.result;stagedProxy=null;proxyPlanCommits++;}
   const key=prepared?.key??(finishPlan(horizonProxyKeySteps(opts,region,radius,token,objectSignatures,localEdit))+'|'+opts.localVideo?.lod+'|'+opts.localVideo?.forestLOD);
   if(!proxyState||proxyState.key!==key){
   changed=true;proxyRebuilds++;
   if(!prepared){proxyPlanFallbacks++;prepared=finishPlan(proxyInputs(opts,region,radius,token,localEdit,key));}
   const {bins,shapes,foliageTrees,fullTrees,foliagePlan}=prepared;
   if(usesBlockTrees(map)||normalizeForestLOD(opts.localVideo?.forestLOD)==='max'){foliage.clear();fullProxies.rebuild(fullTrees);}else{fullProxies.clear();foliage.rebuild(foliageTrees,opts,region,foliagePlan);}
  for(const [k,b]of proxyBatches)if(!bins.has(k)){group.remove(b.mesh);b.mesh.dispose();proxyBatches.delete(k);}
  const colorCache=new Map();
  const same=(a,b)=>a===b||!!a&&a.kind===b.kind&&a.x===b.x&&a.y===b.y&&a.z===b.z&&a.w===b.w&&a.h===b.h&&a.d===b.d&&a.color===b.color&&a.angle===b.angle&&(!a.rotation&&!b.rotation||a.rotation&&b.rotation&&a.rotation.equals(b.rotation));
  for(const [k,{x,y,list:desired}]of bins){
   let b=proxyBatches.get(k),fresh=!b||b.capacity<desired.length;
   // Stable edge identities keep the old GPU slots when other trees enter
   // or leave the region. Never shift every matrix after a single insertion.
   const list=fresh?desired:retainInstanceSlots(b.list,desired,s=>s.slot);
   if(fresh){
    if(b){group.remove(b.mesh);b.mesh.dispose();}
    const capacity=Math.ceil(list.length*1.25),mesh=new T.InstancedMesh(geometries[list[0].kind],material,capacity);
    mesh.position.set(x,0,y);mesh.castShadow=list[0].casts;mesh.receiveShadow=true;mesh.userData.horizonProxy=true;mesh.raycast=()=>{};
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);b={mesh,capacity,list:[]};proxyBatches.set(k,b);proxyBatchBuilds++;
   }else proxyBatchReuses++;
   const m=b.mesh;let last=-1,spanStart=-1,spanEnd=-1;
   function flushSpan(){if(spanStart<0)return;m.instanceMatrix.addUpdateRange?.(spanStart*16,(spanEnd-spanStart+1)*16);m.instanceColor.addUpdateRange?.(spanStart*3,(spanEnd-spanStart+1)*3);spanStart=spanEnd=-1;}
   for(let i=0;i<list.length;i++){
    const s=list[i];if(!fresh&&same(b.list[i],s))continue;
    dummy.position.set(s.x-x,s.z,s.y-y);dummy.scale.set(s.w,s.h,s.d);if(s.rotation)dummy.quaternion.copy(s.rotation);else dummy.rotation.set(0,s.angle||0,0);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);
    if(!colorCache.has(s.color))colorCache.set(s.color,new T.Color(s.color));m.setColorAt(i,colorCache.get(s.color));last=i;proxyInstanceWrites++;
    // Merge short gaps, but do not upload the whole batch if a few scattered
    // branches changed. Limit range fragmentation by coalescing nearby slots.
    if(spanStart>=0&&i-spanEnd>16)flushSpan();if(spanStart<0)spanStart=i;spanEnd=i;
   }
   m.count=list.length;
   if(last>=0){flushSpan();m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true;}
   if(fresh||last>=0||b.list.length!==list.length)m.computeBoundingSphere();
   if(fresh)group.add(m);b.list=list;
  }
   counts.horizonInstances=shapes.length+fullProxies.stats().trees;
   }
   proxyState=proxySnapshot(key);
   }
  }
  const foliageChanged=foliage.advance();const viewerChanged=foliage.updateViewer(camera);if(profile)proxyMs=performance.now()-proxyStart;return changed||foliageChanged||viewerChanged;
 }
 return {group,update,prepare,readyFor:map=>state?.map===map&&naturalVegetation.readyFor(map),setForestView:(...args)=>naturalVegetation.setView(...args),forestViewManaged:()=>naturalVegetation.viewManaged(),occluderMeshes:()=>surfaces.occluderMeshes(),beginForestFrame:(camera,height,profile,hidden)=>naturalVegetation.beginFrame(camera,height,profile,hidden),endForestFrame:()=>naturalVegetation.endFrame(),pending:()=>surfaces.pending()||naturalVegetation.pending(),cancelPreparation(abortWorker=false){surfaces.cancel();naturalVegetation.cancelPreparation(abortWorker);stagedPlan=null;discardProxyPlan()},stats:()=>{const veg=naturalVegetation.details(),leaf=foliage.stats(),full=fullProxies.stats(),sig=objectSignatures.stats();let packedPlanes=0,packedWalls=0;for(const e of surfaces.entries().values())for(const m of e.value.meshes){if(m.userData.horizonGround)packedPlanes+=m.count;if(m.userData.horizonWall)packedWalls+=m.count;}return {...counts,horizonPackedPlanes:packedPlanes,horizonPackedWalls:packedWalls,horizonVegetationMs:vegetationMs,horizonVegetationCandidateBuilds:vegetationCandidateBuilds,horizonVegetationCandidateMs:vegetationCandidateMs,horizonVegetationCandidates:state?.vegetationSites?.length||0,...vegetationSignature.stats(),horizonProxyMs:proxyMs,horizonProxyPlanSlices:proxyPlanSlices,horizonProxyPlanCommits:proxyPlanCommits,horizonProxyPlanFallbacks:proxyPlanFallbacks,horizonProxyPlanDiscards:proxyPlanDiscards,horizonProxyPlanMs:proxyPlanMs,horizonProxyForestReuses:proxyForestReuses,horizonProxyImpactReuses:proxyImpactReuses,horizonProxyRebuilds:proxyRebuilds,horizonProxySignatureReads:sig.reads,horizonProxySignatureHits:sig.hits,horizonProxyBatchReuses:proxyBatchReuses,horizonProxyBatchBuilds:proxyBatchBuilds,horizonProxyInstanceWrites:proxyInstanceWrites,...Object.fromEntries(Object.entries(surfaces.stats()).map(([k,v])=>['horizon'+k[0].toUpperCase()+k.slice(1),v])),...leaf,horizonFoliageTriangles:leaf.horizonFoliageTriangles+full.leafTriangles,horizonFoliageBatches:leaf.horizonFoliageBatches+full.leafBatches,horizonFullTreeTriangles:full.woodTriangles+full.leafTriangles,horizonFullTrees:full.trees,horizonFullTreeModels:full.models,horizonBiomeVegetation:naturalVegetation.stats(),horizonBiomeVegetationTriangles:veg.triangles,horizonForestModelBytes:veg.modelBytes,horizonForestIdleModelBytes:veg.idleModelBytes,horizonForestModelEvictions:veg.modelEvictions,horizonForestInstanceBytes:veg.instanceBytes,horizonPackedVoxelSectors:veg.packedVoxelSectors||0,horizonPackedVoxelFaces:veg.packedVoxelFaces||0,horizonPackedVoxelBytes:veg.packedVoxelBytes||0,horizonPackedVoxelWorkerMs:veg.packedVoxelWorkerMs||0,horizonPackedVoxelWorkerCancels:veg.packedVoxelWorkerCancels||0,horizonPackedVoxelDeferredGroups:veg.packedVoxelDeferredGroups||0,horizonPackedVoxelDeferredFaces:veg.packedVoxelDeferredFaces||0,horizonPackedVoxelDeferredBytes:veg.packedVoxelDeferredBytes||0,horizonPackedVoxelStageSectors:veg.packedVoxelStageSectors||0,horizonPackedVoxelStagePending:veg.packedVoxelStagePending||0,horizonPackedVoxelOccludedSectors:veg.packedVoxelOccludedSectors||0,horizonPackedVoxelOccludedTriangles:veg.packedVoxelOccludedTriangles||0,horizonPackedVoxelMaterialized:veg.packedVoxelMaterialized||0,horizonPackedVoxelFrustumGroups:veg.packedVoxelFrustumGroups||0,horizonPackedVoxelFrustumTriangles:veg.packedVoxelFrustumTriangles||0,horizonPackedInputSlices:veg.packedInputSlices||0,horizonPackedInputSliceMs:veg.packedInputSliceMs||0,horizonPackedInputDiscards:veg.packedInputDiscards||0,horizonPackedInputPending:veg.packedInputPending||0,horizonPackedInputExactReuses:veg.packedInputExactReuses||0,horizonPackedInputJournalHits:packedInputJournalHits,horizonPackedBackfaceTriangles:veg.packedBackfaceTriangles||0,horizonPackedMirrorBackfaceTriangles:veg.packedMirrorBackfaceTriangles||0,horizonVegetationBatchReuses:veg.batchReuses,horizonVegetationBatchBuilds:veg.batchBuilds,horizonVegetationInstanceWrites:veg.instanceWrites,horizonVegetationPlanSlices:veg.planSlices,horizonVegetationPlanCommits:veg.planCommits,horizonVegetationPlanFallbacks:veg.planFallbacks,horizonVegetationPlanDiscards:veg.planDiscards,horizonVegetationPlanPending:Number(veg.planPending),horizonVegetationPlanLastSliceMs:veg.planFrameMs,horizonForestClusterBatches:veg.clusterBatches,horizonForestResidentTriangles:veg.residentTriangles,horizonForestCameraTriangles:veg.cameraTriangles,horizonForestCameraCalls:veg.cameraCalls,horizonForestFullTriangles:veg.fullTriangles,horizonForestVisibleClusters:veg.visibleClusters,horizonForestAdaptiveSwitches:veg.adaptiveSwitches}},dispose(){clear();surfaces.dispose();naturalVegetation.dispose();foliage.dispose();scene.remove(group);material.dispose();for(const g of Object.values(geometries))g.dispose();for(const g of wallGeometries.values())g.dispose();state=null}};
}
