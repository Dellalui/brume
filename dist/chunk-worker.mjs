import {buildNaturalChunk} from './chunk-worker-data.mjs';
let generatorKey='',generator=null;
if(typeof self!=='undefined'&&typeof self.postMessage==='function'&&typeof document==='undefined'){
 self.onmessage=({data})=>{
  try{
   const {serial,payload}=data,key=JSON.stringify(payload.map.terrainGenerator);
   if(key!==generatorKey){generatorKey=key;generator=payload.map.terrainGenerator}else payload.map.terrainGenerator=generator;
   const result=buildNaturalChunk(payload);
   self.postMessage({serial,result},result.samples?[result.samples.buffer]:[]);
  }catch(error){self.postMessage({serial:data.serial,error:String(error)})}
 };
}
