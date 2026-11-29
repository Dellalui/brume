import {buildHorizonFoliageBatches,foliageBatchTransfers,HORIZON_FOLIAGE_PROTOCOL} from './horizon-foliage.mjs';
self.onmessage=({data})=>{
 const {id,protocol,input}=data;
 try{
  if(protocol!==HORIZON_FOLIAGE_PROTOCOL)throw Error('Incompatible horizon foliage protocol');
  for(const batch of buildHorizonFoliageBatches(input))if(batch)self.postMessage({id,protocol,batch},foliageBatchTransfers(batch));
  self.postMessage({id,protocol,done:true});
 }catch(error){self.postMessage({id,protocol,error:String(error)});}
};
