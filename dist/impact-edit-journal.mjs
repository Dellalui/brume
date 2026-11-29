import {structuralBuildRevision} from './stream-revisions.mjs';
// Semantic edit proof is independent of the renderer's occupancy cache.
// Only the synchronous destruction transaction may issue this token.
export function beginImpactJournal(map,epoch){
 return {map,epoch,objects:map.objects,objectCount:map.objects.length,blocks:map.blocks,ground:map.ground,floor:map.floor,chunks:map.chunks,generator:map.terrainGenerator,buildRevision:map.buildRevision||0,forestRevision:map.forestBuildRevision||0,blockRevision:map.blockRevision||0,structural:structuralBuildRevision(map)};
}
export function finishImpactJournal(map,epoch,token,changes){
 if(!token||token.map!==map||epoch!==token.epoch+1||map.blocks!==token.blocks||map.floor!==token.floor||map.chunks!==token.chunks||map.terrainGenerator!==token.generator||(map.buildRevision||0)!==token.buildRevision+1||(map.forestBuildRevision||0)!==token.forestRevision)return null;
 if(!changes||!Array.isArray(changes.voxels)||!Array.isArray(changes.objects)||!Number.isInteger(changes.ground)||changes.ground<0||!Array.isArray(changes.groundColumns)||changes.groundColumns.length!==changes.ground)return null;
 // First excavation may create the formerly absent sparse ground table.
 if(map.ground!==token.ground&&(token.ground!=null||!changes.ground||!map.ground||Object.keys(map.ground).some(k=>!changes.groundColumns.includes(k))))return null;
 const added=changes.addedVoxels||[];
 if(!Array.isArray(added)||(map.blockRevision||0)!==token.blockRevision+changes.voxels.length+added.length+changes.ground)return null;
 const removed=new Set(changes.objects);
 if(removed.size!==changes.objects.length||map.objects.length!==token.objectCount-removed.size)return null;
 let removedTreesOnly=true;
 if(removed.size){
  const previousIds=new Set();for(const o of token.objects)if(removed.has(o.id)){previousIds.add(o.id);if(o.type!=='tree')removedTreesOnly=false;}
  if(previousIds.size!==removed.size||map.objects.some(o=>removed.has(o.id)))return null;
 }else if(map.objects!==token.objects)return null;
 return {map,from:token.epoch,to:epoch,impactOnly:true,removedTreesOnly,previousObjects:token.objects,changes,previousBlockRevision:token.blockRevision,previousBuildRevision:token.buildRevision,previousStructuralBuildRevision:token.structural,blockRevision:map.blockRevision||0,buildRevision:map.buildRevision||0};
}
