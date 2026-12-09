// Save state next to the Save button, visible at every width. The status bar
// text (#saveStatus) is hidden under 720 px; this badge keeps the three states
// a game master needs to see there: in progress, saved, failed. A failure
// stays until a later save succeeds, is announced to screen readers
// (role=alert) and offers the campaign export right beside it.
export const SAVE_STATES={saving:'En cours',saved:'Enregistré',failed:'Échec'};

export function saveStateOf(text){
 const t=String(text||'');
 if(/…|en cours/i.test(t))return 'saving';
 if(/impossible|plein|suspendue|échec/i.test(t))return 'failed';
 if(/enregistré/i.test(t))return 'saved';
 return null;
}

export function mountSaveIndicator(doc,{button=doc.getElementById('save'),status=doc.getElementById('saveStatus'),onExport}={}){
 if(!button)return null;
 const badge=doc.createElement('span');badge.id='saveState';badge.className='save-state';badge.hidden=true;
 // Polite updates for routine progress; the failure line below is assertive.
 const live=doc.createElement('span');live.className='save-state-label';live.setAttribute('role','status');live.setAttribute('aria-live','polite');
 const alert=doc.createElement('span');alert.className='sr-only';alert.setAttribute('role','alert');
 const exportButton=doc.createElement('button');exportButton.type='button';exportButton.id='saveFailureExport';exportButton.className='save-state-export';exportButton.textContent='Exporter la campagne';exportButton.hidden=true;
 exportButton.onclick=()=>onExport?.();
 badge.append(live,alert,exportButton);button.after(badge);
 let state=null,detail='';
 function set(next,text=''){
  if(next===state&&text===detail)return;
  const wasFailed=state==='failed';state=next;detail=text;
  badge.hidden=!next;badge.dataset.state=next||'';
  live.textContent=next?SAVE_STATES[next]:'';
  badge.title=text;button.setAttribute('aria-describedby','saveState');
  exportButton.hidden=next!=='failed';
  // Announce a failure once, with the full reason; clear it once resolved.
  if(next==='failed'&&!wasFailed)alert.textContent='Sauvegarde : '+(text||'échec');else if(next!=='failed')alert.textContent='';
 }
 // Mirror every status written by the editor, whatever path wrote it.
 let observer=null;
 if(status&&typeof MutationObserver!=='undefined'){
  observer=new MutationObserver(()=>{const s=saveStateOf(status.textContent);if(s)set(s,status.textContent.trim())});
  observer.observe(status,{childList:true,characterData:true,subtree:true});
 }
 return {element:badge,set,update(text){const s=saveStateOf(text);if(s)set(s,String(text).trim());return s},get state(){return state},dispose(){observer?.disconnect();badge.remove()}};
}
