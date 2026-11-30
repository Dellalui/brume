// Natural vegetation is initially implicit. On approach, promote one
// deterministic site at a time into an ordinary persistent tree object.
// No full-world generation, no regeneration of claimed/deleted sites.
import * as W from './world.mjs';
import {usesBlockTrees,naturalBlockTreeTransform} from './voxel-tree.mjs';
import {placeTreeBlocks,treeBlockPlan} from './tree-block-placement.mjs';
import {rememberNaturalBlockTree,releaseNaturalBlockTrees} from './natural-block-residency.mjs';
import {BIOMES,naturalTerrainAt} from './terrain-generator.mjs';
import {FOREST_GRID,forestGridSite,forestCellKey,forestChunkKey,forestSiteClaimed,isNaturalTreeKind,biomeTreeRecipe,vegetationSiteProbability} from './biome-vegetation.mjs';
import {treeVariant} from './tree-types.mjs';
import {splitTreeRoots,fitTreeRoots} from './tree-roots.mjs';
import {validTreeGraph,treeExtent} from './unified-trees.mjs';
import {treeConstructionBoxes,boxIntersects} from './tree-construction-collision.mjs';
const round=v=>Math.round(v*10000)/10000;
const cell=16,siteCache=new WeakMap();
function candidates(map,cx,cy){
 const previous=siteCache.get(map),g0=map.terrainGenerator;
 const cache=previous?.generator===g0&&previous.chunks===map.chunks&&previous.chunkCount===map.chunks.length&&previous.width===map.width&&previous.height===map.height?previous:{generator:g0,chunks:map.chunks,chunkCount:map.chunks.length,width:map.width,height:map.height,sites:new Map()};
 if(cache!==previous)siteCache.set(map,cache);
 const key=cx+','+cy,old=cache.sites.get(key);if(old){cache.sites.delete(key);cache.sites.set(key,old);return old}
 const g=map.terrainGenerator,out=[],x0=cx*cell,y0=cy*cell,x1=Math.min(map.width,x0+cell),y1=Math.min(map.height,y0+cell);
 for(let j=Math.floor(y0/FOREST_GRID);j<Math.ceil(y1/FOREST_GRID);j++)for(let i=Math.floor(x0/FOREST_GRID);i<Math.ceil(x1/FOREST_GRID);i++){
  const s=forestGridSite(g,i,j);if(s.x<x0||s.x>=x1||s.y<y0||s.y>=y1||!W.activeCell(map,s.x,s.y))continue;
  const p=naturalTerrainAt(map,s.x,s.y),b=BIOMES[p.biome];
  if(p.water!==null||!b||!isNaturalTreeKind(b.vegetation)||s.roll>=vegetationSiteProbability(b,g.vegetation))continue;
  out.push({...s,z:p.height,biome:p.biome,kind:b.vegetation});
 }
 cache.sites.set(key,out);if(cache.sites.size>256)cache.sites.delete(cache.sites.keys().next().value);return out;
}
function claim(map,s){
 const key=forestChunkKey(s.x,s.y),id=forestCellKey(s.x,s.y);
 map.naturalForest??={};const prior=map.naturalForest[key];
 if(prior!==true&&!prior?.includes(id))map.naturalForest[key]=[...(prior||[]),id];
}
function occupied(map,s){
 const key=forestCellKey(s.x,s.y);
 if(map.floor?.[key]||map.ground?.[key]!==undefined||map.blocks?.[key])return true;
 return map.objects.some(o=>{
  if(o.blocking===false&&!W.character(o))return false;
  const p=W.center(o),r=o.type==='tree'?Math.max(.5,o.trunkRadius||.3)+.45:0;
  if(o.type==='tree')return Math.hypot(p.x-s.x,p.y-s.y)<r;
  const b=W.bounds(o);return s.x>=b.x-.45&&s.x<=b.x+b.w+.45&&s.y>=b.y-.45&&s.y<=b.y+b.h+.45;
 });
}
export function createNaturalTree(map,s){
 if(occupied(map,s))return null;
 const recipe=biomeTreeRecipe(s);if(!recipe)return null;
 const variant=treeVariant(recipe.config,recipe.variant),split=splitTreeRoots(variant.graph);
 // Scale actual graph coordinates, not a render-only mesh. Bound the scale
 // by graph limits so collision and saved geometry describe the same tree.
 const maxZ=Math.max(...variant.graph.map(n=>n[2])),maxR=Math.max(...variant.graph.map(n=>n[3])),maxXY=Math.max(...variant.graph.map(n=>Math.max(Math.abs(n[0]),Math.abs(n[1]))));
 const size=Math.min(recipe.scale,24.5/Math.max(1,maxZ),.46/Math.max(.013,maxR),29/Math.max(1,maxXY));
 const scaleNode=n=>[round(n[0]*size),round(n[1]*size),round(n[2]*size),round(Math.max(.013,Math.min(.46,n[3]*size))),...n.slice(4)];
 let graph=split.graph.map(scaleNode);
 if(!validTreeGraph(graph))graph=split.graph.map(n=>n.slice());
 if(!validTreeGraph(graph))return null;
 const id='natural-tree:'+forestCellKey(s.x,s.y),extent=treeExtent(graph),z=W.groundAt(map,s.x,s.y),group=map.groups.find(g=>g.id==='decor')?.id||map.groups[0]?.id;
 if(z+extent.height>W.maxBlockHeight(map))return null;
 let tree={...W.newObject('tree',s.x-extent.w/2,s.y-extent.d/2,id),...extent,group,name:recipe.config.name+' · naturel',baseZ:z,facing:s.angle,treeGraph:graph,treeConfig:{...recipe.config,foliageDetail:'auto'},treeVariantSeed:variant.seed,material:recipe.config.material,canopy:0,blocking:true,blocksSight:true,naturalTreeSite:forestCellKey(s.x,s.y)};
 // Reuse the existing terrain-aware root router, with nearby construction
 // and other roots as obstacles. Unsupported or steep routes are shortened.
 const near=map.objects.filter(o=>o.blocking!==false&&Math.hypot(W.center(o).x-s.x,W.center(o).y-s.y)<Math.hypot(o.w||1,o.d||1)/2+6);
 const blockers=near.flatMap(o=>o.type==='tree'?treeConstructionBoxes(o,W.elevation(o,map)): [{...W.bounds(o),d:W.bounds(o).h,baseZ:W.elevation(o,map),height:o.height||1}]);
 const paths=split.paths.map(path=>path.map(scaleNode));
 const fitted=fitTreeRoots(map,tree,paths,b=>blockers.some(v=>boxIntersects(b,v)));
 if(validTreeGraph(fitted)){const e=treeExtent(fitted);tree={...tree,...e,x:s.x-e.w/2,y:s.y-e.d/2,treeGraph:fitted};}
 if(!W.validObject(map,tree)||W.placementError(map,tree))return null;
 return tree;
}
// A destructive projectile may hit a published tree before the approach
// promoter reaches it. Materialize only that site in the same undo transaction.
export function materializeNaturalImpactSite(map,site,cell,point,beforeChange,changes){
 if(!usesBlockTrees(map)||!site||!isNaturalTreeKind(site.kind)||!Array.isArray(cell)||forestSiteClaimed(map,site.x,site.y)||occupied(map,site))return null;
 const recipe=biomeTreeRecipe(site);if(!recipe)return null;
 const transform=naturalBlockTreeTransform(site,recipe),variant=treeVariant(recipe.config,recipe.variant),tree={type:'tree',x:site.x-.5,y:site.y-.5,w:1,d:1,baseZ:W.groundAt(map,site.x,site.y),facing:transform.angle,treeGraph:variant.graph,treeConfig:recipe.config,treeVariantSeed:variant.seed,material:recipe.config.material};
 const blocks=treeBlockPlan(map,tree,{partial:true,gridAligned:true,scale:transform.scale});
 const contact=blocks.filter(b=>b.x===cell[0]&&b.y===cell[1]&&point.z>=b.z-1e-7&&point.z<=b.z+b.height+1e-7).sort((a,b)=>b.z-a.z)[0];
 if(!contact)return null;
 beforeChange();let placed=0;
 for(const b of blocks)if(W.setBlock(map,b.x,b.y,b.z,b.material,b.height)){changes.addedVoxels.push([b.x,b.y,b.z].join(','));placed++;}
 if(!placed)return null;
 claim(map,site);map.forestRevision=(map.forestRevision||0)+1;changes.naturalTreePromotions=(changes.naturalTreePromotions||0)+1;
 return {kind:'voxel',id:[contact.x,contact.y,contact.z].join(','),cell};
}
// Manual construction uses the same on-demand promotion as impacts, but
// only removes the single clicked block. Never register the edited tree
// for pristine eviction, so the hole survives unloading and save/reload.
export function breakNaturalTreeBlock(map,p,beforeChange=()=>{}){
 if(!p?.naturalTree||!p.block)return null;
 const b=p.block,changes={addedVoxels:[]},contact=materializeNaturalImpactSite(map,p.naturalTree,[b.x,b.y],{z:b.z+(p.blockHeight||1)*.5},beforeChange,changes);
 if(!contact)return null;
 const [x,y,z]=contact.id.split(',').map(Number),material=W.blockAt(map,x,y,z);
 if(!material||!W.setBlock(map,x,y,z,null))return null;
 if(map.blockGroups)delete map.blockGroups[contact.id];
 return {id:contact.id,material,block:{x,y,z},addedVoxels:changes.addedVoxels};
}
// Generate at most one real tree per frame. Chunk claims are saved in
// separate sparse records; empty explored chunks also get a completion bit.
export function advanceNaturalForest(map,centers,{radius=26,maxTrees=1,maxChunks=2,canPromote=()=>true,residencyCenters=centers,canRelease=null}={}){
 if(map.terrainGenerator?.version!==5||map.terrainGenerator.debug?.trees===false||!(map.terrainGenerator.vegetation>0))return {added:0,changed:false,pending:false};
 if(usesBlockTrees(map)&&canRelease){
  const released=releaseNaturalBlockTrees(map,residencyCenters,{canRelease,allowRelease:(site,columns)=>{
   if(!forestSiteClaimed(map,site.x,site.y))return false;
   // An overlapping claimed site could have been intentionally suppressed
   // by this tree. Never unclaim such a footprint automatically.
   const seen=new Set();for(const k of columns.keys()){const [x,y]=k.split(',').map(Number),ck=forestChunkKey(x,y);if(seen.has(ck))continue;seen.add(ck);for(const t of candidates(map,Math.floor(x/16),Math.floor(y/16)))if(forestCellKey(t.x,t.y)!==forestCellKey(site.x,site.y)&&columns.has(forestCellKey(t.x,t.y))&&forestSiteClaimed(map,t.x,t.y))return false;}return true;
  },unclaim:site=>{const k=forestChunkKey(site.x,site.y),prior=map.naturalForest[k],ids=prior===true?candidates(map,Math.floor(site.x/16),Math.floor(site.y/16)).map(s=>forestCellKey(s.x,s.y)):prior||[];const left=ids.filter(id=>id!==forestCellKey(site.x,site.y));if(left.length)map.naturalForest[k]=left;else delete map.naturalForest[k];return k;}});
  if(released.removed){map.forestRevision=(map.forestRevision||0)+1;map.buildRevision=(map.buildRevision||0)+1;map.forestBuildRevision=(map.forestBuildRevision||0)+1;return {added:0,changed:true,pending:true,...released};}
 }
 if(!centers.length)return {added:0,changed:false,pending:false};
 const wanted=new Map();
 for(const p of centers){if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
  for(let cy=Math.max(0,Math.floor((p.y-radius)/cell));cy<=Math.min(Math.ceil(map.height/cell)-1,Math.floor((p.y+radius)/cell));cy++)for(let cx=Math.max(0,Math.floor((p.x-radius)/cell));cx<=Math.min(Math.ceil(map.width/cell)-1,Math.floor((p.x+radius)/cell));cx++){
   const key=cx+','+cy,dist=Math.hypot(cx*cell+8-p.x,cy*cell+8-p.y);
   if(map.naturalForest?.[key]===true||dist>radius+12)continue;
   if(!wanted.has(key)||wanted.get(key).dist>dist)wanted.set(key,{key,cx,cy,dist});
  }
 }
 const jobs=[...wanted.values()].sort((a,b)=>a.dist-b.dist||a.cy-b.cy||a.cx-b.cx);
 if(!jobs.length)return {added:0,changed:false,pending:false};
 let added=0,changed=false,attempted=0,visited=0;const changedChunks=[],addedVoxels=[];
 for(const j of jobs){
  if(attempted>=maxTrees||visited>=maxChunks)break;visited++;
  const sites=candidates(map,j.cx,j.cy).filter(s=>!forestSiteClaimed(map,s.x,s.y));let chunkChanged=false;
  for(const s of sites){
   if(attempted>=maxTrees)break;
   // The implicit distant tree remains until its detailed region is live.
   // Do not claim an unprepared site: it must still be promotable later.
   if(!canPromote(s))continue;
   const id='natural-tree:'+forestCellKey(s.x,s.y);
   const existing=map.objects.find(o=>o.id===id);
   attempted++;
   if(usesBlockTrees(map)){
    if(!existing&&!occupied(map,s)){const recipe=biomeTreeRecipe(s);if(recipe){const transform=naturalBlockTreeTransform(s,recipe),variant=treeVariant(recipe.config,recipe.variant),tree={type:'tree',x:s.x-.5,y:s.y-.5,w:1,d:1,baseZ:W.groundAt(map,s.x,s.y),facing:transform.angle,treeGraph:variant.graph,treeConfig:recipe.config,treeVariantSeed:variant.seed,material:recipe.config.material};let layout=null;const placed=[];if(placeTreeBlocks(map,tree,{partial:true,gridAligned:true,scale:transform.scale,onPlan:p=>layout=p,onPlaced:b=>{placed.push(b);addedVoxels.push([b.x,b.y,b.z].join(','));}})>0){added++;if(canRelease)rememberNaturalBlockTree(map,s,layout,placed);}}}
   }else{const tree=existing?null:createNaturalTree(map,s);if(tree){map.objects.push(tree);added++;}}
   claim(map,s);changed=chunkChanged=true;
  }
  if(sites.every(s=>forestSiteClaimed(map,s.x,s.y))){map.naturalForest??={};map.naturalForest[j.key]=true;changed=chunkChanged=true}
  if(chunkChanged)changedChunks.push(j.key);
 }
 if(changed)map.forestRevision=(map.forestRevision||0)+1;
 if(added){map.buildRevision=(map.buildRevision||0)+1;map.forestBuildRevision=(map.forestBuildRevision||0)+1;}
 return {added,changed,changedChunks,...(usesBlockTrees(map)?{addedVoxels}:{}),pending:jobs.some(j=>map.naturalForest?.[j.key]!==true)};
}
