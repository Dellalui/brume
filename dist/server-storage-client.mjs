import {snapshotDelta} from './snapshot-delta.mjs';
import {captureWorld,capture} from './history.mjs';
import {cameraCheckpoint,forestCheckpoint} from './server-checkpoints.mjs';
const jsonCopy=value=>JSON.parse(JSON.stringify(value));
export function createServerAPI({token,baseURL=globalThis.location?.origin,fetchImpl=globalThis.fetch,timeout=120000,projectId=null}){
 if(!token||!baseURL)throw Error('Clé serveur nécessaire');
 async function request(path,method='GET',body){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
  try{
   const response=await fetchImpl(new URL((projectId?'/api/projects/'+encodeURIComponent(projectId)+'/storage/':'/api/storage/')+path,baseURL),{method,headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),signal:controller.signal,cache:'no-store',credentials:'omit'});
   const result=await response.json();
   if(!response.ok){const error=Error(result.error||'Erreur serveur '+response.status);error.status=response.status;throw error;}
   return result;
  }finally{clearTimeout(timer);}
 }
 return {load:()=>request('world'),save:body=>request('world','PUT',body),camera:body=>request('camera','PATCH',body),forest:body=>request('forest','PATCH',body),importCampaign:(bundle,expected)=>request('import','POST',{bundle,expected}),images:{async get(id){return (await request('image/'+encodeURIComponent(id))).data;},put:(id,data)=>request('image/'+encodeURIComponent(id),'PUT',{data})}};
}
export function createRemoteWorldStorage(api){
 let revision=null,previous=null,chain=Promise.resolve(),blocked=false;
 const serial=fn=>{const job=chain.catch(()=>{}).then(fn);chain=job;return job;};
 function requireRevision(){if(blocked||revision===null)throw Error('Stockage serveur non initialisé ou révision perdue : exportez puis rechargez');}
 async function send(operation,next){
  requireRevision();
  try{const result=await operation(revision);revision=result.revision;previous=next;return result;}
  catch(error){
   // A response may be lost after the commit. Never retry by silently adopting
   // a newer revision or switch to IndexedDB. A reload is explicit.
   if(error.status===409||!error.status||error.status>=500)blocked=true;
   throw error;
  }
 }
 return {kind:'server',load(){return serial(async()=>{if(blocked)throw Error('Révision serveur perdue : rechargez Brume');const state=await api.load();revision=state.revision;previous=state.world;return structuredClone(previous);});},
 save(world){const snapshot=captureWorld(world,true);return serial(async()=>{requireRevision();const next=jsonCopy(snapshot);const delta=previous?snapshotDelta(previous,next):null;return send(expected=>api.save(previous?{expected,delta}:{expected,world:next}),next);});},
 saveCamera(mapId,camera){const snapshot=capture(camera,true);return serial(async()=>{requireRevision();const value=jsonCopy(snapshot),next=cameraCheckpoint(previous,mapId,value);return send(expected=>api.camera({expected,mapId,camera:value}),next);});},
 saveForest(mapId,patch){const snapshot=capture(patch,true);return serial(async()=>{requireRevision();const value=jsonCopy(snapshot),next=forestCheckpoint(previous,mapId,value);return send(expected=>api.forest({expected,mapId,patch:value}),next);});}};
}
