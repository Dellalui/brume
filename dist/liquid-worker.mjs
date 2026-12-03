import * as W from './world.mjs';
import {createLiquidCache} from './liquid-flow.mjs';
import {reservoirGeometryKey} from './reservoir-frontier.mjs';
// Retain generator identity and its natural chunk cache across snapshots of
// the same geometry. The synchronous solver still compares exact ground
// values and derives the entire hydraulic result, including new banks.
let mirror=null,geometry=null,solve=createLiquidCache();
export function solveReservoirSnapshot(map,mode='mj'){
 const key=reservoirGeometryKey(map);
 if(mirror&&mirror.id===map.id&&geometry===key){
  const generator=mirror.terrainGenerator,chunks=mirror.chunks;
  for(const k of Object.keys(mirror))if(!Object.hasOwn(map,k))delete mirror[k];
  Object.assign(mirror,map,{terrainGenerator:generator,chunks});
 }else{mirror=map;geometry=key;}
 return solve(mirror,W,mode);
}
if(typeof self!=='undefined'&&typeof self.postMessage==='function'&&typeof document==='undefined'){
 self.onmessage=({data})=>{try{const result=solveReservoirSnapshot(data.map,data.mode);self.postMessage({id:data.id,result,proof:solve.proof(mirror)})}catch(error){self.postMessage({id:data.id,error:String(error)})}};
}
