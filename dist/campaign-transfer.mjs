import * as W from './world.mjs';
import {npcImageURL} from './npc-presets.mjs';
export const CAMPAIGN_FORMAT='brume-campaign',CAMPAIGN_VERSION=1,MAX_CAMPAIGN_BYTES=128*1024*1024;
const forbidden=new Set(['__proto__','constructor','prototype']);
export function safeKey(k){return typeof k==='string'&&!forbidden.has(k);}
export function assertSafeJSON(value){
 const stack=[[value,0]];let count=0;
 while(stack.length){const [v,depth]=stack.pop();
  if(++count>8000000||depth>96)throw Error('Campagne trop complexe');
  if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))continue;
  if(!v||typeof v!=='object'||!Array.isArray(v)&&Object.getPrototypeOf(v)!==Object.prototype)throw Error('Valeur JSON invalide');
  if(Array.isArray(v)&&v.length>1000000)throw Error('Liste trop grande');
  for(const [k,item] of Object.entries(v)){if(!safeKey(k))throw Error('Clé interdite');stack.push([item,depth+1]);}
 }
 return value;
}
export function validateWorld(world){
 assertSafeJSON(world);
 const result=W.readSavedWorld({getItem:k=>k==='brumes-v4'?JSON.stringify(world):null,setItem(){throw Error('Invalid world')}});
 if(result.recovered)throw Error('Structure ou version de campagne invalide');
 return result;
}
// Current personal image references in map objects, schematics and appearances.
// Built-in NPC sprites are versioned with the application, not duplicated.
export function campaignImageIds(world){
 const ids=new Set(),stack=[world];
 const add=id=>{if(typeof id==='string'&&id&&!npcImageURL(id)){if(id.length>200||!safeKey(id))throw Error('Identifiant image invalide');ids.add(id);}};
 while(stack.length){const v=stack.pop();if(!v||typeof v!=='object')continue;
  if(Array.isArray(v)){for(const item of v)if(item&&typeof item==='object')stack.push(item);continue;}
  add(v.imageId);add(v.sheetId);
  for(const id of Object.values(v.frames||{}))add(id);
  for(const frames of Object.values(v.frameSets||{}))for(const id of Object.values(frames||{}))add(id);
  for(const item of Object.values(v))if(item&&typeof item==='object')stack.push(item);
 }
 return [...ids].sort();
}
export function validateImageData(data){
 if(typeof data!=='string'||data.length>96*1024*1024||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(data))throw Error('Image non prise en charge ou trop grande');
 return data;
}
export function validateCampaign(bundle){
 if(bundle?.format!==CAMPAIGN_FORMAT||bundle.version!==CAMPAIGN_VERSION||!Array.isArray(bundle.images))throw Error('Format de campagne inconnu');
 validateWorld(bundle.world);
 const seen=new Set(),required=new Set(campaignImageIds(bundle.world));
 for(const item of bundle.images){if(!item||typeof item.id!=='string'||!required.has(item.id)||seen.has(item.id))throw Error('Référence image invalide ou dupliquée');validateImageData(item.data);seen.add(item.id);}
 if(seen.size!==required.size)throw Error('Campagne incomplète : image personnelle manquante');
 return bundle;
}
export async function buildCampaignBundle(world,getImage){
 // Capture the current state before the first await, including unsaved edits.
 const snapshot=JSON.parse(JSON.stringify(world));validateWorld(snapshot);
 const images=[];
 for(const id of campaignImageIds(snapshot)){const data=await getImage(id);if(!data)throw Error('Image personnelle manquante : '+id);images.push({id,data:validateImageData(data)});}
 const bundle={format:CAMPAIGN_FORMAT,version:CAMPAIGN_VERSION,world:snapshot,images};
 return bundle;
}
export async function readCampaignFile(file){
 if(!file||file.size>MAX_CAMPAIGN_BYTES)throw Error('Fichier absent ou supérieur à 128 Mio');
 return validateCampaign(JSON.parse(await file.text()));
}
export async function downloadCampaign(world,getImage,{document:doc=globalThis.document}={}){
 const bundle=await buildCampaignBundle(world,getImage),blob=new Blob([JSON.stringify(bundle)],{type:'application/json'});
 if(blob.size>MAX_CAMPAIGN_BYTES)throw Error('Export supérieur à 128 Mio : limite du format actuel');
 const url=URL.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download='campagne-brume-'+new Date().toISOString().slice(0,10)+'.json';doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function createLocalImageStorage(indexedDB,{databaseName='brumes-images'}={}){
 let ready;
 const open=()=>ready??=new Promise((resolve,reject)=>{const r=indexedDB.open(databaseName,1);r.onupgradeneeded=()=>r.result.createObjectStore('images');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Stockage images bloqué'));});
 return {async get(id){const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('images').objectStore('images').get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});},
 async put(id,data){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('images','readwrite');tx.objectStore('images').put(data,id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}};
}
