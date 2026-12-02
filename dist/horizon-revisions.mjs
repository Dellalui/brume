import {structuralBuildRevision} from './stream-revisions.mjs';
import * as W from './world.mjs';
import {hasGeneratedTerrain} from './terrain-generator.mjs';
import {finishPlan} from './cooperative-plan.mjs';
import {horizonSurfaceEditTokens,retainHorizonSurfaceIndex,horizonSurfaceIndexStats} from './horizon-surface-index.mjs';
const cache=new WeakMap(),dirs=[[1,0],[-1,0],[0,1],[0,-1]];
let terrainJournalHits=0,terrainKeyScans=0;
export const horizonKeyStats=()=>({horizonTerrainJournalHits:terrainJournalHits,horizonTerrainKeyScans:terrainKeyScans,...horizonSurfaceIndexStats()});
// The terrain plan depends on sparse surface changes, not on block/object
// revisions. Only edits in the far region or touching its near seam matter.
export function horizonTerrainKey(opts,region,radius){
 const m=opts.map,v=region.terrainView||region;
 const context=JSON.stringify([m.width,m.height,m.worldType,m.chunks.length,m.environment?.season,opts.localVideo?.lod,opts.localVideo?.terrainMesh==='greedy',radius,m.terrainGenerator,v.key||region.key,v.origin.x,v.origin.y]);
 const structural=structuralBuildRevision(m),block=m.blockRevision||0,epoch=opts.terrainEpoch,stamp=JSON.stringify([epoch,block,structural,context]);
 let stages=cache.get(region);if(!stages){stages=new Map();cache.set(region,stages);}const old=stages.get(radius);
 if(old?.map===m&&old.stamp===stamp&&old.ground===m.ground&&old.floor===m.floor&&old.chunks===m.chunks)return old.key;
 const relevant=(x,y,ground)=>Math.abs(x-v.origin.x)<=radius+16&&Math.abs(y-v.origin.y)<=radius+16&&(!v.cell(x,y)||ground&&dirs.some(([dx,dy])=>!v.cell(x+dx,y+dy)));
 const edit=opts.impactEdit;
 if(old?.map===m&&old.context===context&&old.ground===m.ground&&old.floor===m.floor&&old.chunks===m.chunks&&edit?.impactOnly&&edit.map===m&&edit.from===old.epoch&&edit.to===epoch&&edit.previousStructuralBuildRevision===old.structural&&edit.previousBlockRevision===old.block&&edit.blockRevision===block&&edit.buildRevision===(m.buildRevision||0)&&Array.isArray(edit.changes.groundColumns)&&edit.changes.groundColumns.length===edit.changes.ground&&edit.changes.groundColumns.every(k=>{const [x,y]=k.split(',').map(Number);return Number.isInteger(x)&&Number.isInteger(y)&&!relevant(x,y,true);})){
  retainHorizonSurfaceIndex(opts,structural,block);Object.assign(old,{stamp,epoch,block,structural});terrainJournalHits++;return old.key;
 }
 terrainKeyScans++;const entries=horizonSurfaceEditTokens(opts,v,radius,structural,block);
 const key=JSON.stringify([v.key||region.key,v.origin.x,v.origin.y,radius,m.width,m.height,m.worldType,m.chunks,m.environment?.season,opts.localVideo?.lod,opts.localVideo?.terrainMesh==='greedy',m.terrainGenerator,entries]);
 stages.delete(radius);stages.set(radius,{map:m,stamp,context,epoch,block,structural,ground:m.ground,floor:m.floor,chunks:m.chunks,key});while(stages.size>8)stages.delete(stages.keys().next().value);return key;
}
// Revision-aware exact content signatures: moving the camera does not
// serialize every growth graph again. Structural edits invalidate the memo.
export function createProxyObjectSignatures(project=o=>o){
 let entries=new WeakMap(),map=null,revision=null,previousTreeRevision=null,changedTrees=null,epoch=null,buildRevision=0,blockRevision=0,structuralRevision=0,serial=0,reads=0,hits=0,retainedChars=0;
 const MAX_RETAINED_CHARS=8_000_000;
 function begin(opts,edit=null){
  const m=opts.map,rev=JSON.stringify([structuralBuildRevision(m),opts.terrainEpoch]);
  // Verified manual construction does not mutate surviving tree graphs.
  // Impacts and arbitrary edits continue to compare serialized content.
  if(map!==m||revision!==rev){
   changedTrees=Array.isArray(edit?.changes?.treesCut)?new Set(edit.changes.treesCut):null;
   const sameBuild=edit?.impactOnly&&Number.isFinite(edit.previousStructuralBuildRevision)?edit.previousStructuralBuildRevision===structuralRevision:edit?.previousBuildRevision===buildRevision;
   previousTreeRevision=map===m&&edit?.map===m&&(edit.manualRemoval||edit.placementOnly||changedTrees!==null)&&edit.from===epoch&&edit.to===opts.terrainEpoch&&sameBuild&&edit.previousBlockRevision===blockRevision&&edit.buildRevision===(m.buildRevision||0)&&edit.blockRevision===(m.blockRevision||0)?revision:null;
  }
  if(map!==m){entries=new WeakMap();map=m;retainedChars=0;}
  revision=rev;epoch=opts.terrainEpoch;buildRevision=m.buildRevision||0;blockRevision=m.blockRevision||0;structuralRevision=structuralBuildRevision(m);
 }
 function get(o){
  const old=entries.get(o),cacheable=Number.isFinite(map?.buildRevision);
  const scalar=JSON.stringify([o.id,o.type,o.x,o.y,o.w,o.d,o.baseZ,o.offsetZ,o.facing,o.shadow,o.material,o.visible,o.secret,o.opacity,o.group,o.level,o.height,o.trunkRadius,o.canopy,o.treeVariantSeed]);
  if(cacheable&&old&&(old.revision===revision||o.type==='tree'&&previousTreeRevision!==null&&old.revision===previousTreeRevision&&!changedTrees?.has(o.id))&&old.scalar===scalar&&old.graph===o.treeGraph&&old.config===o.treeConfig&&old.mask===o.foliageMask){old.revision=revision;hits++;return old.id;}
  const content=JSON.stringify(project(o));reads++;
  const id=old?.content===content?old.id:++serial;
  // Keep numeric identities even if the exact serialized comparison data
  // exceeds the cap. On a later edit, uncertain entries get fresh IDs,
  // never a false equality. This bounds retained graph-string memory.
  retainedChars-=old?.content?.length||0;
  const retained=retainedChars+content.length<=MAX_RETAINED_CHARS?content:null;
  retainedChars+=retained?.length||0;
  entries.set(o,{revision,scalar,graph:o.treeGraph,config:o.treeConfig,mask:o.foliageMask,content:retained,id});return id;
 }
 return {begin,get,stats:()=>({reads,hits,retainedChars})};
}
export function horizonProxyKey(...args){return finishPlan(horizonProxyKeySteps(...args));}
export function* horizonProxyKeySteps(opts,region,radius,terrainKey,signatures=null,localEdit=null){
 const m=opts.map,inRange=(x,y)=>Math.abs(x-region.origin.x)<=radius&&Math.abs(y-region.origin.y)<=radius;
 const columns=[];let work=0;
 for(const [k,c]of Object.entries(m.blocks||{})){
  if(++work%32===0)yield;
  const [x,y]=k.split(',').map(Number);if(region.cell(x,y)||!inRange(x+.5,y+.5))continue;
  columns.push([k,c,Object.keys(c).map(z=>[m.blockHeights?.[k+','+z],m.blockGroups?.[k+','+z]])]);
 }
 const objects=[];signatures?.begin(opts,localEdit);for(const o of m.objects){if(++work%8===0)yield;if(['tree','block'].includes(o.type)&&!region.object(o)&&inRange(o.x+(o.w||1)/2,o.y+(o.d||1)/2))objects.push([signatures?signatures.get(o):o,W.elevation(o,m)]);}
 return JSON.stringify([terrainKey,opts.blockSlice,m.editLevel,m.transitionLevel,m.groups.map(g=>[g.id,g.visible]),m.fog,columns,objects]);
}

// A proxy object can be supported by terrain or a placed block. Comparing
// the actual elevations protects against seemingly local changes affecting
// a distant object's support. For very large object sets fail open.
export function proxyElevations(map,region,radius){
 if(map.objects.length>512)return null;
 const out=[];
 for(const o of map.objects){
  if(!['tree','block'].includes(o.type)||region.object(o))continue;
  const p=W.center(o);
  if(Math.abs(p.x-region.origin.x)<=radius&&Math.abs(p.y-region.origin.y)<=radius)out.push([o.id,W.elevation(o,map)]);
 }
 return out;
}
export function retainProxyImpact(previous,opts,region,radius,scope,edit=opts.impactEdit){
 const map=opts.map,c=edit?.changes;
 if(!previous||previous.map!==map||previous.scope!==scope||previous.objects!==map.objects||previous.blocks!==map.blocks||previous.chunks!==map.chunks||!previous.elevations||
    !edit?.impactOnly||edit.map!==map||edit.from!==previous.epoch||edit.to!==opts.terrainEpoch||edit.previousBlockRevision!==previous.blockRevision||edit.previousBuildRevision!==previous.buildRevision||edit.previousStructuralBuildRevision!==previous.structuralRevision||edit.blockRevision!==(map.blockRevision||0)||edit.buildRevision!==(map.buildRevision||0)||
    !Array.isArray(c?.objects)||c.objects.length||!Array.isArray(c.treesCut)||c.treesCut.length||c.treesRemoved?.length||c.naturalTreePromotions||!Array.isArray(c.voxels)||!Array.isArray(c.addedVoxels)||!Array.isArray(c.groundColumns)||c.groundColumns.length!==c.ground)return null;
 const local=id=>{const [x,y]=id.split(',').map(Number);return Number.isInteger(x)&&Number.isInteger(y)&&(region.cell(x,y)||Math.abs(x+.5-region.origin.x)>radius||Math.abs(y+.5-region.origin.y)>radius);};
 if(!c.voxels.every(local)||!c.addedVoxels.every(local))return null;
 const elevations=proxyElevations(map,region,radius);
 if(!elevations||elevations.length!==previous.elevations.length||!elevations.every((p,i)=>p[0]===previous.elevations[i][0]&&Object.is(p[1],previous.elevations[i][1])))return null;
 return elevations;
}

// Forest promotion is append-only and increments both build revisions. If
// every appended tree is already resident, none belongs to distant proxies.
// Real edits, deletions, object-array replacement and region changes still
// go through the complete key, including the actual tree graphs.
export function residentForestAppend(previous,map,region,stableStamp){
 if(!previous||previous.stableStamp!==stableStamp||previous.objects!==map.objects||previous.blocks!==map.blocks)return false;
 const added=map.objects.length-previous.length,forest=(map.forestBuildRevision||0)-previous.forestRevision,build=(map.buildRevision||0)-previous.buildRevision;
 if(added<=0||added!==forest||added!==build)return false;
 for(let i=previous.length;i<map.objects.length;i++){
  const o=map.objects[i];if(o.type!=='tree'||!o.naturalTreeSite||!region.object(o))return false;
 }
 return true;
}

// Long, exact serialized signatures are already computed on invalidation.
// Intern them before composing nested stamps in the hot render loop. The
// strings themselves are the keys, not a probabilistic digest; eviction
// allocates a fresh ID rather than risking a false equality.
export function createExactSignatureTokens(limit=12){
 const entries=new Map();let serial=0;
 function token(key){
  if(entries.has(key)){const id=entries.get(key);entries.delete(key);entries.set(key,id);return id;}
  const id=++serial;entries.set(key,id);while(entries.size>limit)entries.delete(entries.keys().next().value);return id;
 }
 token.clear=()=>entries.clear();token.size=()=>entries.size;return token;
}
// Fog and group visibility can change in place. Compare their exact values
// once per update instead of repeatedly escaping the same arrays into JSON.
export function createHorizonVisibilityToken(){
 let owner=null,fog=[],groups=[],serial=0;
 return map=>{
  const f=map.fog||[],g=map.groups||[];
  if(owner===map&&f.length===fog.length&&g.length===groups.length&&f.every((x,i)=>x===fog[i])&&g.every((x,i)=>x.id===groups[i][0]&&x.visible===groups[i][1]))return serial;
  owner=map;fog=f.slice();groups=g.map(x=>[x.id,x.visible]);return ++serial;
 };
}
