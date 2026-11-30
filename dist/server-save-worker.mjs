import {createSaveReceiver} from './snapshot-delta.mjs';
import {createServerAPI,createRemoteWorldStorage} from './server-storage-client.mjs';
let receive=null,chain=Promise.resolve();
self.onmessage=({data})=>{
 if(data?.init===true){if(receive)return;receive=createSaveReceiver(createRemoteWorldStorage(createServerAPI({token:data.token,baseURL:data.baseURL,projectId:data.projectId})));return;}
 const {id}=data;
 chain=chain.catch(()=>{}).then(async()=>{try{if(!receive)throw Error('Stockage serveur non initialisé');self.postMessage({id,result:await receive(data)});}catch(error){self.postMessage({id,error:String(error)});}});
};
