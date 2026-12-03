import {createLocalProjectCatalog} from './project-catalog.mjs';
import {createProjectAPI,readProjectSession,PROJECT_SELECTION_KEY} from './project-api.mjs';
import {localProjectNames,validProjectId,profileFor} from './project-profiles.mjs';
import {createServerAPI,createRemoteWorldStorage} from './server-storage-client.mjs';
import {createWorkerWorldStorage} from './world-save-client.mjs';
import {createWorldStorage} from './world-storage.mjs';
import {createLocalImageStorage,validateWorld} from './campaign-transfer.mjs';
import {capture} from './history.mjs';
import {moduleWorkerURL} from './module-worker-url.mjs';

async function acquireLocalLock(id){
 if(!navigator.locks)return; // Local demo on non-secure origins: only one editor is supported.
 await new Promise((resolve,reject)=>{
  navigator.locks.request('brume-project:'+id,{ifAvailable:true},lock=>{
   if(!lock){reject(Error('Ce projet est déjà ouvert dans un autre onglet. Fermez-le avant de continuer.'));return;}
   resolve();return new Promise(()=>{}); // released on navigation / document destruction
  }).catch(reject);
 });
}
function localGuard(storage,check){
 let chain=Promise.resolve();
 const serial=fn=>{const job=chain.catch(()=>{}).then(async()=>{await check();return fn();});chain=job;return job;};
 return {kind:'project-local',load:()=>serial(()=>storage.load()),save(world){const prepared=storage.prepareSave(world);return serial(()=>storage.savePrepared(prepared));},saveCamera(id,camera){const value=capture(camera,true);return serial(()=>storage.saveCamera(id,value));},saveForest(id,patch){const value=capture(patch,true);return serial(()=>storage.saveForest(id,value));},stats:()=>storage.stats?.(),dispose:()=>storage.dispose?.()};
}
export async function startProjectStorage(server){
 const session=readProjectSession(server),projectId=sessionStorage.getItem(PROJECT_SELECTION_KEY);
 if(!session||!profileFor(session.profile)||!validProjectId(projectId))throw Error('Ouvrez un projet depuis Mes projets.');
 let project,storage,images;
 if(server){
  project=await createProjectAPI({token:session.token}).get(projectId);
  const api=createServerAPI({token:session.token,projectId});
  const factory=()=>{const worker=new Worker(moduleWorkerURL('server-save-worker.mjs'),{type:'module'});worker.postMessage({init:true,token:session.token,baseURL:location.origin,projectId});return worker;};
  storage=createWorkerWorldStorage(undefined,{factory,recoverLocalDelta:false,fallbackFactory:()=>createRemoteWorldStorage(api)});storage.kind='server';storage.chunkServer={token:session.token,baseURL:location.origin,projectId};images=api.images;
 }else{
  const catalog=createLocalProjectCatalog(indexedDB),check=()=>catalog.get(session.profile,projectId);
  project=await check();await acquireLocalLock(projectId);
  const names=localProjectNames(projectId),factory=()=>{const worker=new Worker(moduleWorkerURL('project-storage-worker.mjs'),{type:'module'});worker.postMessage({init:true,projectId});return worker;};
  const underlying=createWorkerWorldStorage(indexedDB,{factory,fallbackFactory:()=>createWorldStorage(indexedDB,{databaseName:names.world})});
  storage=localGuard(underlying,check);
  const imageStore=createLocalImageStorage(indexedDB,{databaseName:names.images});
  images={async get(id){await check();return imageStore.get(id);},async put(id,data){await check();return imageStore.put(id,data);}};
 }
 const world=await storage.load();if(!world)throw Error('Campagne absente : ouverture interrompue sans écriture');
 return {project,storage,images,loaded:validateWorld(world)};
}
