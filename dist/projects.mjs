import * as W from './world.mjs';
import {DEMO_PROFILES,DEMO_PASSWORD,profileFor,projectName} from './project-profiles.mjs';
import {createLocalProjectCatalog} from './project-catalog.mjs';
import {createProjectAPI,serverProjectMode,readProjectSession,storeProjectSession,clearProjectSession,selectProject} from './project-api.mjs';
import {buildCampaignBundle,readCampaignFile} from './campaign-transfer.mjs';
const $=id=>document.getElementById(id),server=serverProjectMode(),local=server?null:createLocalProjectCatalog(indexedDB);
let session=readProjectSession(server),projects=[],tab='owned',importing=false,sharedProject=null,busy=false;
const demoAdmin=server&&!!document.querySelector('meta[name="brume-demo-admin"][content="true"]');
const modeText=demoAdmin?'SQLite · mode admin de test sur localhost. Données de démonstration séparées. Aucun accès public.':server?'Serveur SQLite · profils fictifs derrière la clé du serveur. Le partage de projet donne un accès d’édition. Le menu Joueurs de l’atelier ouvre une session privée.':'Navigateur autonome · projets enregistrés sur cet appareil. Le partage entre profils est une démonstration locale, pas une transmission Internet.';
$('serverKeyField').hidden=!server;$('serverKey').required=server;$('modeDescription').textContent=modeText;$('projectMode').textContent=modeText;
if(demoAdmin){$('serverKey').value='admin';$('serverKeyHint').textContent='Code de test : admin. Serveur local uniquement.';}else if(server)try{$('serverKey').value=sessionStorage.getItem('brume-server-access')||'';}catch{}
function api(){return createProjectAPI({token:session?.token});}
const message=text=>{$('workspaceStatus').textContent=text||'';};
function showLogin(){session=null;$('loginPanel').hidden=false;$('projectsPanel').hidden=true;$('demoPassword').value=DEMO_PASSWORD;}
function showProjects(){$('loginPanel').hidden=true;$('projectsPanel').hidden=false;$('activeProfile').textContent=profileFor(session.profile).name+' · Démo';}
async function refresh(){
 if(!session)return;
 try{projects=server?await api().list():await local.list(session.profile);showProjects();render();}
 catch(error){if(error.status===401){clearProjectSession();showLogin();}message(error.message);}
}
function render(){
 const owned=projects.filter(p=>p.role==='owner'),shared=projects.filter(p=>p.role!=='owner');$('ownedCount').textContent=owned.length;$('sharedCount').textContent=shared.length;
 $('ownedTab').classList.toggle('active',tab==='owned');$('sharedTab').classList.toggle('active',tab==='shared');$('ownedTab').setAttribute('aria-pressed',String(tab==='owned'));$('sharedTab').setAttribute('aria-pressed',String(tab==='shared'));
 const root=$('projectList');root.replaceChildren();const visible=tab==='owned'?owned:shared;
 if(!visible.length){const empty=document.createElement('div');empty.className='empty';empty.textContent=tab==='owned'?'Aucun projet pour le moment. Créez votre premier univers ou importez une campagne.':'Aucun projet partagé avec ce profil.';if(tab==='owned'){const demo=document.createElement('button');demo.type='button';demo.className='primary demo-launch';demo.id='tryDemoEmpty';demo.textContent='Essayer la campagne de démonstration';demo.onclick=()=>tryDemo(demo);const row=document.createElement('div');row.className='actions';row.append(demo);empty.append(row);}root.append(empty);return;}
 for(const p of visible){
  const card=document.createElement('article');card.className='project-card';const art=document.createElement('div');art.className='project-art';const symbol=document.createElement('span');symbol.textContent='◈';symbol.setAttribute('aria-hidden','true');art.append(symbol);
  const content=document.createElement('div');content.className='project-content';const title=document.createElement('h3');title.textContent=p.name;
  const detail=document.createElement('p');detail.textContent=p.role==='owner'?(p.sharedWith.length?'Partagé · '+p.sharedWith.map(id=>profileFor(id)?.name||id).join(', '):'Privé · Propriétaire'):'Partagé par '+(profileFor(p.owner)?.name||p.owner)+' · Éditeur';
  const actions=document.createElement('div');actions.className='actions';const open=document.createElement('button');open.className='primary';open.textContent='Ouvrir';open.setAttribute('aria-label','Ouvrir '+p.name);open.onclick=()=>selectProject(p.id);actions.append(open);
  if(p.role==='owner'){const share=document.createElement('button');share.textContent='Partager';share.setAttribute('aria-label','Partager '+p.name);share.onclick=()=>openShare(p);actions.append(share);}
  content.append(title,detail,actions);card.append(art,content);root.append(card);
 }
}
$('loginForm').onsubmit=async e=>{
 e.preventDefault();if(busy)return;busy=true;$('loginButton').disabled=true;message('Connexion…');
 try{const profile=$('profile').value,password=$('demoPassword').value;if(!profileFor(profile)||password!==DEMO_PASSWORD)throw Error('Mot de passe de démonstration : demo');
  if(server){const s=await createProjectAPI().login(profile,password,$('serverKey').value.trim());session={server:true,profile:s.profile,token:s.token};}
  else session={server:false,profile};
  storeProjectSession(session);message('');await refresh();
 }catch(error){message(error.message);}finally{busy=false;$('loginButton').disabled=false;}
};
$('logout').onclick=async()=>{if(server&&session?.token)try{await api().logout();}catch{}clearProjectSession();showLogin();message('Déconnecté. Vos projets restent enregistrés.');};
$('ownedTab').onclick=()=>{tab='owned';render();};$('sharedTab').onclick=()=>{tab='shared';render();};
function openCreate(isImport){importing=isImport;$('createTitle').textContent=isImport?'Importer une campagne':'Créer un projet';$('templateField').hidden=isImport;$('fileField').hidden=!isImport;$('campaignFile').required=isImport;$('campaignFile').value='';$('projectName').value='';$('createStatus').textContent='';$('submitCreate').textContent=isImport?'Importer':'Créer';$('createDialog').showModal();$('projectName').focus();}
$('newProject').onclick=()=>openCreate(false);$('importProject').onclick=()=>openCreate(true);$('cancelCreate').onclick=()=>$('createDialog').close();
$('campaignFile').onchange=()=>{if(!$('projectName').value&&$('campaignFile').files[0])$('projectName').value=$('campaignFile').files[0].name.replace(/\.json$/i,'').slice(0,100);};
$('createForm').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;$('submitCreate').disabled=$('cancelCreate').disabled=true;$('createStatus').textContent='Préparation du projet…';
 try{const name=projectName($('projectName').value);let bundle;
  if(importing)bundle=await readCampaignFile($('campaignFile').files[0]);
  else{const world=$('template').value==='demo'?W.defaultWorld():{version:4,active:'world',maps:[W.newMap('world','Premier monde',32,24)],log:[],round:1,turn:0};bundle=await buildCampaignBundle(world,()=>null);}
  if(server)await api().create(name,bundle);else await local.create(session.profile,name,bundle);
  $('createDialog').close();tab='owned';message('Projet enregistré.');await refresh();
 }catch(error){$('createStatus').textContent=error.message;}finally{busy=false;$('submitCreate').disabled=$('cancelCreate').disabled=false;}
};
$('createDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
// One click from the home page or the empty state to a playable campaign: the
// demo world is created as a regular project of the active profile and opened
// straight away. On the login screen it signs in with the selected fictitious
// profile first (same check as the form).
export const DEMO_PROJECT_NAME='Campagne de démonstration';
async function tryDemo(button){
 if(busy)return;busy=true;for(const b of document.querySelectorAll('.demo-launch'))b.disabled=true;message('Préparation de la campagne de démonstration…');
 try{
  if(!session){const profile=$('profile').value,password=$('demoPassword').value;if(!profileFor(profile)||password!==DEMO_PASSWORD)throw Error('Mot de passe de démonstration : demo');
   if(server){const s=await createProjectAPI().login(profile,password,$('serverKey').value.trim());session={server:true,profile:s.profile,token:s.token};}else session={server:false,profile};storeProjectSession(session);}
  const bundle=await buildCampaignBundle(W.defaultWorld(),()=>null);
  const project=server?await api().create(DEMO_PROJECT_NAME,bundle):await local.create(session.profile,DEMO_PROJECT_NAME,bundle);
  message('Ouverture de la campagne de démonstration…');selectProject(project.id);
 }catch(error){message(error.message);busy=false;for(const b of document.querySelectorAll('.demo-launch'))b.disabled=false;}
}
$('tryDemo').onclick=e=>tryDemo(e.currentTarget);$('tryDemoLogin').onclick=e=>tryDemo(e.currentTarget);
function openShare(p){sharedProject=p;$('shareName').textContent=p.name;$('shareStatus').textContent='';renderShares();$('shareDialog').showModal();}
function renderShares(){
 const container=$('shareProfiles');container.replaceChildren();
 for(const target of DEMO_PROFILES.filter(p=>p.id!==session.profile)){
  const label=document.createElement('label');label.className='share-row';const text=document.createElement('span');text.textContent=target.name+' · autoriser l’édition';
  const cb=document.createElement('input');cb.type='checkbox';cb.checked=sharedProject.sharedWith.includes(target.id);cb.setAttribute('aria-label','Autoriser '+target.name);label.append(text,cb);container.append(label);
  cb.onchange=async()=>{const before=!cb.checked;cb.disabled=true;$('shareStatus').textContent='Enregistrement…';try{sharedProject=server?await api().share(sharedProject.id,target.id,cb.checked):await local.share(session.profile,sharedProject.id,target.id,cb.checked);$('shareStatus').textContent=cb.checked?'Accès accordé.':'Accès retiré.';await refresh();}catch(error){cb.checked=before;$('shareStatus').textContent=error.message;}finally{cb.disabled=false;}};
 }
}
$('closeShare').onclick=()=>$('shareDialog').close();
if(session&&profileFor(session.profile))await refresh();else showLogin();
