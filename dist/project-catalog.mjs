import {requireProfile,projectName,randomProjectId,localProjectNames,projectRole,validProjectId} from './project-profiles.mjs';
import {createWorldStorage} from './world-storage.mjs';
import {createLocalImageStorage,validateCampaign} from './campaign-transfer.mjs';

// One catalog per origin; one independent world and image DB per project.
// Profiles are a UX prototype, not a browser security boundary.
export function createLocalProjectCatalog(indexedDB,{idFactory=randomProjectId}={}){
 let ready;
 const open=()=>ready??=new Promise((resolve,reject)=>{const r=indexedDB.open('brume-project-catalog',1);r.onupgradeneeded=()=>r.result.createObjectStore('projects',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Catalogue local bloqué'));});
 async function list(profile){requireProfile(profile);const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('projects').objectStore('projects').getAll();r.onsuccess=()=>resolve(r.result.filter(p=>projectRole(p,profile)).map(p=>({...p,role:projectRole(p,profile)})).sort((a,b)=>b.created-a.created));r.onerror=()=>reject(r.error);});}
 async function get(profile,id){requireProfile(profile);if(!validProjectId(id))throw Error('Projet invalide');const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('projects').objectStore('projects').get(id);r.onsuccess=()=>{const role=projectRole(r.result,profile);if(!role)reject(Error('Projet inaccessible'));else resolve({...r.result,role});};r.onerror=()=>reject(r.error);});}
 async function create(profile,name,bundle){
  requireProfile(profile);name=projectName(name);validateCampaign(bundle);const id=idFactory(),names=localProjectNames(id);
  const images=createLocalImageStorage(indexedDB,{databaseName:names.images});
  for(const image of bundle.images)await images.put(image.id,image.data);
  const storage=createWorldStorage(indexedDB,{databaseName:names.world});
  await storage.save(bundle.world);
  const project={id,name,owner:profile,sharedWith:[],created:Date.now()},db=await open();
  await new Promise((resolve,reject)=>{const tx=db.transaction('projects','readwrite');tx.objectStore('projects').add(project);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
  return {...project,role:'owner'};
 }
 async function share(profile,id,target,enabled){
  requireProfile(profile);requireProfile(target);
  if(!validProjectId(id)||profile===target||typeof enabled!=='boolean')throw Error('Partage invalide');
  const db=await open();
  return new Promise((resolve,reject)=>{const tx=db.transaction('projects','readwrite'),store=tx.objectStore('projects'),r=store.get(id);let failure,project;
   r.onsuccess=()=>{project=r.result;if(!project||project.owner!==profile){failure=Error('Seul le propriétaire peut gérer le partage');tx.abort();return;}
    const shared=new Set(project.sharedWith);if(enabled)shared.add(target);else shared.delete(target);project={...project,sharedWith:[...shared]};store.put(project);};
   tx.oncomplete=()=>resolve({...project,role:'owner'});tx.onabort=()=>reject(failure||tx.error);tx.onerror=()=>reject(failure||tx.error);
  });
 }
 return {list,get,create,share};
}
