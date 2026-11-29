// Narrow append-only journal for automatic procedural tree promotion.
// Any ordinary edit, array replacement, missing revision or stale baseline
// must use the existing complete snapshot path instead.
const revisionFields=['buildRevision','forestBuildRevision','forestRevision','blockRevision'];
export function forestSaveStamp(map){
 const stamp={length:map.objects.length,lastId:map.objects.at(-1)?.id??null};
 for(const k of revisionFields)stamp[k]=map[k]||0;
 return stamp;
}
const sameStamp=(a,b)=>!!a&&!!b&&a.length===b.length&&a.lastId===b.lastId&&revisionFields.every(k=>a[k]===b[k]);
export function createForestSaveJournal(){
 let entry=null,invalid=false;
 function clear(){entry=null;invalid=false;}
 function record(map,before,objects,update){
  if(!update.changed)return true;
  const after=forestSaveStamp(map),added=update.added,keys=update.changedChunks;
  if(invalid||!before||objects!==map.objects||!Number.isInteger(added)||added<0||!Array.isArray(keys)||!keys.length||
   after.length!==before.length+added||after.blockRevision!==before.blockRevision||
   after.buildRevision!==before.buildRevision+Number(added>0)||after.forestBuildRevision!==before.forestBuildRevision+Number(added>0)||after.forestRevision!==before.forestRevision+1||
   before.length>0&&map.objects[before.length-1]?.id!==before.lastId||
   map.objects.slice(before.length).some(o=>o.type!=='tree'||!o.naturalTreeSite)||keys.some(k=>!Object.hasOwn(map.naturalForest||{},k))||
   entry&&(entry.map!==map||entry.objects!==objects||!sameStamp(entry.end,before))){invalid=true;return false;}
  if(!entry)entry={map,objects,expected:before,end:after,keys:new Set()};
  entry.end=after;for(const k of keys)entry.keys.add(k);
  return true;
 }
 function canPatch(map){return !invalid&&(!entry||entry.map===map&&entry.objects===map.objects&&sameStamp(entry.end,forestSaveStamp(map)));}
 function patch(map){
  if(!canPatch(map))return false;if(!entry)return null;
  const revisions={};for(const k of revisionFields)if(k!=='blockRevision'&&Object.hasOwn(map,k))revisions[k]=map[k];
  return {expected:entry.expected,revisions,objects:map.objects.slice(entry.expected.length),claims:[...entry.keys].map(k=>[k,map.naturalForest[k]]),camera:map.camera};
 }
 return {record,canPatch,patch,clear};
}
