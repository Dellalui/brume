// Live server receives immutable static geometry only on a full host
// snapshot, and a fresh actor array on each successful host sync.
import * as W from '../dist/world.mjs';
export function createLiveSightIndex(statics){
 const staticByLevel=new Map(),combined=new Map();let actors=[],objects=null;
 function walls(level){
  if(combined.has(level))return combined.get(level);
  let fixed=staticByLevel.get(level);
  if(!fixed){fixed=W.obstacles({objects:statics},'blocksSight',level);staticByLevel.set(level,fixed);}
  const dynamic=W.obstacles({objects:actors},'blocksSight',level);
  // Reuse the array identity, including world's WeakMap spatial index, when
  // actors do not contribute any sight obstacles.
  const all=dynamic.length?fixed.concat(dynamic):fixed;combined.set(level,all);return all;
 }
 return {update(next,full){actors=next;objects=full;combined.clear();},matches(full){return objects===full;},actors:()=>actors,walls};
}
