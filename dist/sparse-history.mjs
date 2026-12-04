// Opt-in journal for editor-owned sparse terrain records. The live
// dictionaries remain mutable, plain and structured-clone compatible.
// Only the immutable snapshots are shared. Every in-place writer of these
// fields must mark its exact key; arbitrary external edits use reset().
const worlds=new WeakSet(),tables=new WeakMap(),unsupported=new WeakSet(),parents=new WeakMap();
const kinds={blocks:'columns',blockHeights:'numbers',ground:'numbers'};
const own=(o,k)=>Object.hasOwn(o,k);
const plain=o=>!!o&&typeof o==='object'&&!Array.isArray(o)&&(Object.getPrototypeOf(o)===Object.prototype||Object.getPrototypeOf(o)===null);
const put=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,configurable:true,writable:true});
let builds=0,hits=0,patched=0,resets=0,deltaKeys=0,undoBuilds=0,undoHits=0,undoPages=0,undoKeys=0,undoAdoptions=0,undoDenseRestores=0,undoSortedRestores=0;
const undoTables=new WeakMap(),PAGE_COUNT=1024;
export function enableSparseHistory(world){worlds.add(world);return world;}
export function registerSparseHistory(world){
 if(!worlds.has(world))return;
 for(const map of world.maps||[])for(const field in kinds){
  const table=map[field];if(!plain(table)||unsupported.has(table))continue;
  const old=tables.get(table),kind=kinds[field];
  if(old&&old.kind!==kind){tables.delete(table);unsupported.add(table);continue;}
  if(!old)tables.set(table,{kind,snapshot:null,dirty:new Set(),undo:null,undoDirty:new Set()});
 }
}
export function resetSparseHistory(world,onlyMap=null){
 if(!worlds.has(world)||onlyMap&&!(world.maps||[]).includes(onlyMap))return;
 // A known single-map edit cannot invalidate other maps' immutable pages.
 for(const map of onlyMap?[onlyMap]:(world.maps||[]))for(const field in kinds){const table=map[field];if(table&&tables.delete(table))resets++;}
}
export function markSparseKey(table,key){const entry=table&&tables.get(table);if(entry){const k=String(key);entry.dirty.add(k);if(entry.undo)entry.undoDirty.add(k);}}
function column(value,old){
 if(!plain(value))return null;
 const keys=Object.keys(value);
 let same=!!old&&Object.keys(old).length===keys.length;
 for(const k of keys){if(typeof value[k]!=='string')return null;if(same&&(!own(old,k)||old[k]!==value[k]))same=false;}
 return same?old:Object.freeze({...value});
}
export function sparseSnapshot(table){
 const entry=tables.get(table);if(!entry)return null;
 const old=entry.snapshot;
 if(old&&!entry.dirty.size){hits++;return old;}
 const keys=old?[...entry.dirty]:Object.keys(table);
 let next=old?null:{},changed=[];
 for(const k of keys){
  if(!own(table,k)){
   if(old&&own(old,k)){next??={...old};delete next[k];changed.push(k);}
   continue;
  }
  const raw=table[k],v=entry.kind==='columns'?column(raw,old&&own(old,k)?old[k]:null):raw;
  if(entry.kind==='columns'?v===null:!Number.isFinite(v)){
   tables.delete(table);unsupported.add(table);return null;
  }
  if(!old||!own(old,k)||!Object.is(old[k],v)){next??={...old};put(next,k,v);changed.push(k);}
 }
 entry.dirty.clear();
 if(!next){hits++;return old;}
 entry.snapshot=Object.freeze(next);
 if(old){
  patched+=changed.length;
  // Weak links prevent the current checkpoint from retaining the entire
  // editing session. An expired link is just a normal full comparison.
  if(typeof WeakRef==='function')parents.set(entry.snapshot,{previous:new WeakRef(old),keys:changed});
 }else builds++;
 return entry.snapshot;
}
export function sparseChangedKeys(before,after){
 if(!before||!after||typeof before!=='object'||typeof after!=='object')return null;
 const keys=new Set();let at=after;
 for(let depth=0;depth<32;depth++){
  if(at===before){deltaKeys+=keys.size;return keys;}
  const link=parents.get(at);if(!link)return null;
  for(const k of link.keys)keys.add(k);
  at=link.previous.deref();if(!at)return null;
 }
 return null;
}
// Undo snapshots keep a private persistent page directory. Hashing only
// chooses a page; actual string keys and values are always compared exactly.
// Public/history snapshots remain plain objects. Worker save transport may
// reuse these same immutable pages and decode them before any persistence.
function undoPage(key){
 let h=2166136261;for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);
 return (h>>>0)%PAGE_COUNT;
}
export function sparseUndoSnapshot(table){
 const entry=tables.get(table);if(!entry)return null;
 const old=entry.undo,base=old&&undoTables.get(old);
 if(old&&!entry.undoDirty.size){undoHits++;return old;}
 const keys=base?entry.undoDirty:Object.keys(table),pages=base?base.pages.slice():new Array(PAGE_COUNT),changed=new Set();
 let ordinal=base?.ordinal??0;
 function writable(i){
  if(!changed.has(i)){pages[i]=new Map(pages[i]);changed.add(i);}
  return pages[i];
 }
 for(const k of keys){
  const i=undoPage(k),previous=pages[i]?.get(k);
  if(!own(table,k)){if(previous){writable(i).delete(k);undoKeys++;}continue;}
  const raw=table[k],value=entry.kind==='columns'?column(raw,previous?.value):raw;
  if(entry.kind==='columns'?value===null:!Number.isFinite(value)){tables.delete(table);unsupported.add(table);return null;}
  if(previous&&Object.is(previous.value,value))continue;
  writable(i).set(k,{value,order:previous?.order??ordinal++});undoKeys++;
 }
 entry.undoDirty.clear();
 if(base&&!changed.size){undoHits++;return old;}
 const marker=Object.freeze({});undoTables.set(marker,{pages,ordinal,kind:entry.kind});entry.undo=marker;
 undoPages+=changed.size;if(!base)undoBuilds++;
 return marker;
}
function materializePages(pages,ordinal=null){
 const out={};
 const write=(k,e)=>{
  const v=typeof e.value==='object'?{...e.value}:e.value;
  // Own data properties must also be restored for reserved names.
  if(Object.hasOwn(Object.prototype,k))put(out,k,v);else out[k]=v;
 };
 // Private undo directories have unique, nonnegative ordinals. Dense
 // histories can scatter into insertion order in linear time rather than
 // globally sort every sparse key. The bound avoids large holes after
 // long sequences of deletes. External save envelopes retain the sort.
 if(Number.isSafeInteger(ordinal)&&ordinal>=0&&ordinal<=2000000){
  let count=0;for(const page of pages)if(page)count+=page.size;
  if(ordinal<=count*2+1024){
   const orderedKeys=new Array(ordinal),orderedEntries=new Array(ordinal);
   for(const page of pages)if(page)page.forEach((e,k)=>{orderedKeys[e.order]=k;orderedEntries[e.order]=e;});
   for(let i=0;i<ordinal;i++)if(orderedEntries[i])write(orderedKeys[i],orderedEntries[i]);
   undoDenseRestores++;return out;
  }
 }
 const entries=[];for(const page of pages)if(page)for(const e of page)entries.push(e);
 // Preserve insertion order, including deletions and newly appended keys.
 entries.sort((a,b)=>a[1].order-b[1].order);
 for(const [k,e]of entries)write(k,e);
 if(ordinal!==null)undoSortedRestores++;
 return out;
}
export function materializeSparseUndo(value,adopt=false){
 const data=undoTables.get(value);if(!data)return null;
 const table=materializePages(data.pages,data.ordinal);
 // Only the editor's atomic restore API opts in. The new live table is
 // independent and mutable; only the private immutable page directory
 // is shared. Normal materialize() callers get an unregistered copy.
 if(adopt){
  tables.set(table,{kind:data.kind,snapshot:null,dirty:new Set(),undo:value,undoDirty:new Set()});undoAdoptions++;
 }
 return table;
}
// This is an internal transport envelope, not a campaign field or disk
// schema. Registered terrain dictionaries only contain numbers or voxel
// columns, so the reserved envelope shape is not a valid live table.
const saveViews=new WeakMap(),saveTag='brumeSparsePagesV1';
export function sparseSaveSnapshot(table){
 const marker=sparseUndoSnapshot(table);if(!marker)return null;
 if(saveViews.has(marker))return saveViews.get(marker);
 const pages=undoTables.get(marker).pages;
 // Pages are owned by the persistent undo table. Every subsequent edit
 // copies the affected Map and directory before writing, never this view.
 const view=Object.freeze({[saveTag]:true,pages:Object.freeze(pages)});
 saveViews.set(marker,view);return view;
}
const isSaveView=value=>plain(value)&&value[saveTag]===true&&Array.isArray(value.pages)&&value.pages.length===PAGE_COUNT;
export function hasSparseSavePages(world){
 return (world?.maps||[]).some(map=>Object.keys(kinds).some(field=>isSaveView(map?.[field])));
}
export function createSparseSaveDecoder(){
 const cache=new WeakMap();
 function decode(view){
  if(cache.has(view))return cache.get(view);
  for(const page of view.pages){
   if(page===undefined)continue;
   if(!(page instanceof Map))throw Error('Invalid sparse save page');
   for(const [key,e]of page)if(typeof key!=='string'||!e||!Number.isSafeInteger(e.order)||e.order<0||!own(e,'value'))throw Error('Invalid sparse save entry');
  }
  const value=materializePages(view.pages);cache.set(view,value);return value;
 }
 return world=>{
  if(!Array.isArray(world?.maps))return world;
  let maps=null;
  for(let i=0;i<world.maps.length;i++){
   const map=world.maps[i];if(!map)continue;let next=null;
   for(const field in kinds)if(isSaveView(map[field])){next??={...map};next[field]=decode(map[field]);}
   if(next){maps??=world.maps.slice();maps[i]=next;}
  }
  return maps?{...world,maps}:world;
 };
}
export function sparseHistoryStats(){return {historySparseBuilds:builds,historySparseHits:hits,historySparsePatchedKeys:patched,historySparseResets:resets,historySparseDeltaKeys:deltaKeys,historyUndoPageBuilds:undoBuilds,historyUndoPageHits:undoHits,historyUndoPagesCopied:undoPages,historyUndoKeysPatched:undoKeys,historyUndoPageAdoptions:undoAdoptions,historyUndoDenseRestores:undoDenseRestores,historyUndoSortedRestores:undoSortedRestores};}
