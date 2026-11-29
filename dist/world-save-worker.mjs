import {createWorldStorage} from './world-storage.mjs';
import {createSaveReceiver} from './snapshot-delta.mjs';
// Ordered immutable snapshot deltas are expanded on the worker. Existing
// IndexedDB record comparison and atomic writes remain authoritative.
const receive=createSaveReceiver(createWorldStorage(self.indexedDB,{detached:true}));
let chain=Promise.resolve();
self.onmessage=({data})=>{
 const {id}=data;chain=chain.catch(()=>{}).then(async()=>{
  try{self.postMessage({id,result:await receive(data)});}
  catch(error){self.postMessage({id,error:String(error)});}
 });
};
