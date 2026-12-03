import {readProjectSession} from './project-api.mjs';
import {createPlayAPI} from './play-api.mjs';
import {PLAY_VERSION,PLAY_POLL_MS,inviteURL,validPoint} from './play-protocol.mjs';
import * as W from './world.mjs';
import {portalHostTargets,portalHostStamp,portalHostActors} from './portal-player-view.mjs';
const $=id=>document.getElementById(id);
export function mountPlayHost({project,getState,onCommands,onPings,onStop}){
 const button=$('playSessionButton');if(!button||!project||project.role!=='owner'||!readProjectSession(true)?.token)return null;
 const session=readProjectSession(true),api=createPlayAPI({token:session.token,projectId:project.id}),key='brume-play-host:'+project.id;
 let host=sessionStorage.getItem(key);if(!/^[a-f0-9]{32}$/.test(host||'')){host=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');sessionStorage.setItem(key,host);}
 let running=false,timer=null,flight=null,lastMap=null,lastStamp=null,result=null,queuedPings=[],lastListKey='',busy=false,initialized=false,lastPortalStamp=null,lastPortalActors=null,lastPortalAt=-Infinity;
 const links=new Map(),dialog=$('playSessionDialog'),status=t=>{$('playSessionStatus').textContent=t;};
 const call=(action,body={})=>api(action,{...body,host});
 function render(forceSettings=false){
  if(!result||!dialog.open)return;
  // An in-flight poll can finish while a checkbox mutation is waiting.
  // Do not overwrite the user's optimistic state with the old response.
  if(!busy||forceSettings)for(const k of ['health','bars','names'])$('play-'+k).checked=result.settings?.[k]!==false;
  const {map:m,actors}=getState(),heroes=(actors||m.objects).filter(o=>o.type==='hero'&&o.visible!==false&&!o.secret),stamp=JSON.stringify([result.invites,heroes.map(o=>[o.id,o.name]),m.id]);
  if(stamp===lastListKey)return;lastListKey=stamp;const root=$('playInviteList');root.replaceChildren();
  for(const g of result.invites||[]){
   const row=document.createElement('div');row.className='play-invite-row';const info=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('small');name.textContent=g.name;meta.textContent=g.online?'Connecté':'Hors ligne';info.append(name,meta);
   const select=document.createElement('select');select.setAttribute('aria-label','Personnage de '+g.name);
   const empty=document.createElement('option');empty.value='';empty.textContent='En attente de personnage';select.append(empty);
   if(g.actor_id&&g.map_id!==m.id){const other=document.createElement('option');other.value='__other';other.textContent='Personnage sur une autre carte';select.append(other);}
   for(const o of heroes){const opt=document.createElement('option');opt.value=o.id;opt.textContent=o.name;opt.disabled=(result.invites||[]).some(a=>a.id!==g.id&&a.map_id===m.id&&a.actor_id===o.id);select.append(opt);}
   select.value=g.map_id===m.id?(g.actor_id||''):g.actor_id?'__other':'';
   select.onchange=()=>{if(select.value!=='__other')mutate('assign',{id:g.id,actorId:select.value||null});};
   const actions=document.createElement('div'),copy=document.createElement('button'),revoke=document.createElement('button');copy.type=revoke.type='button';copy.textContent=links.has(g.id)?'Copier le lien':'Nouveau lien';revoke.textContent='Révoquer';copy.onclick=async()=>{if(links.has(g.id))showLink(links.get(g.id));else if(confirm('Créer un nouveau lien invalide l’ancien. Continuer ?'))await mutate('rotate',{id:g.id});};revoke.onclick=()=>{if(confirm('Retirer l’accès de '+g.name+' ?'))mutate('revoke',{id:g.id});};actions.append(copy,revoke);row.append(info,select,actions);root.append(row);
  }
  if(!root.children.length){const p=document.createElement('p');p.textContent='Aucun joueur invité. Créez un lien individuel.';root.append(p);}
 }
 function showLink(token){try{const url=inviteURL($('playAddress').value.trim(),token);$('playInviteLink').value=url;$('playLinkRow').hidden=false;$('playInviteLink').select();status('Lien prêt. Copiez-le et transmettez-le uniquement au joueur.');}catch(e){status(e.message);}}
 async function mutate(action,body){
  if(busy||!running)return;busy=true;
  try{await flight;const next=await call(action,body);if(next.token){links.set(next.id,next.token);showLink(next.token);}if(action==='revoke'){links.delete(body.id);$('playInviteLink').value='';$('playLinkRow').hidden=true;}result={...result,...next};lastListKey='';render(true);if(!next.token)status('Session mise à jour.');}
  catch(e){lastListKey='';render(true);status(e.message);}finally{busy=false;}
 }
 async function tick(){
  if(!running)return;
  if(busy){timer=setTimeout(tick,PLAY_POLL_MS);return;}
  let failed=false;
  {
   const s=getState(),m=s.map,stamp=s.stamp,full=lastMap!==m||lastStamp!==stamp,pings=queuedPings.splice(0,8);
   let portalUpdate={},portalStamp=lastPortalStamp,portalActorsStamp=lastPortalActors;
   const at=performance.now();
   if(full||at-lastPortalAt>=250){
    const targets=portalHostTargets(m,s.maps||[m]);portalStamp=m.id+'|'+portalHostStamp(targets);
    if(portalStamp!==lastPortalStamp){portalUpdate.portalMaps=targets;}
    const actors=portalHostActors(targets);portalActorsStamp=JSON.stringify(actors);
    if(portalStamp!==lastPortalStamp||portalActorsStamp!==lastPortalActors)portalUpdate.portalActors=actors;
    lastPortalAt=at;
   }
   flight=call('sync',{...portalUpdate,version:PLAY_VERSION,paced:true,resetWalks:!initialized,walkAcks:s.walkAcks||[],mapId:m.id,...(full?{map:m}:{}),actors:s.actors||m.objects.filter(W.character),environment:m.environment,lighting:m.lighting,combat:m.combat||null,current:s.current||null,round:s.round,effectsVisible:m.effectsVisible!==false,effects:m.effects||[],effectClock:Date.now(),impacts:s.impacts||[],pings});
   try{const next=await flight;if(!running)return;if(next.needMap){lastMap=null;lastStamp=null;lastPortalStamp=null;lastPortalActors=null;queuedPings.unshift(...pings);}
    else{initialized=true;lastMap=m;lastStamp=stamp;lastPortalStamp=portalStamp;lastPortalActors=portalActorsStamp;result=next;onCommands(next.commands,next.invites,next.walkBatches||[]);onPings(next.pings,m.id);render();if(dialog.open&&!busy&&!$('playInviteLink').value)status('Session active · '+(next.invites||[]).filter(g=>g.online).length+' joueur(s) connecté(s).');}
   }catch(e){failed=true;lastMap=null;lastStamp=null;lastPortalStamp=null;lastPortalActors=null;onStop();status(e.status===400&&/Version/.test(e.message)?'Version de partie incompatible : mettez Brume à jour, redémarrez le serveur puis rechargez le MJ.':e.message);if(e.status===401||e.status===403||e.status===400&&/Version/.test(e.message)){running=false;}}
   finally{flight=null;}
  }
  // The server paces successful sync requests. A hidden MJ tab no longer
  // needs requestAnimationFrame or a throttled interval to simulate walking.
  if(running){if(failed)timer=setTimeout(tick,500);else void tick();}
 }
 function start(){if(running)return;running=true;initialized=false;lastMap=null;lastStamp=null;lastPortalStamp=null;lastPortalActors=null;lastPortalAt=-Infinity;tick();}
 async function stop(){running=false;clearTimeout(timer);onStop();try{await flight;await call('close');}catch{}result=null;lastMap=null;lastStamp=null;status('Session arrêtée. Les invitations sont conservées.');}
 button.hidden=false;$('playAddress').value=location.origin;
 button.onclick=()=>{if(document.pointerLockElement)document.exitPointerLock?.();dialog.showModal();start();lastListKey='';render();};
 $('playClose').onclick=()=>dialog.close();$('playStop').onclick=stop;$('playStart').onclick=start;
 $('playInviteForm').onsubmit=e=>{e.preventDefault();const name=$('playGuestName').value.trim();if(name){mutate('invite',{name});$('playGuestName').value='';}};
 $('playCopyLink').onclick=async()=>{const text=$('playInviteLink').value;if(!text)return;try{await navigator.clipboard.writeText(text);status('Lien copié.');}catch{$('playInviteLink').select();status('Copiez le lien sélectionné avec Ctrl+C.');}};
 for(const k of ['health','bars','names'])$('play-'+k).onchange=()=>mutate('settings',{settings:Object.fromEntries(['health','bars','names'].map(k=>[k,$('play-'+k).checked]))});
 window.addEventListener('pagehide',()=>{running=false;clearTimeout(timer);onStop();});
 return {ping(p){if(!running||!validPoint(p))return false;queuedPings.push(p);if(queuedPings.length>8)queuedPings.shift();return true;},get running(){return running;}};
}
