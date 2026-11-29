import {createWorldStorage} from './world-storage.mjs';
// Structured cloning happens at the caller's postMessage. All recursive
// comparisons, partitioning, and IndexedDB writes run on this worker.
const storage=createWorldStorage(self.indexedDB,{detached:true});
let chain=Promise.resolve();
self.onmessage=({data})=>{
 const {id,op,world,mapId,camera,patch}=data;
 chain=chain.catch(()=>{}).then(async()=>{
  try{
   const result=op==='load'?await storage.load():op==='save'?await storage.save(world):op==='camera'?await storage.saveCamera(mapId,camera):op==='forest'?await storage.saveForest(mapId,patch):(()=>{throw Error('Unknown storage operation')})();
   self.postMessage({id,result});
  }catch(error){self.postMessage({id,error:String(error)});}
 });
};
