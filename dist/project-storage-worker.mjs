import {createWorldStorage} from './world-storage.mjs';
import {createSaveReceiver} from './snapshot-delta.mjs';
import {localProjectNames} from './project-profiles.mjs';
let receive,chain=Promise.resolve();
self.onmessage=({data})=>{
 if(data?.init===true){if(receive)return;receive=createSaveReceiver(createWorldStorage(self.indexedDB,{detached:true,databaseName:localProjectNames(data.projectId).world}));return;}
 const {id}=data;chain=chain.catch(()=>{}).then(async()=>{try{if(!receive)throw Error('Projet non initialisé');self.postMessage({id,result:await receive(data)});}catch(error){self.postMessage({id,error:String(error)});}});
};
