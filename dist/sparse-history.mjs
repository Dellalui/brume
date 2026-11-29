// Opt-in journal for editor-owned sparse terrain records. The live
// dictionaries remain mutable, plain and structured-clone compatible.
// Only the immutable snapshots are shared. Every in-place writer of these
// fields must mark its exact key; arbitrary external edits use reset().
const worlds=new WeakSet(),tables=new WeakMap(),unsupported=new WeakSet(),parents=new WeakMap();
const kinds={blocks:'columns',blockHeights:'numbers',ground:'numbers'};
const own=(o,k)=>Object.hasOwn(o,k);
const plain=o=>!!o&&typeof o==='object'&&!Array.isArray(o)&&(Object.getPrototypeOf(o)===Object.prototype||Object.getPrototypeOf(o)===null);
const put=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,configurable:true,writable:true});
let builds=0,hits=0,patched=0,resets=0,deltaKeys=0;
export function enableSparseHistory(world){worlds.add(world);return world;}
export function registerSparseHistory(world){
 if(!worlds.has(world))return;
 for(const map of world.maps||[])for(const field in kinds){
  const table=map[field];if(!plain(table)||unsupported.has(table))continue;
  const old=tables.get(table),kind=kinds[field];
  if(old&&old.kind!==kind){tables.delete(table);unsupported.add(table);continue;}
  if(!old)tables.set(table,{kind,snapshot:null,dirty:new Set()});
 }
}
export function resetSparseHistory(world){
 if(!worlds.has(world))return;
 for(const map of world.maps||[])for(const field in kinds){const table=map[field];if(table&&tables.delete(table))resets++;}
}
export function markSparseKey(table,key){const entry=table&&tables.get(table);if(entry)entry.dirty.add(String(key));}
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
export function sparseHistoryStats(){return {historySparseBuilds:builds,historySparseHits:hits,historySparsePatchedKeys:patched,historySparseResets:resets,historySparseDeltaKeys:deltaKeys};}
