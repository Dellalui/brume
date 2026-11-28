// Memoize a small set of exact snapped tree targets during aiming. The
// real placement always runs construction validation again, with a fresh id.
import {plantSequence} from './tree-types.mjs';
export function createTreePreviewCache(limit=8){
 let previousMap=null,previousObjects=null,scope='',entries=new Map();
 return {get(map,world,item,point,epoch,build){
  const nextScope=JSON.stringify([epoch,map.buildRevision||0,map.blockRevision||0,map.objects.length,plantSequence(world),item]);
  if(map!==previousMap||map.objects!==previousObjects||scope!==nextScope){
   entries.clear();previousMap=map;previousObjects=map.objects;scope=nextScope;
  }
  const normal=point.normal,support=point.placedBlock;
  // A tree is anchored to a grid cell and can only be planted on a top face.
  // Normalize insignificant floating-point ray noise, not real terrain levels.
  const key=JSON.stringify([Math.floor(point.x),Math.floor(point.y),Number.isFinite(point.z)?Math.round(point.z*1e6)/1e6:null,normal?normal.z>=.5?'up':'blocked':'none',!!point.ground,!!point.block,support?.id,support?.baseZ,support?.height]);
  if(entries.has(key)){const result=entries.get(key);entries.delete(key);entries.set(key,result);return result;}
  const result=build();entries.set(key,result);
  if(entries.size>limit)entries.delete(entries.keys().next().value);
  return result;
 }};
}
