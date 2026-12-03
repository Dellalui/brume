import * as W from './world.mjs';
import {createWorldStorage} from './world-storage.mjs';
import {createWorkerWorldStorage} from './world-save-client.mjs';
import {startServerStorage} from './server-startup.mjs';
import {startProjectStorage} from './project-startup.mjs';
async function readLocal(){
 let loaded=W.readSavedWorld(localStorage),exists=!!(localStorage.getItem('brumes-v4')||localStorage.getItem('brumes-v1')),storage=null,migrationError=false;
 try{
  storage=createWorkerWorldStorage(indexedDB);let saved;
  try{saved=await storage.load()}catch(error){storage.dispose();storage=createWorldStorage(indexedDB);saved=await storage.load();}
  if(saved){exists=true;const checked=W.readSavedWorld({getItem:key=>key==='brumes-v4'?JSON.stringify(saved):null,setItem(){throw Error('Invalid indexed world')}});if(checked.recovered){migrationError=true;throw Error('Sauvegarde IndexedDB invalide');}loaded=checked;}
 }catch(error){storage?.dispose?.();storage=null;console.warn('Sauvegarde locale de secours utilisée.',error);}
 return {loaded,storage,exists:exists&&!migrationError};
}
// Keep the application inert until the whole editor has initialized and the
// first scheduled scene render can run. A partial import must never accept clicks.
const app=document.getElementById('app');
app.inert=true;
try{
 const server=!!document.querySelector('meta[name="brume-storage"][content="server"]');
 const params=new URL(location.href).searchParams;
 if(params.get('stress')==='1'){
  const {startStressLab}=await import('./stress-bootstrap.mjs');startStressLab(params);
 }else if(params.has('workspace')){
  const result=await startProjectStorage(server);globalThis.brumesProject=result.project;globalThis.brumesWorldStorage=result.storage;globalThis.brumesImageStorage=result.images;globalThis.brumesLoadedWorld=result.loaded;
 }else if(server){
  const result=await startServerStorage(readLocal);
  globalThis.brumesWorldStorage=result.storage;globalThis.brumesImageStorage=result.images;globalThis.brumesLoadedWorld=result.loaded;
 }else{
  const result=await readLocal();globalThis.brumesWorldStorage=result.storage;globalThis.brumesLoadedWorld=result.loaded;
 }
 await import('./editor.mjs');
 await new Promise(resolve=>requestAnimationFrame(resolve));
 app.inert=document.body.dataset.worldLoading==='true';
 document.body.dataset.editorReady='true';
 // Direct hand-off after the editor's native first-paint gate. No endless
 // requestAnimationFrame polling, and no interaction required from the user.
 const stress=globalThis.brumesStress;
 if(stress?.auto){if(typeof stress.start!=='function')throw Error('Macro de test non initialisée');void stress.start();}
}catch(error){
 console.error('Initialisation de Brume impossible',error);
 app.inert=true;
 const webglFailed=error.code==='BRUME_WEBGL_INIT_FAILED';
 document.body.dataset.editorError=webglFailed?'webgl':'startup';
 if(globalThis.brumesStress){globalThis.brumesStress.note('startup',error);document.body.dataset.stressStatus='failed';}
 const notice=document.createElement('div');notice.setAttribute('role','alert');
 notice.style.cssText='position:fixed;inset:0;z-index:9999;display:grid;place-content:center;gap:16px;padding:24px;background:#14231f;color:#eef2e9;text-align:center';
 const title=document.createElement('strong');title.textContent=webglFailed?'WebGL 2 indisponible':'Impossible de démarrer Brume';
 const detail=document.createElement('p');detail.textContent=webglFailed?'Le navigateur n’a pas pu créer la scène 3D. Après une perte de contexte, fermez toutes les fenêtres du navigateur et relancez-le. Vérifiez que l’accélération graphique est active, ou essayez un autre navigateur compatible WebGL 2. Aucune sauvegarde de remplacement n’a été créée.':'Rechargez la page. Aucune sauvegarde de remplacement n’a été créée. '+(error.message||'');
 const reload=document.createElement('button');reload.textContent='Recharger Brume';reload.onclick=()=>{const url=new URL(location.href);url.searchParams.set('reload',Date.now());location.replace(url)};
 const projects=document.createElement('button');projects.textContent='Retour à Mes projets';projects.onclick=()=>location.assign('./projects.html');notice.append(title,detail,reload,projects);document.body.append(notice);
}
