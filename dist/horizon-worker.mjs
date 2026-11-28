import {horizonPlan} from './horizon-lod.mjs';
import {indexGroundEdits} from './ground-rectangles.mjs';
let generatorKey='',generator=null;
self.onmessage=({data})=>{
 try{
  const {id,map,radius,quality}=data,key=JSON.stringify(map.terrainGenerator);
  if(key!==generatorKey){generatorKey=key;generator=map.terrainGenerator;}else map.terrainGenerator=generator;
  const region={origin:data.region.origin,chunks:new Set(data.region.chunks)};
  region.cell=(x,y)=>region.chunks.has(Math.floor(x/16)+','+Math.floor(y/16));
  const plan=horizonPlan(map,region,radius,indexGroundEdits(map),quality),transfers=[];
  if(plan.smooth)for(const k of Object.keys(plan.smooth)){const a=k==='indices'?new Uint32Array(plan.smooth[k]):new Float32Array(plan.smooth[k]);plan.smooth[k]=a;transfers.push(a.buffer);}
  self.postMessage({id,plan},transfers);
 }catch(error){self.postMessage({id:data.id,error:String(error)});}
};
