import {registerSparseHistory,sparseSnapshot} from './sparse-history.mjs';
// History owns immutable snapshots; only changed branches allocate new nodes.
const snapshots=new WeakMap(),immutableNaturalGraphs=new WeakSet();
// Promoted natural trees have packed primitive-only graphs. The live tree
// may be replaced on damage, but a published graph must not be edited in
// place. Share it safely across undo entries rather than cloning or scanning
// tens of thousands of tuples for every ordinary block edit.
function sealNaturalGraph(graph){
 if(!Array.isArray(graph)||immutableNaturalGraphs.has(graph)||!graph.length||graph.length>120||Object.keys(graph).length!==graph.length)return;
 for(let i=0;i<graph.length;i++){
  const node=graph[i];
  if(!Object.hasOwn(graph,i)||!Array.isArray(node)||(node.length!==6&&node.length!==7)||Object.keys(node).length!==node.length)return;
  for(let j=0;j<node.length;j++)if(!Object.hasOwn(node,j)||!(typeof node[j]==='string'||typeof node[j]==='number'&&Number.isFinite(node[j])))return;
 }
 for(const node of graph)Object.freeze(node);
 Object.freeze(graph);immutableNaturalGraphs.add(graph);
}
export const sealedNaturalGraph=graph=>immutableNaturalGraphs.has(graph);
export function captureWorld(world,strict=false){
 registerSparseHistory(world);
 for(const map of world.maps||[])for(const o of map.objects||[])if(o.type==='tree'&&o.naturalTreeSite)sealNaturalGraph(o.treeGraph);
 return capture(world,strict);
}
export function capture(value,strict=false){
 if(!value||typeof value!=='object'||immutableNaturalGraphs.has(value))return value;
 const sparse=sparseSnapshot(value);if(sparse)return sparse;
 const previous=snapshots.get(value),old=previous?.snapshot,array=Array.isArray(value);
 if(strict&&!array&&Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null)throw Error('Non-plain snapshot value');
 // The common unchanged plain-object path does not allocate a key array
 // or clone the old snapshot. Count keys as we verify every live field.
 if(!array&&old){
  let next=null,count=0;for(const k in value)if(Object.hasOwn(value,k)){count++;const raw=value[k],v=raw&&typeof raw==='object'?capture(raw,strict):raw;if(!Object.hasOwn(old,k)||!Object.is(old[k],v)){if(!next)next={...old};Object.defineProperty(next,k,{value:v,writable:true,enumerable:true,configurable:true});}}
  if(count!==previous.count||next){if(!next)next={...old};for(const k in old)if(Object.hasOwn(old,k)&&!Object.hasOwn(value,k))delete next[k];Object.freeze(next);snapshots.set(value,{snapshot:next,count,dense:false});return next;}
  return old;
 }
 const keys=Object.keys(value);
 // Packed trees contain many small dense numeric tuples. Avoid recursive
 // calls for primitives, string-key lookup and hasOwn for every component.
 const dense=array&&keys.length===value.length&&(!keys.length||keys[keys.length-1]===String(value.length-1));
 if(dense&&previous?.dense&&old.length===value.length){
  let next=null;
  for(let i=0;i<value.length;i++){const raw=value[i],v=raw&&typeof raw==='object'?capture(raw,strict):raw;if(next)next[i]=v;else if(old[i]!==v){next=old.slice();next[i]=v;}}
  if(!next)return old;
  Object.freeze(next);snapshots.set(value,{snapshot:next,count:keys.length,dense});return next;
 }
 let next=!old||previous.count!==keys.length||array&&old.length!==value.length?(array?[]:{}):null;
 for(const key of keys){const raw=value[key],v=raw&&typeof raw==='object'?capture(raw,strict):raw;if(next){if(key==='__proto__')Object.defineProperty(next,key,{value:v,writable:true,enumerable:true,configurable:true});else next[key]=v;}else if(old[key]!==v||v===undefined&&!Object.hasOwn(old,key)){next=array?Object.assign(old.slice(),old):{...old};next[key]=v}}
 if(!next)return old;
 if(old)for(const key of Object.keys(old))if(!Object.hasOwn(value,key))delete next[key];
 if(array)next.length=value.length;
 Object.freeze(next);snapshots.set(value,{snapshot:next,count:keys.length,dense});return next;
}
export function materialize(snapshot){return typeof snapshot==='string'?JSON.parse(snapshot):structuredClone(snapshot)}
