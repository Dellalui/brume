import {buildNaturalChunk} from './chunk-worker-data.mjs';
import {fetchNaturalChunk} from './chunk-cache-protocol.mjs';
let generatorKey='',generator=null,remoteRetryAt=0;
if(typeof self!=='undefined'&&typeof self.postMessage==='function'&&typeof document==='undefined'){
 self.onmessage=async({data})=>{
  try{
   const {serial,payload,remote,seedSamples,flow}=data;
   if(remote&&Date.now()>=remoteRetryAt){
    try{const at=performance.now(),{result,source}=await fetchNaturalChunk(remote,payload,{timeout:400});self.postMessage({serial,result,source,remoteMs:performance.now()-at},result.samples?[result.samples.buffer]:[]);return;}
    catch{remoteRetryAt=Date.now()+5000;}
   }
   const key=JSON.stringify(payload.map.terrainGenerator);
   if(key!==generatorKey){generatorKey=key;generator=payload.map.terrainGenerator}else payload.map.terrainGenerator=generator;
   const work={},at=performance.now(),result=buildNaturalChunk(payload,seedSamples,{flow:flow===true,work}),buildMs=performance.now()-at;
   self.postMessage({serial,result,buildMs,...work,source:remote?'local-fallback':'local'},result.samples?[result.samples.buffer]:[]);
  }catch(error){self.postMessage({serial:data.serial,error:String(error)})}
 };
}
