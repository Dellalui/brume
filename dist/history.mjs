// History owns immutable snapshots; only changed branches allocate new nodes.
const snapshots=new WeakMap();
export function capture(value){
 if(!value||typeof value!=='object')return value;
 const previous=snapshots.get(value),old=previous?.snapshot,keys=Object.keys(value),array=Array.isArray(value);
 // Packed trees contain many small dense numeric tuples. Avoid recursive
 // calls for primitives, string-key lookup and hasOwn for every component.
 const dense=array&&keys.length===value.length&&(!keys.length||keys[keys.length-1]===String(value.length-1));
 if(dense&&previous?.dense&&old.length===value.length){
  let next=null;
  for(let i=0;i<value.length;i++){const raw=value[i],v=raw&&typeof raw==='object'?capture(raw):raw;if(next)next[i]=v;else if(old[i]!==v){next=old.slice();next[i]=v;}}
  if(!next)return old;
  Object.freeze(next);snapshots.set(value,{snapshot:next,count:keys.length,dense});return next;
 }
 let next=!old||previous.count!==keys.length||array&&old.length!==value.length?(array?[]:{}):null;
 for(const key of keys){const raw=value[key],v=raw&&typeof raw==='object'?capture(raw):raw;if(next)next[key]=v;else if(old[key]!==v||v===undefined&&!Object.hasOwn(old,key)){next=array?Object.assign(old.slice(),old):{...old};next[key]=v}}
 if(!next)return old;
 if(old)for(const key of Object.keys(old))if(!Object.hasOwn(value,key))delete next[key];
 if(array)next.length=value.length;
 Object.freeze(next);snapshots.set(value,{snapshot:next,count:keys.length,dense});return next;
}
export function materialize(snapshot){return typeof snapshot==='string'?JSON.parse(snapshot):structuredClone(snapshot)}
