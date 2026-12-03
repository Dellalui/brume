import * as T from './vendor/three.module.min.js';
import {geometryBufferBytes} from './voxel-memory.mjs';
import {installVoxelDirectionalDraw} from './voxel-face-culling.mjs';
import {createPackedVoxelLayer} from './voxel-sector-renderer.mjs';
import {farVoxelDetail} from './voxel-sector-meshing.mjs';
import {advancePlan} from './cooperative-plan.mjs';
import {applyVoxelFoliage,createVoxelFoliageShadows} from './voxel-foliage-texture.mjs';
import {normalizeForestLOD,normalizeForestClusters} from './render-detail.mjs';
import {forestClusterSize,forestClusterAddress,FOREST_CLUSTER_LEVELS,forestClusterLOD,projectedForestHeight,forestDrawTriangles,retainInstanceSlots} from './forest-clusters.mjs';
import {BIOMES} from './terrain-biomes.mjs';
import {hashSeed} from './terrain-generator.mjs';
import {structuralBuildRevision} from './stream-revisions.mjs';
import {splitTreeRoots} from './tree-roots.mjs';
import {treeTypeConfig,treeVariant} from './tree-types.mjs';
import {unifiedTreeGeometry,validTreeGraph} from './unified-trees.mjs';
import {naturalBlockTreeGeometry,naturalBlockTreeTransform,usesBlockTrees,treeLeafMaterialKind} from './voxel-tree.mjs';
import {treeFoliage,foliageGeometry,foliageMaterial} from './tree-foliage.mjs';
import {canopyImpostorGeometry,canopyMaterial} from './canopy-impostor.mjs';
export const FOREST_GRID=6;
export const HORIZON_FOREST_SITE_LIMIT=12000;
const GRID=FOREST_GRID;
function hash(x,y,seed,salt=0){let h=Math.imul(x^seed,0x45d9f3b)^Math.imul(y+salt,0x119de1f3);h=Math.imul(h^(h>>>16),0x45d9f3b);return (h^(h>>>16))>>>0}
// Stable sites are independent of render resolution and camera orientation.
// A claimed cell remains claimed after deletion, damage or moving its tree.
export const forestChunkKey=(x,y)=>Math.floor(x/16)+','+Math.floor(y/16);
export const forestCellKey=(x,y)=>Math.floor(x)+','+Math.floor(y);
export const isNaturalTreeKind=kind=>['conifer','deciduous','tropical','savanna'].includes(kind);
// Reduce natural tree density, not the grid spacing or seed: survivors
// retain their exact position, species and scale in near and far layers.
export const NATURAL_TREE_DENSITY_FACTOR=.425;
export const vegetationSiteProbability=(biome,vegetation)=>biome.density*vegetation/100*(isNaturalTreeKind(biome.vegetation)?NATURAL_TREE_DENSITY_FACTOR:1);
export function forestSiteClaimed(map,x,y){
 const claims=map.naturalForest?.[forestChunkKey(x,y)];
 return claims===true||Array.isArray(claims)&&claims.includes(forestCellKey(x,y));
}
const forestSeeds=new WeakMap();
export function forestGridSite(g,i,j){
 let seed=forestSeeds.get(g);if(seed===undefined){seed=hashSeed(g.seed);forestSeeds.set(g,seed)}
 return {x:i*GRID+hash(i,j,seed,17)%GRID+.5,y:j*GRID+hash(i,j,seed,39)%GRID+.5,roll:hash(i,j,seed,73)/4294967296,size:.78+.55*(hash(i,j,seed,109)/4294967296),angle:hash(i,j,seed,127)/4294967296*Math.PI*2};
}
export function forestFoliageLOD(distance,previous='high',site=''){
 const levels=['high','low','forest-far','forest-distant'],bounds=[22,46,80];
 // Offset each tree's thresholds in world space, not by frame or direction.
 // The same ring of trees no longer demands a simultaneous LOD rebuild.
 let seed=0;for(const ch of String(site))seed=Math.imul(seed^ch.charCodeAt(0),16777619);
 const offset=site?((seed>>>0)%801)/100-4:0,hysteresis=6;
 let i=Math.max(0,levels.indexOf(previous));
 while(i<3&&distance>bounds[i]+offset+hysteresis)i++;
 while(i>0&&distance<bounds[i-1]+offset-hysteresis)i--;
 return levels[i];
}
// Fixed world-space sites. Exact terrain and coarse LOD share the same
// candidate coordinates; use the displayed ground height to avoid floating
// vegetation over a coarse voxel. No objects or voxel columns are saved.
// Candidate geometry depends only on the procedural terrain. Generate it in
// the terrain worker; apply live edits, claims and object occupancy on the
// renderer side, including changes made while a worker request is in flight.
export function biomeVegetationCandidates(map,rects,origin,radius=320,horizon=false){
 const iterator=biomeVegetationCandidateSlices(map,rects,origin,radius,horizon);let next;
 do{next=iterator.next()}while(!next.done);return next.value;
}
function* biomeVegetationCandidateSlices(map,rects,origin,radius,horizon,gridSites=new Map()){
 const g=map.terrainGenerator;if(g?.version!==5||!(g.vegetation>0)||g.debug?.trees===false&&g.debug?.vegetation===false)return [];
 const sites=[],seed=hashSeed(g.seed),x0=origin.x-radius,x1=origin.x+radius,y0=origin.y-radius,y1=origin.y+radius;
 const at=(i,j)=>{const k=i+','+j;let s=gridSites.get(k);if(!s){s=forestGridSite(g,i,j);gridSites.set(k,s)}return s};
 let step=0;
 for(const r of rects){
  if(++step%128===0)yield;
  const biome=BIOMES[r.biome];if(!biome?.density||Number.isFinite(r.water)||r.x>=x1||r.x+r.w<=x0||r.y>=y1||r.y+r.d<=y0)continue;
  if((isNaturalTreeKind(biome.vegetation)?g.debug?.trees:g.debug?.vegetation)===false)continue;
  const probability=vegetationSiteProbability(biome,g.vegetation);
  for(let j=Math.floor(Math.max(y0,r.y)/GRID);j<=Math.floor(Math.min(y1,r.y+r.d-.001)/GRID);j++)for(let i=Math.floor(Math.max(x0,r.x)/GRID);i<=Math.floor(Math.min(x1,r.x+r.w-.001)/GRID);i++){
   const site=at(i,j),{x,y}=site;
   const dist=Math.hypot(x-origin.x,y-origin.y);
   if(x<r.x||x>=r.x+r.w||y<r.y||y>=r.y+r.d||(horizon?Math.max(Math.abs(x-origin.x),Math.abs(y-origin.y)):dist)>radius||site.roll>=probability)continue;
   // Keep true density through the ordinary 32-chunk horizon. Only at
   // extreme ranges sample the same world-fixed sites; compensate a little
   // in dense forest, never in a meadow, savanna or desert.
   const retain=!usesBlockTrees(map)&&horizon&&dist>640?(640/dist)**2:1;
   if(retain<1&&hash(i,j,seed,211)/4294967296>retain)continue;
   const s={x,y,z:r.height,kind:biome.vegetation,biome:r.biome,size:site.size,angle:site.angle};
   if(retain<1&&isNaturalTreeKind(s.kind)&&biome.density>=.30)s.coverageScale=Math.min(1.25,1/Math.sqrt(retain));
   sites.push(s);
  }
 }
 return !usesBlockTrees(map)&&horizon&&sites.length>HORIZON_FOREST_SITE_LIMIT*2?sampleForestPatches(sites,origin,HORIZON_FOREST_SITE_LIMIT*2):sites;
}
// The flattened near window is immutable but gets a fresh identity on
// every excavation. Retain the source descriptors (also immutable) so
// a single changed chunk does not resample every unchanged chunk.
// Only registered renderer-owned arrays use this optimization.
const nearCandidateSources=new WeakMap();
export function registerNearVegetationChunks(rects,entries,region){
 const chunks=entries.filter(([id,e])=>e&&(!region?.terrainView||region.terrainView.chunks.has(id))).map(([,e])=>e);
 nearCandidateSources.set(rects,chunks);return Object.freeze(rects);
}
export function createNearVegetationCandidateCache(){
 const memo=new WeakMap();let builds=0,hits=0;
 function* steps(map,rects,origin,radius){
  const chunks=nearCandidateSources.get(rects);
  if(!chunks)return yield* biomeVegetationCandidateSlices(map,rects,origin,radius,false);
  const stamp=JSON.stringify([map.terrainGenerator,origin.x,origin.y,radius]),sites=[],gridSites=new Map();let visited=0;
  for(const entry of chunks){
   let entries=memo.get(entry);if(!entries)memo.set(entry,entries=new Map());
   let part=entries.get(stamp);
   if(part){hits++;entries.delete(stamp);entries.set(stamp,part);}
   else{
    part=yield* biomeVegetationCandidateSlices(map,entry.rects,origin,radius,false,gridSites);
    entries.set(stamp,part);while(entries.size>2)entries.delete(entries.keys().next().value);
    builds++;yield;
   }
   for(const site of part)sites.push(site);
   if(++visited%8===0)yield;
  }
  return sites;
 }
 return {steps,stats:()=>({packedInputCandidateChunkBuilds:builds,packedInputCandidateChunkHits:hits})};
}
// Immutable terrain-worker candidates: invalidate only actual blocked sites.
export function createVegetationDependencyKey(){
 const indices=new WeakMap();let checks=0,hits=0;
 const keyFor=(map,terrainKey,candidates,origin,radius)=>{
  if(!Array.isArray(candidates))return terrainKey+'|'+structuralBuildRevision(map)+'|'+(map.blockRevision||0);
  let index=indices.get(candidates);
  if(!index){
   const cells=new Set(),grid=new Map();
   for(const s of candidates){const cell=forestCellKey(s.x,s.y),g=Math.floor(s.x/GRID)+','+Math.floor(s.y/GRID);cells.add(cell);if(!grid.has(g))grid.set(g,new Set());grid.get(g).add(cell);}
   index={cells,grid,last:null};indices.set(candidates,index);
  }
  const stamp=JSON.stringify([structuralBuildRevision(map),map.blockRevision||0,origin.x,origin.y,radius,terrainKey]),old=index.last;
  if(old?.map===map&&old.stamp===stamp&&old.objects===map.objects&&old.ground===map.ground&&old.floor===map.floor&&old.blocks===map.blocks)return old.key;
  checks++;
  const blocked=new Set(),x0=origin.x-radius,x1=origin.x+radius,y0=origin.y-radius,y1=origin.y+radius;
  for(const o of map.objects||[]){
   if(!['block','tree','build_door','stairs','wall'].includes(o.type)||o.naturalTreeSite)continue;
   const a=Math.max(x0,o.x),b=Math.min(x1,o.x+(o.w||1)),c=Math.max(y0,o.y),d=Math.min(y1,o.y+(o.d||1));if(b<=a||d<=c)continue;
   for(let j=Math.floor(c/GRID);j<=Math.floor(d/GRID);j++)for(let i=Math.floor(a/GRID);i<=Math.floor(b/GRID);i++)for(const cell of index.grid.get(i+','+j)||[])blocked.add(cell);
  }
  // Query only cells that could suppress a candidate, not the entire
  // sparse world on each build revision. Preserve own-key semantics.
  for(const k of index.cells)if(Object.hasOwn(map.ground||{},k)&&map.ground[k]!==undefined||Object.hasOwn(map.floor||{},k)&&!!map.floor[k]||Object.hasOwn(map.blocks||{},k)&&!!map.blocks[k])blocked.add(k);
  const key=terrainKey+'|blocked:'+JSON.stringify([...blocked].sort());
  if(old?.map===map&&old.key===key)hits++;
  index.last={map,stamp,key,objects:map.objects,ground:map.ground,floor:map.floor,blocks:map.blocks};return key;
 };
 keyFor.stats=()=>({vegetationDependencyChecks:checks,vegetationDependencyHits:hits});return keyFor;
}
export function filterBiomeVegetationSites(map,candidates,origin,radius=320,maxSites=3000,horizon=false){
 const iterator=filterVegetationSlices(map,candidates,origin,radius,maxSites,horizon);let next;
 do{next=iterator.next()}while(!next.done);return next.value;
}
function* filterVegetationSlices(map,candidates,origin,radius,maxSites,horizon,claimedSites=null){
 const x0=origin.x-radius,x1=origin.x+radius,y0=origin.y-radius,y1=origin.y+radius,occupied=new Set();
 let step=0;
 for(const o of map.objects||[]){
  if(++step%128===0)yield;
  if(!['block','tree','build_door','stairs','wall'].includes(o.type)||o.naturalTreeSite)continue;
  const a=Math.max(x0,o.x),b=Math.min(x1,o.x+(o.w||1)),c=Math.max(y0,o.y),d=Math.min(y1,o.y+(o.d||1));if(b<=a||d<=c)continue;
  for(let j=Math.floor(c/GRID);j<=Math.floor(d/GRID);j++)for(let i=Math.floor(a/GRID);i<=Math.floor(b/GRID);i++)occupied.add(i+','+j);
 }
 const sites=[];
 for(const s of candidates){
  if(++step%256===0)yield;
  const {x,y}=s,k=Math.floor(x)+','+Math.floor(y);
  if(occupied.has(Math.floor(x/GRID)+','+Math.floor(y/GRID))||map.ground?.[k]!==undefined||map.floor?.[k]||map.blocks?.[k])continue;
  if(isNaturalTreeKind(s.kind)&&forestSiteClaimed(map,x,y)){claimedSites?.push(s);continue;}
  sites.push(s);
 }
 if(usesBlockTrees(map)||sites.length<=maxSites)return sites;
 if(!horizon)return sortSites(sites,origin).slice(0,maxSites);
 return sampleForestPatches(sites,origin,maxSites);
}
const coverageOrder=s=>hash(Math.floor(s.x),Math.floor(s.y),0x7d4b13,401);
// Stable 48-unit world patches, independent of camera rotation. A patch
// receives its share of the total canopy budget, proportional to the actual
// vegetation in it. No nearest-first ring, no synthetic trees in clearings.
export function sampleForestPatches(sites,origin,maxSites){
 if(sites.length<=maxSites)return sites;
 const close=[],rest=[];for(const s of sites)(Math.hypot(s.x-origin.x,s.y-origin.y)<=180?close:rest).push(s);
 const near=sortSites(close,origin).slice(0,Math.floor(maxSites*.45));
 rest.push(...sortSites(close,origin).slice(near.length));
 const available=maxSites-near.length,patches=new Map();
 for(const s of rest){
  const px=Math.floor(s.x/48),py=Math.floor(s.y/48),key=px+','+py;
  let p=patches.get(key);if(!p){p={order:hash(px,py,0x42a61f,82),sites:[],quota:0};patches.set(key,p);}
  p.sites.push(s);
 }
 const cells=[...patches.values()].sort((a,b)=>a.order-b.order);
 const baseline=Math.min(available,cells.length);
 for(let i=0;i<baseline;i++)cells[i].quota=1;
 const remaining=available-baseline,unallocated=Math.max(1,rest.length-baseline);
 let used=baseline;
 for(const p of cells){
  const exact=remaining*(p.sites.length-p.quota)/unallocated,n=Math.min(p.sites.length-p.quota,Math.floor(exact));
  p.quota+=n;used+=n;p.remainder=exact-n;
 }
 cells.sort((a,b)=>b.remainder-a.remainder||a.order-b.order);
 for(const p of cells){if(used>=available)break;if(p.quota<p.sites.length){p.quota++;used++;}}
 for(const p of cells){
  if(!p.quota)continue;
  p.sites.sort((a,b)=>coverageOrder(a)-coverageOrder(b)||a.x-b.x||a.y-b.y);
  const scale=Math.sqrt(p.sites.length/p.quota);
  for(const site of p.sites.slice(0,p.quota)){
   // The sample remains anchored at a real tree site. Only widen dense
   // distant crowns modestly, rather than carpeting rivers and cliffs.
   const s=isNaturalTreeKind(site.kind)&&BIOMES[site.biome]?.density>=.30&&Math.hypot(site.x-origin.x,site.y-origin.y)>220?{...site,coverageScale:Math.min(1.25,(site.coverageScale||1)*scale)}:site;
   near.push(s);
  }
 }
 return near;
}
export function horizonForestTier(site,origin,quality='normal',dist=Math.hypot(site.x-origin.x,site.y-origin.y),offset=coverageOrder(site)/4294967296){
 // Stagger transitions by a stable world hash, not a hard circular border.
 const factor=quality==='high'?1.5:1;return dist<(185+65*offset)*factor?'far':dist<(325+125*offset)*factor?'distant':dist<(520+150*offset)*factor?'silhouette':'horizon';
}
export function biomeVegetationSites(map,rects,origin,radius=320,maxSites=3000,horizon=false){
 return filterBiomeVegetationSites(map,biomeVegetationCandidates(map,rects,origin,radius,horizon),origin,radius,maxSites,horizon);
}
// Use the same species and growth grammar as the tree workshop. These
// profiles are chosen by biome; no generated site stores a separate graph.
const speciesByKind=Object.freeze({
 conifer:['fir','spruce','scots-pine','larch'],
 deciduous:['oak','beech','birch','maple','chestnut'],
 tropical:['chestnut','linden','willow'],
 savanna:['olive','cypress'],
 shrub:['young','olive']
});
const speciesByBiome=Object.freeze({
 taiga:['spruce','scots-pine'],boreal_forest:['fir','spruce','larch'],
 alpine_forest:['larch','fir'],temperate_rainforest:['beech','chestnut','linden'],
 mangrove:['willow','olive'],tropical_rainforest:['chestnut','linden'],
 tropical_seasonal:['chestnut','willow'],savanna:['olive'],
 dunes:['young'],badlands:['olive'],tundra:['young']
});
const sortSites=(sites,origin)=>sites.map(s=>({s,d:Math.hypot(s.x-origin.x,s.y-origin.y)})).sort((a,b)=>a.d-b.d||a.s.x-b.s.x||a.s.y-b.s.y).map(e=>e.s);
const recipeConfigs=new Map();
export function biomeTreeRecipe(site){
 const pool=speciesByBiome[site.biome]||speciesByKind[site.kind];
 if(!pool)return null;
 const x=Math.floor(site.x),y=Math.floor(site.y),h=hash(x,y,0x3b3154d9,21);
 const species=pool[h%pool.length],variant=hash(x,y,0x193a754d,91)%2;
 // All sites of a species/variant share a model. Per-site yaw and size are
 // already deterministic, so a forest is varied without thousands of meshes.
 const tropical=site.kind==='tropical',savanna=site.kind==='savanna',shrub=site.kind==='shrub';
 const style=tropical?'tropical':savanna?'savanna':shrub?'shrub':'native';
 const configKey=style+':'+species;let config=recipeConfigs.get(configKey);
 if(!config){config=treeTypeConfig({key:species,variation:14,...(tropical?{foliageDensity:.92,foliageSize:1.3,foliageColor:'#397c42'}:savanna?{foliageStyle:'light',foliageDensity:.58,foliageSize:1.16}:shrub?{foliageDensity:.64}:{}),foliageShadow:'simple'});recipeConfigs.set(configKey,config)}
 return {key:style+':'+species+':'+variant,config:{...config},variant,scale:site.size*(shrub?.26:savanna?.8:tropical?1.12:1)};
}
// Keep trunk and largest branches of the real graph, including ancestors.
// Only distant wood uses this reduced graph; close wood uses the full mesh.
export function distantTreeGraph(graph,limit=24){
 if(graph.length<=limit)return graph;
 const keep=new Set([0]),order=graph.map((n,i)=>({i,r:n[3]})).slice(1).sort((a,b)=>b.r-a.r||a.i-b.i);
 for(const {i}of order){
  const path=[];let n=i;while(n>=0&&!keep.has(n)){path.push(n);n=graph[n][4]}
  if(keep.size+path.length>limit)continue;
  for(const j of path)keep.add(j);
  if(keep.size>=limit)break;
 }
 if(keep.size<2)return graph;
 const ids=[...keep].sort((a,b)=>a-b),remap=new Map(ids.map((i,j)=>[i,j]));
 const reduced=ids.map(i=>{const n=graph[i].slice();n[4]=i===0?-1:remap.get(n[4]);return n});
 return validTreeGraph(reduced)?reduced:graph;
}
export const BIOME_TREE_TRIANGLE_BUDGET=Object.freeze({near:600000,far:650000});
const LEVELS=['high','low','far','distant','silhouette','horizon'];
const triangles=g=>!g?0:g.index?g.index.count/3:g.attributes.position.count/3;
function createLegacyBiomeVegetation(parent,setupMaterial=null){
 let meshes=[],key=null,previousMap=null,count=0,triangleCount=0,claimRevision=-1,staged=null,planSlices=0,planCommits=0,planFallbacks=0,planDiscards=0,planFrameMs=0,planResumes=0,planResolveMs=0,planPublishMs=0;
 const candidateChunks=createNearVegetationCandidateCache();
 const models=new Map(),woodMaterials=new Map(),leafMaterials=new Map(),treeBatches=new Map();
 const IDLE_MODEL_BYTES=8*1024*1024,IDLE_MODEL_COUNT=64;let modelEvictions=0,modelBytes=0,idleModelBytes=0;
 function trimModels(){
  if(staged)return;
  const pinned=new Set();for(const batch of treeBatches.values()){pinned.add(batch.template.recipe.key);for(const t of batch.variants||[])pinned.add(t.recipe.key);}
  const measure=e=>{const seen=new Set();let n=0;for(const t of e.levels.values())n+=geometryBufferBytes(t.wood,seen)+geometryBufferBytes(t.leaves,seen);return n;};
  const idle=[];modelBytes=idleModelBytes=0;for(const [k,e]of models){const bytes=measure(e);modelBytes+=bytes;if(!pinned.has(k)){idle.push([k,e,bytes]);idleModelBytes+=bytes;}}
  while(idle.length&&(idle.length>IDLE_MODEL_COUNT||idleModelBytes>IDLE_MODEL_BYTES)){const [k,e,bytes]=idle.shift();for(const t of e.levels.values()){t.wood?.dispose();t.leaves.dispose();}models.delete(k);modelEvictions++;modelBytes-=bytes;idleModelBytes-=bytes;}
 }
 let batchReuses=0,batchBuilds=0,instanceWrites=0,adaptive=false,adaptiveTriangles=null,adaptiveSwitches=0,clusterMode='off',activeCamera=null;
 const frameStats={residentTriangles:0,cameraTriangles:0,cameraCalls:0,fullTriangles:0,visibleClusters:0};
 const frustum=new T.Frustum(),projection=new T.Matrix4(),sphere=new T.Sphere(),viewCenter=new T.Vector3();
 function countCameraDraw(renderer,scene,camera,geometry,material,group){if(camera!==activeCamera)return;frameStats.cameraTriangles+=forestDrawTriangles(this,geometry,group);frameStats.cameraCalls++;}
 // Only non-tree plants use simple stems. No geometric crown or cone.
 const simpleGeometries={stem:new T.CylinderGeometry(.38,.5,1,5),cactus:new T.BoxGeometry(1,1,1)};
 const simpleMaterial=new T.MeshStandardMaterial({roughness:1,color:0xffffff});setupMaterial?.(simpleMaterial);
 function woodMaterialsFor(kind){
  if(!woodMaterials.has(kind)){
   const materials=['side','top'].map(face=>{
    const m=new T.MeshStandardMaterial({roughness:.92,color:setupMaterial?'#ffffff':kind==='birchwood'?'#b5a69a':'#76563c'});
    setupMaterial?.(m,{kind,face,projection:'uv'});return m;
   });
   woodMaterials.set(kind,materials);
  }
  return woodMaterials.get(kind);
 }
 function leavesFor(config,impostor=false){
  const key=JSON.stringify([config.key,config.foliageStyle,config.foliageColor,impostor]);
  if(!leafMaterials.has(key)){
   const color=impostor?canopyMaterial(T,config):foliageMaterial(T,config);setupMaterial?.(color);
   const depth=new T.MeshDepthMaterial({map:color.map,alphaTest:color.alphaTest,side:T.DoubleSide,depthPacking:T.RGBADepthPacking});
   const distance=new T.MeshDistanceMaterial({map:color.map,alphaTest:color.alphaTest,side:T.DoubleSide});
   leafMaterials.set(key,{color,depth,distance});
  }
  return leafMaterials.get(key);
 }
 function model(recipe,level){
  if(recipe.blocks)level='max';
  let entry=models.get(recipe.key);
  if(!entry){
   const variant=treeVariant(recipe.config,recipe.variant);
   const tree={type:'tree',treeGraph:variant.graph,treeConfig:recipe.config,treeVariantSeed:variant.seed};
   entry={tree,clusters:treeFoliage(tree),levels:new Map()};models.set(recipe.key,entry);
  }
  models.delete(recipe.key);models.set(recipe.key,entry);
  if(entry.levels.has(level))return entry.levels.get(level);
  const {tree,clusters}=entry,config=tree.treeConfig,impostor=level==='silhouette'||level==='horizon'||level==='extreme',far=level==='far'||level==='distant';
  if(recipe.blocks){
   const {wood,leaves}=naturalBlockTreeGeometry(T,tree.treeGraph,clusters,config,tree.treeVariantSeed,recipe.blockScale),kind=treeLeafMaterialKind(config),key='block:'+kind;
   if(!leafMaterials.has(key)){const color=new T.MeshStandardMaterial({color:config.foliageColor,roughness:1});setupMaterial?.(color,{kind,face:'side',projection:'box'});applyVoxelFoliage(T,color);const {depth,distance}=createVoxelFoliageShadows(T);leafMaterials.set(key,{color,depth,distance});}
   const result={key:recipe.key+':blocks',level,recipe,wood,leaves,woodMaterials:woodMaterialsFor(config.material)[0],leaf:leafMaterials.get(key),triangles:triangles(wood)+triangles(leaves)};entry.levels.set(level,result);return result;
  }
  let wood=null;
  if(impostor){
   // Retain a thin grounded trunk even at the last tier. This avoids
   // a second abrupt silhouette change and floating crowns on slopes.
   const root=tree.treeGraph[0],top=clusters.length?Math.max(.4,Math.min(...clusters.map(c=>c.z-c.rz))+.8):Math.max(.4,...tree.treeGraph.map(n=>n[2]));
   wood=new T.CylinderGeometry(Math.max(.04,root[3]*.38),Math.max(.06,root[3]),top,4,1,true);
   wood.translate(root[0],top/2,root[1]);
  }else{
   const crown=level==='max'?tree.treeGraph:splitTreeRoots(tree.treeGraph).graph,graph=far?distantTreeGraph(crown,level==='far'?26:14):crown;
   wood=unifiedTreeGeometry(T,graph,level==='high'||level==='max'?'high':'low');
  }
  const leaves=impostor?canopyImpostorGeometry(T,clusters,config,level==='extreme'?2:level==='horizon'?4:8):foliageGeometry(T,clusters,config,far?(level==='far'?'forest-far':'forest-distant'):level==='max'?'high':level);
  const result={key:recipe.key+':'+level,level,recipe,wood,leaves,woodMaterials:wood?woodMaterialsFor(config.material):null,leaf:leavesFor(config,impostor),triangles:triangles(wood)+triangles(leaves)};
  entry.levels.set(level,result);return result;
 }
 // A cold template can be expensive. Never build several such templates
 // in one cooperative slice; the synchronous fallback still drains them.
 function* plannedModel(recipe,level){
  const cached=models.get(recipe.key)?.levels.has(recipe.blocks?'max':level);
  if(!cached)yield;
  const result=model(recipe,level);
  if(!cached)yield;
  return result;
 }
 function clear(keepModels=false){const hadWork=meshes.length>0||!!staged||previousMap!==null;cancelPreparation();for(const mesh of meshes){parent.remove(mesh);mesh.dispose()}meshes=[];treeBatches.clear();key=null;previousMap=null;count=0;triangleCount=0;claimRevision=-1;adaptiveTriangles=null;activeCamera=null;for(const k in frameStats)frameStats[k]=0;if(!keepModels&&hadWork)trimModels()}
 function planSettings(quality,clusters,horizon,signature,map){
  if(usesBlockTrees(map))return {quality:'blocks',clusterMode:horizon?'128':'64',adaptive:false,signature:signature+'|block-trees:fixed|'+(horizon?'128':'64')};
  quality=normalizeForestLOD(quality===true?'extreme':quality);
  if(!horizon&&quality!=='max')quality='normal';
  const clusterMode=horizon?normalizeForestClusters(clusters):'off';
  return {quality,clusterMode,adaptive:clusterMode==='adaptive',signature:signature+'|forest:'+quality+'|clusters:'+clusterMode};
 }
 // Only shared immutable model templates are created during preparation.
 // All live mesh references and counters remain unchanged until commit.
 function* planForest(map,rects,origin,radius,maxSites,casts,candidates,horizon,settings){
  const {quality,clusterMode,adaptive}=settings,blocks=quality==='blocks',extreme=quality==='extreme',full=quality==='max'||adaptive,fixed=blocks||extreme||quality==='low'||full;
  const revision=map.forestRevision||0;let count=0,triangleCount=0;
  const source=candidates??(horizon?(yield* biomeVegetationCandidateSlices(map,rects,origin,radius,true)):(yield* candidateChunks.steps(map,rects,origin,radius)));
  const claimedSites=[],filtered=yield* filterVegetationSlices(map,source,origin,radius,maxSites,horizon,claimedSites);
  yield;const sites=sortSites(filtered,origin);
  const budget=blocks||full?Infinity:(casts?BIOME_TREE_TRIANGLE_BUDGET.near:BIOME_TREE_TRIANGLE_BUDGET.far)*(quality==='high'?2:1),bins=new Map(),simpleBins=new Map();
  yield;
  function shape(s,kind,x,y,z,w,h,d,color){
   if(!simpleBins.has(kind))simpleBins.set(kind,[]);
   const c=Math.cos(s.angle),si=Math.sin(s.angle);
   simpleBins.get(kind).push({x:s.x+x*c-y*si,y:s.y+x*si+y*c,z:s.z+z,w:w*s.size,h:h*s.size,d:d*s.size,color,angle:s.angle});
  }
  // Reserve the cheapest real-tree LOD for the forest before spending
  // triangles on higher quality. Otherwise a handful of detailed nearby
  // crowns can consume the whole budget and leave a barren ring around them.
  // Leave a guaranteed quality reserve for the first trees around the camera.
  const coverageBudget=Math.floor(budget*(casts?.68:.90)),planned=[];
  let step=0;
  for(const s of sites){
   if(++step%128===0)yield;
   let recipe=biomeTreeRecipe(s);if(recipe&&blocks){const transform=naturalBlockTreeTransform(s,recipe);recipe={...recipe,key:'blocks:'+recipe.key+':'+transform.scale,blocks:true,blockScale:transform.scale,angle:transform.angle,scale:1};}const dist=Math.hypot(s.x-origin.x,s.y-origin.y),k=s.size;
   if(recipe){
    const order=horizon&&!fixed?coverageOrder(s)/4294967296:0,tier=horizon&&!fixed?LEVELS.indexOf(horizonForestTier(s,origin,quality,dist,order)):-1,template=yield* plannedModel(recipe,adaptive?'distant':full?'max':extreme?'extreme':horizon?'horizon':'distant');
    // A maximum 32-triangle grounded tree reserves coverage first.
    // Every site retains its real crown shape even under budget pressure.
    if(triangleCount+template.triangles>coverageBudget)continue;
    triangleCount+=template.triangles;count++;
    planned.push({s,recipe,dist,template,tier,score:dist+(order-.5)*100});
   }else if(s.kind==='cactus'){
    const cost=triangles(simpleGeometries.cactus)*3;if(triangleCount+cost>coverageBudget)continue;triangleCount+=cost;
    count++;shape(s,'cactus',0,0,1.0*k,.42,2,.42,'#6a9251');shape(s,'cactus',.4*k,0,1.05*k,.36,.30,.32,'#759b58');shape(s,'cactus',.58*k,0,1.36*k,.32,.88,.32,'#759b58');
   }else if(s.kind==='reeds'){
    const cost=triangles(simpleGeometries.stem)*3;if(!full&&horizon&&dist>180||triangleCount+cost>coverageBudget)continue;triangleCount+=cost;
    count++;for(let i=-1;i<=1;i++)shape(s,'stem',i*.23*k,0,.48*k,.08,.95,.08,'#809454');
   }
  }
  if(fixed){
   // Diagnostic: all distant trees keep exactly the same cheap geometry,
   // independent of range. No template upgrades or LOD transitions.
  }else if(horizon){
   // Upgrade in successive steps across the whole visible forest rather
   // than spending the entire detail budget on one near-to-far sweep.
   // A stable per-site offset breaks the ring when a pass hits its cap.
   yield;planned.sort((a,b)=>a.score-b.score);yield;
   for(const level of ['silhouette','distant','far']){
    const rank=LEVELS.indexOf(level);
    for(const p of planned){
     if(++step%128===0)yield;
     if(p.tier>rank)continue;
     const candidate=yield* plannedModel(p.recipe,level),extra=candidate.triangles-p.template.triangles;
     if(extra>=0&&triangleCount+extra<=budget){triangleCount+=extra;p.template=candidate;}
    }
   }
  }else{
   planned.sort((a,b)=>a.dist-b.dist);
   for(const p of planned){
    if(++step%128===0)yield;
    const wanted=casts&&p.dist<24?0:casts&&p.dist<60?1:p.dist<160?2:3;
    for(let lod=wanted;lod<3;lod++){
     const candidate=yield* plannedModel(p.recipe,LEVELS[lod]),extra=candidate.triangles-p.template.triangles;
     if(triangleCount+extra<=budget){triangleCount+=extra;p.template=candidate;break;}
    }
   }
  }
  yield;
  for(const p of planned){
   if(++step%128===0)yield;
   const {template,s,recipe}=p;
   const sectorSize=blocks&&horizon&&p.dist>256?256:forestClusterSize(clusterMode,template.level),cell=forestClusterAddress(s.x,s.y,sectorSize),batchKey=clusterMode+'|'+sectorSize+'|'+cell.key+'|'+template.key;
   if(!bins.has(batchKey))bins.set(batchKey,{batchKey,template,anchor:sectorSize?{x:cell.x,y:cell.y}:origin,sites:[]});
   bins.get(batchKey).sites.push({...s,...(blocks?{angle:recipe.angle,z:Math.floor(s.z*2+1e-7)/2}:{}),scale:recipe.scale,widen:horizon&&!full&&!blocks?s.coverageScale||1:1});
  }
  return {bins,simpleBins,count,triangleCount,full,revision,claimedSites};
 }
 function cancelPreparation(){if(staged){planDiscards++;staged=null;}}
 // A paused generator may read map state after yielding. Resume only
 // the exact revision and scope; an edited or replaced map starts fresh.
 const planContext=(map,origin,radius,maxSites,casts,candidates,horizon)=>({map,forestRevision:map.forestRevision||0,blockRevision:map.blockRevision||0,structuralRevision:structuralBuildRevision(map),objects:map.objects,ground:map.ground,floor:map.floor,blocks:map.blocks,claims:map.naturalForest,generator:map.terrainGenerator,candidates,scope:JSON.stringify([origin.x,origin.y,radius,maxSites,casts,horizon])});
 const samePlan=(job,signature,context)=>!!job&&job.key===signature&&Object.keys(context).every(k=>job.context[k]===context[k]);
 // A fully resolved plan owns immutable instance slots. A late promotion
 // can safely mask those slots on commit instead of rebuilding/compacting
 // them. Only monotonic claim additions are allowed: an unclaimed site
 // that was excluded during planning needs a fresh plan (e.g. undo).
 // An unfinished iterator must ALWAYS match the full context above.
 const lateClaimsOnly=(job,signature,context)=>!!job?.result&&job.key===signature&&context.forestRevision>job.context.forestRevision&&
  Object.keys(context).every(k=>k==='forestRevision'||k==='claims'||job.context[k]===context[k])&&
  job.result.claimedSites.every(s=>forestSiteClaimed(context.map,s.x,s.y));
 function prepare(map,rects,origin,radius,maxSites,signature,casts=false,candidates=null,horizon=false,quality='normal',clusters='off',clock=()=>performance.now(),budgetMs=2,maxSlices=8){
  const settings=planSettings(quality,clusters,horizon,signature,map);
  if(previousMap===map&&key===settings.signature)return true;
  const context=planContext(map,origin,radius,maxSites,casts,candidates,horizon);
  if(!samePlan(staged,settings.signature,context)&&!lateClaimsOnly(staged,settings.signature,context)){
   cancelPreparation();staged={map,key:settings.signature,context,iterator:planForest(map,rects,origin,radius,maxSites,casts,candidates,horizon,settings),result:null};
  }
  if(staged.result)return true;
  const start=clock();let slices=0;
  do{
   const next=staged.iterator.next();slices++;planSlices++;
   if(next.done){staged.result=next.value;staged.iterator=null;break;}
  }while(slices<maxSlices&&clock()-start<budgetMs);
  planFrameMs=clock()-start;
  return !!staged.result;
 }
 function rebuild(map,rects,origin,radius,maxSites,signature,casts=false,candidates=null,horizon=false,quality='normal',clusters='off'){
  planResolveMs=planPublishMs=0;
  const settings=planSettings(quality,clusters,horizon,signature,map);signature=settings.signature;
  if(signature===key&&previousMap===map)return syncClaims(map);
  const resolveStart=performance.now(),context=planContext(map,origin,radius,maxSites,casts,candidates,horizon);
  let plan;
  if(samePlan(staged,signature,context)||lateClaimsOnly(staged,signature,context)){
   if(staged.result)plan=staged.result;
   else{
    // Do not discard work already paid for on earlier streaming frames.
    // Finish the remaining slices before the same atomic publication.
    planResumes++;let next;do{next=staged.iterator.next();planSlices++;}while(!next.done);plan=next.value;
   }
   staged=null;planCommits++;
  }else{
   cancelPreparation();planFallbacks++;
   const iterator=planForest(map,rects,origin,radius,maxSites,casts,candidates,horizon,settings);
   let next;do{next=iterator.next()}while(!next.done);plan=next.value;
  }
  planResolveMs=performance.now()-resolveStart;const publishStart=performance.now();
  if(previousMap!==map)clear(true);
  else{
   const retained=new Set([...treeBatches.values()].flatMap(b=>[b.wood,b.foliage]).filter(Boolean));
   for(const m of meshes)if(!retained.has(m)){parent.remove(m);m.dispose();}
   meshes=meshes.filter(m=>retained.has(m));
  }
  clusterMode=settings.clusterMode;adaptive=settings.adaptive;
  key=signature;previousMap=map;claimRevision=plan.revision;adaptiveTriangles=null;
  count=plan.count;triangleCount=plan.triangleCount;
  const {bins,simpleBins,full}=plan,dummy=new T.Object3D(),colors=new Map();
  function publish(mesh,part,shadow=casts){
   mesh.position.set(origin.x,0,origin.y);mesh.receiveShadow=true;mesh.castShadow=shadow;
   mesh.userData.biomeVegetation=true;mesh.userData.biomeVegetationPart=part;mesh.raycast=()=>{};
   mesh.onBeforeRender=countCameraDraw;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
   mesh.computeBoundingSphere();parent.add(mesh);meshes.push(mesh);
  }
  // An instance slot is identified by its world site, not the order in
  // which terrain rectangles arrive. Preserve surviving slots and write
  // only changed transforms. Capacity is fixed after first GPU upload.
  function releaseBatch(b){
   for(const m of [b.wood,b.foliage])if(m){parent.remove(m);m.dispose();}
  }
  const siteKey=s=>s.x+','+s.y;
  const sameSite=(a,b)=>a&&a.x===b.x&&a.y===b.y&&a.z===b.z&&a.angle===b.angle&&a.scale===b.scale&&a.widen===b.widen;
  function reuseTreeBatch(template,source,batchKey,batchOrigin){
   const list=source;
   let batch=treeBatches.get(batchKey),fresh=!batch||batch.capacity<list.length||Math.max(Math.abs(batchOrigin.x-batch.origin.x),Math.abs(batchOrigin.y-batch.origin.y))>Math.max(2048,radius*2);
   if(batch&&batch.capacity>Math.max(8,list.length*2))fresh=true;
   if(fresh){
    if(batch)releaseBatch(batch);
    const capacity=Math.max(1,Math.ceil(list.length*(template.recipe.blocks?1.10:1.25))),wood=template.wood?new T.InstancedMesh(template.wood,template.woodMaterials,capacity):null,foliage=template.leaves.index.count?new T.InstancedMesh(template.leaves,template.leaf.color,capacity):null;
    batch={wood,foliage,capacity,origin:{...batchOrigin},sites:[],casts,template,variants:adaptive?FOREST_CLUSTER_LEVELS.map(level=>model(template.recipe,level)):null};
    treeBatches.set(batchKey,batch);batchBuilds++;
    for(const m of [wood,foliage])if(m)m.instanceMatrix.setUsage(T.DynamicDrawUsage);
   }else batchReuses++;
   const {wood,foliage,origin:anchor}=batch,owner=wood||foliage;
   if(!owner)return;
   const old=batch.sites,hidden=owner.userData.forestHidden||new Set(),next=retainInstanceSlots(old,list,siteKey);
   // Most spatial batches survive unchanged. No transform or metadata
   // publication is required when their sites are exactly the same.
   if(!fresh&&!hidden.size&&old.length===next.length&&next.every((s,i)=>sameSite(old[i],s)&&old[i].kind===s.kind&&old[i].biome===s.biome))return;
   let first=Infinity,last=-1;
   for(let i=0;i<next.length;i++){
    const site=next[i];if(!fresh&&!hidden.has(i)&&sameSite(old[i],site))continue;
    dummy.position.set(site.x-anchor.x,site.z,site.y-anchor.y);dummy.scale.setScalar(site.scale);dummy.rotation.set(0,-site.angle,0);dummy.updateMatrix();
    wood?.setMatrixAt(i,dummy.matrix);
    if(foliage){dummy.scale.set(site.scale*site.widen,site.scale,site.scale*site.widen);dummy.updateMatrix();foliage.setMatrixAt(i,dummy.matrix);}
    first=Math.min(first,i);last=i;instanceWrites++;
   }
   owner.userData.forestSites=next;owner.userData.forestHidden=new Set();owner.userData.forestPair=wood?foliage:null;
   for(const [m,part]of [[wood,'wood'],[foliage,'foliage']])if(m){
    m.count=next.length;
    if(last>=0){m.instanceMatrix.addUpdateRange?.(first*16,(last-first+1)*16);m.instanceMatrix.needsUpdate=true;}
    if(fresh){
     m.position.set(anchor.x,0,anchor.y);m.receiveShadow=true;m.castShadow=casts;m.userData.biomeVegetation=true;m.userData.biomeVegetationPart=part;m.userData.biomeVegetationLOD=template.level;m.userData.forestCluster=batchKey;m.userData.voxelForest=!!template.recipe.blocks;m.raycast=()=>{};m.onBeforeRender=countCameraDraw;if(template.recipe.blocks)installVoxelDirectionalDraw(m);
     if(part==='foliage'){m.customDepthMaterial=template.leaf.depth;m.customDistanceMaterial=template.leaf.distance;}
     parent.add(m);meshes.push(m);
    }
    if(!adaptive&&(fresh||last>=0||old.length!==next.length))m.computeBoundingSphere();
   }
   if(adaptive&&(fresh||last>=0||old.length!==next.length)){
    // Bounds enclose ALL representations, so selecting a coarser mesh
    // cannot change the culling decision or hide a visible tree.
    let reach=0,height=0,maxScale=0;
    for(const t of batch.variants)for(const g of [t.wood,t.leaves])if(g?.attributes.position.count){
     if(!g.boundingSphere)g.computeBoundingSphere();if(!g.boundingBox)g.computeBoundingBox();
     reach=Math.max(reach,g.boundingSphere.center.length()+g.boundingSphere.radius);
     height=Math.max(height,g.boundingBox.max.y-g.boundingBox.min.y);
    }
    const bounds=new T.Box3(),point=new T.Vector3();
    for(const site of next){const r=reach*site.scale;maxScale=Math.max(maxScale,site.scale);
     bounds.expandByPoint(point.set(site.x-anchor.x-r,site.z-r,site.y-anchor.y-r));
     bounds.expandByPoint(point.set(site.x-anchor.x+r,site.z+r,site.y-anchor.y+r));
    }
    batch.bounds=bounds.getBoundingSphere(new T.Sphere());batch.height=height*maxScale;
    for(const mesh of [wood,foliage])if(mesh)mesh.boundingSphere=batch.bounds.clone();
   }
   batch.sites=next;
  }
  // Near and far layers use the same persistent site slots. Near quality
  // and per-site scale stay unchanged; only the backing mesh lifetime differs.
  for(const [k,b]of treeBatches)if(!bins.has(k)||b.casts!==casts){releaseBatch(b);treeBatches.delete(k);}
  for(const {template,sites:list,batchKey,anchor}of bins.values())reuseTreeBatch(template,list,batchKey,anchor);
  meshes=meshes.filter(m=>m.parent===parent);
  for(const [kind,list]of simpleBins){
   const mesh=new T.InstancedMesh(simpleGeometries[kind],simpleMaterial,list.length);
   for(let i=0;i<list.length;i++){const s=list[i];dummy.position.set(s.x-origin.x,s.z,s.y-origin.y);dummy.scale.set(s.w,s.h,s.d);dummy.rotation.set(0,-s.angle,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);if(!colors.has(s.color))colors.set(s.color,new T.Color(s.color));mesh.setColorAt(i,colors.get(s.color))}
   publish(mesh,kind);
  }
  // Claims can be added while an incoming region is prepared. Never
  // publish a procedural duplicate of a tree promoted in the meantime.
  syncClaims(map);trimModels();planPublishMs=performance.now()-publishStart;
  return true;
 }
 // Hide only the promoted instance, not the entire forest batch. The next
 // spatial rebuild naturally compacts the hidden entries. On undo a new
 // map reference causes a full refresh so restored sites are visible again.
 function syncClaims(map){
  const revision=map.forestRevision||0;if(revision===claimRevision)return false;claimRevision=revision;let changed=false;
  const zero=new T.Matrix4().makeScale(0,0,0);
  if(usesBlockTrees(map)){
   const matrix=new T.Matrix4();
   for(const batch of treeBatches.values()){
    const mesh=batch.wood||batch.foliage,pair=batch.wood?batch.foliage:null,list=batch.sites;if(!mesh||!list.length)continue;
    let write=0;
    for(let read=0;read<list.length;read++){const s=list[read];if(isNaturalTreeKind(s.kind)&&forestSiteClaimed(map,s.x,s.y)){count--;triangleCount=Math.max(0,triangleCount-batch.template.triangles);changed=true;continue;}
     if(write!==read){mesh.getMatrixAt(read,matrix);mesh.setMatrixAt(write,matrix);if(pair){pair.getMatrixAt(read,matrix);pair.setMatrixAt(write,matrix);}list[write]=s;}write++;
    }
    if(write!==list.length){list.length=write;for(const m of [mesh,pair])if(m){m.count=write;m.instanceMatrix.needsUpdate=true;}mesh.userData.forestHidden=new Set();}
   }
   return changed;
  }
  for(const mesh of meshes){const list=mesh.userData.forestSites;if(!list)continue;const hidden=mesh.userData.forestHidden,pair=mesh.userData.forestPair;
   for(let i=0;i<list.length;i++){const site=list[i];if(hidden.has(i)||!isNaturalTreeKind(site.kind)||!forestSiteClaimed(map,site.x,site.y))continue;hidden.add(i);mesh.setMatrixAt(i,zero);pair?.setMatrixAt(i,zero);count--;changed=true;mesh.instanceMatrix.addUpdateRange?.(i*16,16);mesh.instanceMatrix.needsUpdate=true;if(pair){pair.instanceMatrix.addUpdateRange?.(i*16,16);pair.instanceMatrix.needsUpdate=true;}}
  }
  return changed;
 }
 // Per-frame projected-size selection changes shared geometry references,
 // never instance matrices, site positions or worker state.
 function beginFrame(camera,viewportHeight,profile=false){
  activeCamera=profile?camera:null;
  for(const k in frameStats)frameStats[k]=0;
  if(adaptive&&camera){
   camera.updateMatrixWorld();parent.updateWorldMatrix(true,false);
   frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   for(const batch of treeBatches.values()){
    if(!batch.bounds)continue;
    sphere.copy(batch.bounds);sphere.center.x+=batch.origin.x;sphere.center.z+=batch.origin.y;sphere.applyMatrix4(parent.matrixWorld);
    frameStats.fullTriangles+=batch.variants[0].triangles*batch.sites.length;
    if(!frustum.intersectsSphere(sphere))continue;
    frameStats.visibleClusters++;
    const depth=-viewCenter.copy(sphere.center).applyMatrix4(camera.matrixWorldInverse).z;
    const pixels=projectedForestHeight(batch.height,depth,sphere.radius,camera.projectionMatrix.elements[5],viewportHeight,camera.isPerspectiveCamera);
    const level=forestClusterLOD(pixels,batch.template.level),template=batch.variants[FOREST_CLUSTER_LEVELS.indexOf(level)];
    if(batch.template===template)continue;
    for(const [mesh,g]of [[batch.wood,template.wood],[batch.foliage,template.leaves]])if(mesh&&g){mesh.geometry=g;mesh.userData.biomeVegetationLOD=level;}
    batch.template=template;adaptiveSwitches++;
   }
  }
  if(profile||adaptive){for(const mesh of meshes)frameStats.residentTriangles+=triangles(mesh.geometry)*mesh.count;}
  if(adaptive)adaptiveTriangles=frameStats.residentTriangles;
 }
 function endFrame(){activeCamera=null;}
 return {rebuild,prepare,cancelPreparation,clear,beginFrame,endFrame,stats:()=>count,details:()=>({count,triangles:adaptiveTriangles??triangleCount,models:models.size,modelBytes,idleModelBytes,modelEvictions,instanceBytes:meshes.reduce((n,m)=>n+(m.instanceMatrix?.array.byteLength||0)+(m.instanceColor?.array.byteLength||0),0),batches:meshes.length,batchReuses,batchBuilds,instanceWrites,clusterBatches:treeBatches.size,adaptiveSwitches,planSlices,planCommits,planFallbacks,planDiscards,planPending:!!staged&&!staged.result,planFrameMs,planResumes,planResolveMs,planPublishMs,candidateChunkBuilds:candidateChunks.stats().packedInputCandidateChunkBuilds,candidateChunkHits:candidateChunks.stats().packedInputCandidateChunkHits,...frameStats}),dispose(){
  clear(true);for(const m of models.values())for(const level of m.levels.values()){level.wood?.dispose();level.leaves.dispose()}
  models.clear();for(const ms of woodMaterials.values())for(const m of ms)m.dispose();woodMaterials.clear();
  for(const entry of leafMaterials.values())for(const m of Object.values(entry))m.dispose();leafMaterials.clear();
  for(const g of Object.values(simpleGeometries))g.dispose();simpleMaterial.dispose();
 }};
}

export function createBiomeVegetation(parent,setupMaterial=null,options={}){
 const legacy=createLegacyBiomeVegetation(parent,setupMaterial),packed=createPackedVoxelLayer(parent,setupMaterial,biomeTreeRecipe,options);
 let mode=false,inputMap=null,inputSerial=0,displayReadyMap=null,liveInput=null,explicit={key:0,blocks:[]};const inputsCache=new Map(),inputJobs=new Map();const nearCandidateCache=createNearVegetationCandidateCache();let candidateMemo=new WeakMap(),inputSlices=0,inputSliceMs=0,inputDiscards=0,inputExactReuses=0,inputCandidateBuilds=0,inputCandidateHits=0;
 function cancelInputs(){inputDiscards+=inputJobs.size;inputJobs.clear();}
 function setPackedBlocks(next){explicit=next||{key:0,blocks:[]};}
 function* inputSteps(map,rects,origin,radius,maxSites,candidates,horizon){
  let source=candidates;
  if(source==null){
   const stamp=JSON.stringify([map.terrainGenerator,origin.x,origin.y,radius,horizon]),memo=Object.isFrozen(rects)?candidateMemo.get(rects):null;
   if(memo?.stamp===stamp){source=memo.sites;inputCandidateHits++;}
   else{source=horizon?yield* biomeVegetationCandidateSlices(map,rects,origin,radius,horizon):yield* nearCandidateCache.steps(map,rects,origin,radius);if(Object.isFrozen(rects))candidateMemo.set(rects,{stamp,sites:source});inputCandidateBuilds++;}
  }
  const sites=yield* filterVegetationSlices(map,source,origin,radius,maxSites,horizon),trees=[],simple=[];let n=0;
  for(const s of sites){(biomeTreeRecipe(s)?trees:simple).push(s);if(++n%128===0)yield;}
  return {trees,simple};
 }
 function inputs(map,rects,origin,radius,maxSites,signature,casts,candidates,horizon,quality,background=false,clock=()=>performance.now(),budgetMs=2,maxSlices=8){
  if(inputMap!==map){inputsCache.clear();cancelInputs();candidateMemo=new WeakMap();liveInput=null;inputMap=map;}
  // The current view and an incoming streaming region are prepared on
  // alternating calls. Give each independent stable identities, and do
  // not invalidate the far forest for an irrelevant nearby claim.
  const farDetail=horizon?farVoxelDetail(origin,radius,quality):null,stamp=JSON.stringify([signature,explicit.key,casts,horizon,farDetail]),revision=map.forestRevision||0,old=inputsCache.get(stamp)??(liveInput?.stamp===stamp?liveInput:null);
  if(old?.revision===revision){inputsCache.delete(stamp);inputsCache.set(stamp,old);return old;}
  let job=inputJobs.get(stamp);
  // Revisions and source identities protect a paused iterator against edits.
  // The live path still finishes synchronously when an immediate edit or
  // no-worker fallback requires exact publication now.
  if(!job||job.revision!==revision||job.objects!==map.objects||job.ground!==map.ground||job.floor!==map.floor||job.blocks!==map.blocks||job.claims!==map.naturalForest){
   if(job)inputDiscards++;
   job={iterator:inputSteps(map,rects,origin,radius,maxSites,candidates,horizon),done:false,revision,objects:map.objects,ground:map.ground,floor:map.floor,blocks:map.blocks,claims:map.naturalForest};
   inputJobs.delete(stamp);inputJobs.set(stamp,job);while(inputJobs.size>3){inputJobs.delete(inputJobs.keys().next().value);inputDiscards++;}
  }
  const before=job.slices||0,done=advancePlan(job,clock,background?budgetMs:Infinity,background?maxSlices:Infinity);inputSlices+=(job.slices||0)-before;inputSliceMs=job.lastMs||0;if(!done)return null;
  const {trees,simple}=job.result;inputJobs.delete(stamp);
  const equalSites=(a,b)=>!!a&&a.length===b.length&&b.every((s,i)=>{const p=a[i];return p.x===s.x&&p.y===s.y&&p.z===s.z&&p.kind===s.kind&&p.biome===s.biome&&p.angle===s.angle&&p.size===s.size&&p.coverageScale===s.coverageScale;});
  // The new global revision may describe a change wholly unrelated to
  // this forest. Reuse an exact recent input across different stamps;
  // the mesh worker and collision publication must not run again.
  const detail=JSON.stringify(farDetail),scope=JSON.stringify([origin.x,origin.y,radius,maxSites]),equal=p=>p&&p.scope===scope&&p.casts===casts&&p.horizon===horizon&&p.detail===detail&&p.explicitKey===explicit.key&&p.blocks===explicit.blocks&&equalSites(p.trees,trees)&&equalSites(p.simple,simple);
  const equivalent=equal(old)?old:equal(liveInput)?liveInput:[...inputsCache.values()].reverse().find(equal);
  if(equivalent)inputExactReuses++;
  const key=equivalent?.key??++inputSerial,p={map,key,stamp,revision,trees,simple,blocks:explicit.blocks,farDetail,detail,scope,casts,horizon,explicitKey:explicit.key};
  inputsCache.delete(stamp);inputsCache.set(stamp,p);while(inputsCache.size>3)inputsCache.delete(inputsCache.keys().next().value);return p;
 }
 function switchMode(map){const next=usesBlockTrees(map);if(next!==mode){legacy.clear();packed.clear();inputsCache.clear();cancelInputs();inputMap=null;liveInput=null;displayReadyMap=null;mode=next;}return mode;}
 function prepare(map,rects,origin,radius,maxSites,signature,casts=false,candidates=null,horizon=false,quality='normal',clusters='off',clock=()=>performance.now(),budgetMs=2,maxSlices=8){
  if(!switchMode(map))return legacy.prepare(map,rects,origin,radius,maxSites,signature,casts,candidates,horizon,quality,clusters,clock,budgetMs,maxSlices);
  const p=inputs(map,rects,origin,radius,maxSites,signature,casts,candidates,horizon,quality,true,clock,budgetMs,maxSlices);
  if(!p)return false;
  return packed.prepare(map,p.key,p.trees,p.blocks,casts,horizon,true,p.farDetail)&&legacy.prepare(map,[],origin,radius,maxSites,p.key+'|simple',casts,p.simple,horizon,quality,clusters,clock,budgetMs,maxSlices);
 }
 function rebuild(map,rects,origin,radius,maxSites,signature,casts=false,candidates=null,horizon=false,quality='normal',clusters='off'){
  if(!switchMode(map))return legacy.rebuild(map,rects,origin,radius,maxSites,signature,casts,candidates,horizon,quality,clusters);
  const p=inputs(map,rects,origin,radius,maxSites,signature,casts,candidates,horizon,quality);
  if(!packed.prepare(map,p.key,p.trees,p.blocks,casts,horizon,false,p.farDetail)){displayReadyMap=null;return false;}
  const changed=packed.commit(map,p.key);
  if(!packed.isCurrent(map,p.key)){displayReadyMap=null;return changed;}
  const simpleChanged=legacy.rebuild(map,[],origin,radius,maxSites,p.key+'|simple',casts,p.simple,horizon,quality,clusters);
  liveInput=p;displayReadyMap=map;return simpleChanged||changed;
 }
 function details(){
  const a=legacy.details();if(!mode)return a;const b=packed.stats(),out={...a,packedInputSlices:inputSlices,packedInputSliceMs:inputSliceMs,packedInputDiscards:inputDiscards,packedInputPending:inputJobs.size,packedInputExactReuses:inputExactReuses,packedInputCandidateBuilds:inputCandidateBuilds,packedInputCandidateHits:inputCandidateHits,...nearCandidateCache.stats()};for(const [k,v]of Object.entries(b))out[k]=typeof v==='boolean'?!!(a[k]||v):typeof v==='number'?(a[k]||0)+v:v;return out;
 }
 return {prepare,rebuild,setPackedBlocks,readyFor:map=>!usesBlockTrees(map)||displayReadyMap===map,clear(){legacy.clear();packed.clear();inputsCache.clear();cancelInputs();inputMap=null;liveInput=null;displayReadyMap=null;},cancelPreparation(abortWorker=false){legacy.cancelPreparation();packed.cancelPreparation(abortWorker);cancelInputs();},setView(...args){packed.setView(...args);},viewManaged:()=>mode&&packed.viewManaged(),beginFrame(...args){legacy.beginFrame(...args);packed.beginFrame(...args);},endFrame(){legacy.endFrame();packed.endFrame();},stats:()=>legacy.stats()+(mode?packed.stats().count:0),details,pending:()=>packed.pending(),dispose(){legacy.dispose();packed.dispose();inputsCache.clear();cancelInputs();inputMap=null;liveInput=null;}};
}
