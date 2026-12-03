import {sparseChangedKeys,createSparseSaveDecoder} from './sparse-history.mjs';
import {SAVE_CODEC,SAVE_CODEC_PAGED,createCompactSaveCodec} from './compact-save.mjs';
// Immutable history snapshots share unchanged branches. Transport only
// changes, including sparse deletes and reorderings of ID-keyed arrays.
// A missing baseline is never silently interpreted as an empty world.
const own=(o,k)=>Object.hasOwn(o,k);
const object=v=>v!==null&&typeof v==='object';
const put=(o,k,v)=>Object.defineProperty(o,k,{value:v,writable:true,enumerable:true,configurable:true});
function idArray(a){
 if(!Array.isArray(a)||Object.keys(a).length!==a.length)return null;
 const by=new Map();for(let i=0;i<a.length;i++){const o=a[i];if(!own(a,i)||!object(o)||typeof o.id!=='string'||by.has(o.id))return null;by.set(o.id,o);}
 return by;
}
export function snapshotDelta(before,after){
 if(Object.is(before,after))return null;
 // Persistent save pages are Maps of string keys to immutable entries.
 // Changed pages compare only their own keys; unchanged pages are skipped
 // by identity. No probabilistic equality or full-table spread is needed.
 if(before instanceof Map||after instanceof Map){
  if(!(before instanceof Map&&after instanceof Map))return {kind:'replace',value:after};
  const edits=[],removed=[];
  for(const [k,v]of after){if(typeof k!=='string')return {kind:'replace',value:after};if(!before.has(k)||!Object.is(before.get(k),v))edits.push([k,v]);}
  for(const k of before.keys()){if(typeof k!=='string')return {kind:'replace',value:after};if(!after.has(k))removed.push(k);}
  return edits.length||removed.length?{kind:'map',edits,removed}:null;
 }
 if(!object(before)||!object(after)||before instanceof ArrayBuffer||after instanceof ArrayBuffer||ArrayBuffer.isView(before)||ArrayBuffer.isView(after)||Array.isArray(before)!==Array.isArray(after))return {kind:'replace',value:after};
 const array=Array.isArray(after);
 if(array&&(before.length!==after.length||before.some((o,i)=>typeof o?.id==='string'&&o.id!==after[i]?.id))){
  const old=idArray(before),next=idArray(after);
  if(old&&next){const order=[],edits=[];for(const [id,o]of next){order.push(id);const change=old.has(id)?snapshotDelta(old.get(id),o):{kind:'replace',value:o};if(change)edits.push([id,change]);}return {kind:'keyed',order,edits};}
 }
 const edits=[],removed=[];
 const journal=!array?sparseChangedKeys(before,after):null;
 if(journal){for(const k of journal){if(!own(after,k)){if(own(before,k))removed.push(k);continue;}const change=own(before,k)?snapshotDelta(before[k],after[k]):{kind:'replace',value:after[k]};if(change)edits.push([k,change]);}return edits.length||removed.length?{kind:'object',edits,removed}:null;}
 for(const k in after)if(own(after,k)){const change=own(before,k)?snapshotDelta(before[k],after[k]):{kind:'replace',value:after[k]};if(change)edits.push([k,change]);}
 for(const k in before)if(own(before,k)&&!own(after,k))removed.push(k);
 if(!edits.length&&!removed.length&&(!array||before.length===after.length))return null;
 return {kind:array?'array':'object',edits,removed,...(array?{length:after.length}:{})};
}
export function applySnapshotDelta(before,delta){
 if(delta===null)return before;
 if(delta.kind==='replace')return delta.value;
 if(delta.kind==='map'){
  if(!(before instanceof Map))throw Error('Invalid save page baseline');
  const next=new Map(before);for(const k of delta.removed)next.delete(k);for(const [k,v]of delta.edits)next.set(k,v);return next;
 }
 if(delta.kind==='keyed'){
  const old=idArray(before);if(!old)throw Error('Invalid keyed snapshot baseline');
  const edits=new Map(delta.edits);
  return delta.order.map(id=>{if(!old.has(id)&&!edits.has(id))throw Error('Missing snapshot object');return edits.has(id)?applySnapshotDelta(old.get(id),edits.get(id)):old.get(id);});
 }
 if(!object(before)||Array.isArray(before)!==(delta.kind==='array')||!['array','object'].includes(delta.kind))throw Error('Invalid snapshot baseline');
 const next=Array.isArray(before)?Object.assign(before.slice(),before):{...before};
 for(const k of delta.removed)delete next[k];
 for(const [k,d]of delta.edits)put(next,k,applySnapshotDelta(before[k],d));
 if(delta.kind==='array')next.length=delta.length;return next;
}
export function createSaveReceiver(storage){
 let baseline=null,id=null,codec=null;
 const decoder=createCompactSaveCodec({decode:true}),decodePages=createSparseSaveDecoder();
 return async function receive(message){
  const {op,world,mapId,camera,patch}=message;
  if(op==='save'||op==='delta'){
   let next;
   if(op==='delta'){if(id===null||message.baseId!==id||(message.codec??null)!==codec)throw Error('Snapshot baseline expired');next=applySnapshotDelta(baseline,message.delta);}
   else next=world;
   baseline=null;id=null;codec=null;
   if(message.codec!=null&&message.codec!==SAVE_CODEC&&message.codec!==SAVE_CODEC_PAGED)throw Error('Unknown save codec');
   const decoded=message.codec==null?next:decoder.transform(next);
   const result=await storage.save(message.codec===SAVE_CODEC_PAGED?decodePages(decoded):decoded);baseline=next;id=message.id;codec=message.codec??null;return result;
  }
  // These checkpoints do not alter the last acknowledged transport
  // snapshot. Future deltas still reconstruct a complete current world.
  if(op==='load'){baseline=null;id=null;codec=null;return storage.load();}
  if(op==='camera')return storage.saveCamera(mapId,camera);
  if(op==='forest')return storage.saveForest(mapId,patch);
  throw Error('Unknown storage operation');
 };
}
