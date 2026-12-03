import {createWorldStorage} from './world-storage.mjs';
import {createSaveReceiver} from './snapshot-delta.mjs';
// This worker can only address disposable stress databases.
let receive=null,chain=Promise.resolve();
self.onmessage=({data})=>{
 if(data?.init===true){if(receive||!/^brumes-stress-v1-[a-zA-Z0-9-]+$/.test(data.databaseName))return;receive=createSaveReceiver(createWorldStorage(self.indexedDB,{detached:true,databaseName:data.databaseName}));return;}
 const {id}=data;chain=chain.catch(()=>{}).then(async()=>{try{if(!receive)throw Error('Stress storage not initialized');self.postMessage({id,result:await receive(data)});}catch(error){self.postMessage({id,error:String(error)});}});
};
