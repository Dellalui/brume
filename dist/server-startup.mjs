import * as W from './world.mjs';
import {createServerAPI,createRemoteWorldStorage} from './server-storage-client.mjs';
import {buildCampaignBundle,readCampaignFile,createLocalImageStorage,validateWorld} from './campaign-transfer.mjs';
import {createWorkerWorldStorage} from './world-save-client.mjs';
import {moduleWorkerURL} from './module-worker-url.mjs';

function dialog(title,description){
 const d=document.createElement('dialog');d.style.cssText='max-width:min(520px,calc(100vw - 32px));padding:24px;';
 const h=document.createElement('h2');h.textContent=title;const p=document.createElement('p');p.textContent=description;const status=document.createElement('p');status.setAttribute('role','status');
 d.append(h,p,status);document.body.append(d);d.addEventListener('cancel',e=>e.preventDefault());d.showModal();
 return {d,status,close(){d.close();d.remove();}};
}
// The legacy server wizard is not the project catalog. Always provide
// a safe exit, even before a legacy campaign exists or login succeeds.
function startupNavigation(panel){
 const row=document.createElement('div');row.className='row';row.style.marginTop='16px';
 const projects=document.createElement('button');projects.type='button';projects.id='serverBackProjects';projects.textContent='Mes projets';projects.onclick=()=>location.assign('./projects.html');
 const stress=document.createElement('button');stress.type='button';stress.id='serverStressTest';stress.textContent='Stress test';stress.onclick=()=>location.assign('./index.html?stress=1&run=1');
 row.append(projects,stress);panel.d.append(row);
}
async function login(){
 let saved='';try{saved=sessionStorage.getItem('brume-server-access')||'';}catch{}
 if(saved){const api=createServerAPI({token:saved});try{return {token:saved,api,state:await api.load()};}catch(error){if(error.status!==401)throw error;try{sessionStorage.removeItem('brume-server-access');}catch{}}}
 const panel=dialog('Brume · stockage serveur','Saisissez la clé d’accès du serveur. Elle se trouve dans le fichier data/access-token de l’hôte, ou dans BRUME_TOKEN.');
 const form=document.createElement('form'),label=document.createElement('label'),input=document.createElement('input'),submit=document.createElement('button');
 label.textContent='Clé d’accès';input.type='password';input.required=true;input.autocomplete='current-password';input.id='serverAccessToken';if(document.querySelector('meta[name="brume-demo-admin"][content="true"]')){input.value='admin';label.textContent='Code serveur de test (admin)';}label.append(input);submit.textContent='Ouvrir Brume';submit.type='submit';submit.id='serverAccessSubmit';form.append(label,submit);panel.d.append(form);startupNavigation(panel);input.focus();
 return new Promise(resolve=>{form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;panel.status.textContent='Connexion…';try{const token=input.value.trim(),api=createServerAPI({token}),state=await api.load();try{sessionStorage.setItem('brume-server-access',token);}catch{}panel.close();resolve({token,api,state});}catch(error){panel.status.textContent=error.message;submit.disabled=false;}};});
}
async function selectCampaign(api,state,readLocal){
 const replace=!!state.world,explicit=new URL(location.href).searchParams.has('importCampaign');
 if(replace&&!explicit)return;
 const panel=dialog(replace?'Importer une campagne':'Première campagne serveur',replace?'Le remplacement créera automatiquement une sauvegarde de la campagne serveur précédente.':'Importez un fichier Brume, copiez la campagne de ce navigateur ou démarrez la démonstration. Vos anciennes données locales restent intactes.');
 const file=document.createElement('input');file.type='file';file.accept='.json,application/json';file.id='serverCampaignFile';
 const buttons=document.createElement('div');buttons.className='row';panel.d.append(file,buttons);
 return new Promise(resolve=>{
  function add(text,id,action){const b=document.createElement('button');b.type='button';b.textContent=text;b.id=id;buttons.append(b);b.onclick=async()=>{for(const child of buttons.children)child.disabled=true;file.disabled=true;panel.status.textContent='Préparation de la campagne…';try{const bundle=await action();if(bundle){if(replace&&!confirm('Remplacer la campagne serveur ? Une copie de secours sera créée sur le serveur.')){panel.status.textContent='Import annulé.';return;}await api.importCampaign(bundle,state.revision);}const url=new URL(location.href);url.searchParams.delete('importCampaign');history.replaceState(null,'',url);panel.close();resolve();}catch(error){panel.status.textContent='Import impossible : '+error.message;}finally{for(const child of buttons.children)child.disabled=false;file.disabled=false;}};}
  add('Importer le fichier','serverImportFile',()=>readCampaignFile(file.files[0]));
  add('Copier ce navigateur','serverCopyLocal',async()=>{const local=await readLocal();try{if(!local.exists||local.loaded.recovered)throw Error('Aucune campagne locale valide. Depuis GitHub Pages, exportez d’abord votre campagne.');const images=createLocalImageStorage(indexedDB);return await buildCampaignBundle(local.loaded.world,id=>images.get(id));}finally{local.storage?.dispose?.();}});
  if(!replace)add('Démarrer la démonstration','serverStartDemo',()=>buildCampaignBundle(W.defaultWorld(),()=>null));
  else add('Ouvrir sans remplacer','serverKeepCampaign',()=>null);
  startupNavigation(panel);
 });
}
export async function startServerStorage(readLocal){
 const {token,api,state}=await login();await selectCampaign(api,state,readLocal);
 const factory=()=>{const worker=new Worker(moduleWorkerURL('server-save-worker.mjs'),{type:'module'});worker.postMessage({init:true,token,baseURL:location.origin});return worker;};
 // A failure in a worker may fall back to the same API only. Never save a
 // server campaign to localStorage or silently accept a changed revision.
 let storage=createWorkerWorldStorage(undefined,{factory,recoverLocalDelta:false,fallbackFactory:()=>createRemoteWorldStorage(api)}),world;
 try{world=await storage.load();}catch(error){storage.dispose();storage=createRemoteWorldStorage(api);world=await storage.load();}
 if(!world)throw Error('Campagne serveur absente');
 storage.kind='server';storage.chunkServer={token,baseURL:location.origin};
 return {storage,images:api.images,loaded:validateWorld(world)};
}
