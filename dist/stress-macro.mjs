import {GRAPHICS_PRESET_OPTIONS,GRAPHICS_FIELDS,localGraphicsPatch,writeStressGraphics} from './local-graphics-presets.mjs';
import {THROW_ITEMS,throwConfig} from './throw-effects.mjs';
import {summarizeFrames,forEachTraceCounter,exportTraceReport} from './performance-trace.mjs';
import {STRESS_FIXTURE,STRESS_MAPS as M,STRESS_ORIGIN as O,STRESS_MARKER as P,STRESS_DAM as D,STRESS_PROJECTILE_TARGET as T,STRESS_PROFILES,stressProfile,stressArenaTargets,STRESS_REPEAT_TARGET as R,stressRepeatBlocks,STRESS_GENERATED_MAPS} from './stress-world.mjs';

import {poseGenerated,runGeneratedFlight,runGeneratedJumps,settleGenerated,findStressConstructionSite} from './stress-generated.mjs';

export const STRESS_MACRO='brume-macro-6';
export const STRESS_CATALOG=Object.freeze(THROW_ITEMS.filter(i=>!throwConfig(i).portalTransfer).map(i=>i.preset));
export const STRESS_RIFT_MODES=Object.freeze(['none','impact','linked','map','coordinates']);
export async function runStressCatalog(api,presets,signal){const shots=[];for(const preset of presets){aborted(signal);const shot=await api.fireCatalog(preset,signal);if(shot?.preset!==preset||!(shot.visualSubmissions>0))throw Error('Recette non confirmée : '+preset);shots.push(shot);}return {shots};}
export const STRESS_GENERATED_STEPS=13;
export function stressStageSummary(frames){
 const phases={},counters={},slow={over16_7:0,over33_3:0,over50:0,over100:0,over200:0,over500:0,over1000:0};
 for(const f of frames){
  const n=f.interval??0;if(n>16.7)slow.over16_7++;if(n>33.3)slow.over33_3++;if(n>50)slow.over50++;if(n>100)slow.over100++;if(n>200)slow.over200++;if(n>500)slow.over500++;if(n>1000)slow.over1000++;
  for(const [k,v]of Object.entries(f.phases||{}))if(Number.isFinite(v))phases[k]=Math.max(phases[k]||0,v);
  forEachTraceCounter(f,(k,v)=>{if(Number.isFinite(v))counters[k]=Math.max(counters[k]??-Infinity,v);});
 }
 return {...summarizeFrames(frames),slow,phaseMaxMs:phases,counterMax:counters};
}
const aborted=signal=>{if(signal?.aborted)throw Error('Stress test arrêté');};
// Fixed logical poses with minimum wall-clock pacing: a fast GPU cannot
// complete the whole tour in a fraction of a second. A slow GPU still
// visits every pose, rather than skipping the difficult streaming cells.
export async function playStressPath(api,count,durationMs,signal,pose=null){
 const start=api.now();
 for(let i=0;i<count;i++){
  aborted(signal);if(pose)pose(i,count);await api.frame(signal);
  const due=start+(i+1)*durationMs/count;
  while(api.now()<due){aborted(signal);await api.frame(signal);}
 }
}
const arenaPresets=['meteor','plasma','thunder','shockwave'];
export async function runStressExplosionSequence(api,targets,{intervalMs=2000,offset=0,signal,onShot=()=>{}}={}){
 const shots=[];let next=api.now();
 for(let i=0;i<targets.length;i++){
  const p=targets[i],index=offset+i;
  while(api.now()<next){aborted(signal);await api.frame(signal);}
  aborted(signal);
  if(api.block(p)!=='stone')throw Error('Cible arène absente : '+index);
  const center={x:p.x+.5,y:p.z+.5,z:p.y+.5},angle=index*Math.PI/3;
  const observe=t=>{const a=angle+t*.65;api.pose({x:center.x+10*Math.cos(a),y:8,z:center.z+10*Math.sin(a)},center);};
  observe(0);await api.frame(signal);
  const at=api.now(),preset=arenaPresets[index%arenaPresets.length];
  api.blast({x:center.x,y:center.z,z:center.y},4,preset);
  onShot({index:index+1,at,preset,kind:'salve'});next=at+intervalMs;
  // Keep the explosion in view while effects and destructive transactions
  // overlap. Never issue a catch-up burst after a stalled frame.
  do{aborted(signal);observe(Math.min(1,(api.now()-at)/intervalMs));await api.frame(signal);}while(api.now()<next);
  await api.waitFor(()=>api.block(p)===null,15000,signal,'Explosion sans destruction : '+(index+1));
  shots.push({index:index+1,target:p,preset,scheduledAt:at,confirmedAt:api.now(),destroyed:true});
 }
 return {intervalMs,shots};
}
// Same exact impact point and fixed camera: isolate GPU/VFX overlap from
// terrain streaming, then stress actual edit/mesh/save publication separately.
export async function runStressRepeat(api,{count,intervalMs,destructive=false,signal,onShot=()=>{}}){
 const blocks=stressRepeatBlocks(),point={x:R.x+.5,y:R.y+.5,z:R.z+.5},shots=[];
 const require=(ok,msg)=>{if(!ok)throw Error(msg);};
 await api.waitEffects(signal);
 require(blocks.every(p=>api.block(p)==='stone'),'Cible répétitive initiale incomplète');
 api.pose({x:R.x+.5,y:8,z:R.y-11},{x:point.x,y:point.z,z:point.y});await api.frame(signal);
 const before=api.stats().impactVisualSubmissions,groundBefore=api.ground(R.x,R.y);
 require(Number.isFinite(before),'Compteur de soumissions visuelles indisponible');
 let next=api.now(),rebuilt=0;
 for(let i=0;i<count;i++){
  while(api.now()<next){aborted(signal);await api.frame(signal);}
  aborted(signal);
  if(destructive&&i>0){const missing=blocks.filter(p=>api.block(p)===null);require(missing.length>0,'Aucun bloc à reconstruire');rebuilt+=api.rebuildRepeat(missing);await api.frame(signal);}
  require(blocks.every(p=>api.block(p)==='stone'),'Reconstruction incomplète : '+(i+1));
  const at=api.now(),preset=arenaPresets[i%arenaPresets.length];
  api.blast(point,4,preset,destructive);onShot({index:i+1,at,preset,kind:destructive?'reconstruction':'vfx'});next=at+intervalMs;
  if(destructive)await api.waitFor(()=>api.block(R)===null,15000,signal,'Destruction répétitive absente : '+(i+1));
  shots.push({index:i+1,at,point:{...point},preset,confirmedAt:api.now(),destructive});
  while(api.now()<next){aborted(signal);await api.frame(signal);}
 }
 await api.waitEffects(signal);await api.frame(signal);
 const visualSubmissions=api.stats().impactVisualSubmissions-before;
 require(visualSubmissions>=count,'Effets répétitifs soumis : '+visualSubmissions+'/'+count);
 if(!destructive)require(blocks.every(p=>api.block(p)==='stone')&&api.ground(R.x,R.y)===groundBefore,'Le test VFX a modifié le terrain');
 else require(api.block(R)===null,'Cible finale intacte');
 return {point,count,intervalMs,destructive,visualSubmissions,rebuilt,shots};
}
export async function runStressMacro(api,{profile='standard',loops=1,shield=false,volume=false,signal,onStage=()=>{},onShot=()=>{}}={}){
 profile=stressProfile(profile);loops=loops===3?3:1;const n=STRESS_PROFILES[profile].frames,results=[];
 const check=(condition,message)=>{if(!condition)throw Error(message);};
 const frames=(count=n,fn=null)=>playStressPath(api,count,count*1000/(profile==='quick'?60:30),signal,fn);
 const ready=async()=>api.waitReady(signal);
 const ensure=async id=>{if(api.mapId()!==id){api.switchMap(id);await ready();}};
 const cross=async(id,target)=>{const result=await api.cross(id,signal);check(api.mapId()===target,'Portail '+id+' : carte inattendue');await ready();return result;};
 const step=async(id,fn)=>{
  aborted(signal);const start=api.now();onStage({id,state:'running',start});let value=null,error=null;
  try{value=await fn();aborted(signal);}catch(e){error=String(e?.message||e);}
  const result={id,state:signal?.aborted?'stopped':error?'failed':'passed',start,end:api.now(),value,error};results.push(result);onStage(result);aborted(signal);
 };
 await step('01-demarrage',async()=>{await ready();api.buildMode();await ensure(M.hub);await frames(n,(i,count)=>api.pose({x:32+3*Math.sin(i/count*Math.PI),y:3,z:35-i/count*2},{x:32,y:2,z:24}));return {map:api.mapId()};});
 await step('02-portails-multiples',async()=>{
  await ensure(M.hub);await frames(n,(i,count)=>api.pose({x:32,y:2.5,z:35},{x:32+10*Math.sin(i/count*Math.PI*2),y:2,z:24}));
  await frames(Math.ceil(n/3),()=>api.pose({x:32,y:2.5,z:35},{x:32,y:2,z:24}));check(api.stats().portalViewRenders>0,'Aucune vue de portail rendue');
 });
 await step('03-portail-local-aller-retour',async()=>{await ensure(M.hub);return [await cross('hub-local-in',M.hub),await cross('hub-local-out',M.hub)];});
 await step('04-projectile-portail',async()=>{
  await ensure(M.hub);check(api.block(T)==='stone','Cible de projectile initiale absente');
  api.firePortal('hub-local-in');await api.waitFor(()=>api.block(T)!=='stone',15000,signal,'Le projectile n’a pas détruit la cible après le portail');await frames();return {target:api.block(T)};
 });
 await step('05-foret-chargement',async()=>{await ensure(M.hub);return await cross('hub-forest',M.forest);});
 await step('06-foret-streaming',async()=>{
  await ensure(M.forest);const range=profile==='quick'?64:224;
  await frames(n*2,(i,count)=>{const t=i/(count-1),x=O+Math.sin(t*Math.PI)*range,z=O+18+Math.sin(t*Math.PI*2)*12,y=api.ground(Math.floor(x),Math.floor(z))+13;api.pose({x,y,z},{x:x+(t<.5?16:-16),y:y-5,z:z+8});});
 });
 await step('07-foret-destructions',async()=>{
  await ensure(M.forest);for(let i=0;i<8;i++){const x=O+13+i,y=O+4;api.pose({x,y:api.ground(x,y)+8,z:y+6},{x,y:api.ground(x,y),z:y});api.dig(x,y);await frames(3);}
  api.blast({x:O+20,y:O+4,z:api.ground(O+20,O+4)},4);await api.waitEffects(signal);await frames();
 });
 await step('08-foret-retour',async()=>{await ensure(M.forest);return await cross('forest-hub',M.hub);});
 await step('09-chantier-chargement',async()=>{await ensure(M.hub);return await cross('hub-quarry',M.quarry);});
 await step('10-chantier-orbite',async()=>{
  await ensure(M.quarry);await frames(n*2,(i,count)=>{const a=i/count*Math.PI*2;api.pose({x:46+22*Math.cos(a),y:14,z:45+22*Math.sin(a)},{x:46,y:3,z:45});});
 });
 await step('11-construction-annuler-refaire',async()=>{
  await ensure(M.quarry);api.pose({x:28,y:7,z:22},{x:28,y:0,z:28});
  check(api.block(P)===null,'Marqueur initial non vide');api.place(P,'glass');await frames(8);check(api.block(P)==='glass','Placement absent');
  api.undo();await ready();check(api.block(P)===null,'Annulation incorrecte');api.redo();await ready();check(api.block(P)==='glass','Rétablissement incorrect');
  api.remove(P);await frames(8);check(api.block(P)===null,'Destruction incorrecte');api.place(P,'stone');await frames(8);check(api.block(P)==='stone','Marqueur final incorrect');
  await api.saveBurst();return {marker:api.block(P)};
 });
 await step('12-chantier-impacts',async()=>{
  await ensure(M.quarry);api.pose({x:46,y:16,z:24},{x:46,y:3,z:45});
  const p={x:39,y:39,z:2};check(api.block(p)!==null,'Cible initiale d’impact absente');
  for(const q of [p,{x:46,y:44,z:2},{x:51,y:48,z:2}])api.blast(q,5);
  await api.waitEffects(signal);check(api.block(p)===null,'Impact non appliqué');await frames();
 });
 await step('13-chantier-retour',async()=>{await ensure(M.quarry);return await cross('quarry-hub',M.hub);});
 await step('14-eau-chargement',async()=>{await ensure(M.hub);return await cross('hub-water',M.water);});
 await step('15-eau-digue-reflets',async()=>{
  await ensure(M.water);api.pose({x:43,y:10,z:52},{x:42,y:-1,z:40});await frames();
  check(api.block(D)==='stone','Digue initiale absente');api.remove(D);await frames(12);check(api.block(D)===null,'Digue non ouverte');
  api.dig(42,40);await frames(12);api.place(D,'glass');await frames(12);check(api.block(D)==='glass','Demi-barrage absent');await frames();
 });
 await step('16-eau-tempete',async()=>{
  await ensure(M.water);api.weather('storm');await frames(n*2,(i,count)=>{const a=i/count*Math.PI*2;api.pose({x:43+11*Math.cos(a),y:8,z:42+11*Math.sin(a)},{x:42,y:-1,z:42});});api.weather('fair');await frames();
 });
 await step('17-eau-retour',async()=>{await ensure(M.water);return await cross('water-hub',M.hub);});
 const targets=stressArenaTargets(profile),intervalMs=STRESS_PROFILES[profile].blastIntervalMs;let visualBefore=0;
 await step('17a-arene-entree',async()=>{await ensure(M.hub);const trip=await cross('hub-arena',M.arena);visualBefore=api.stats().impactVisualSubmissions||0;return trip;});
 for(let offset=0;offset<targets.length;offset+=4)await step('17b-arene-salve-'+(offset/4+1),async()=>{
  await ensure(M.arena);return runStressExplosionSequence(api,targets.slice(offset,offset+4),{intervalMs,offset,signal,onShot});
 });
 await step('17c-arene-verification',async()=>{await ensure(M.arena);await api.waitEffects(signal);await frames();const destroyed=targets.filter(p=>api.block(p)===null).length,visuals=(api.stats().impactVisualSubmissions||0)-visualBefore;check(destroyed===targets.length,'Cibles détruites : '+destroyed+'/'+targets.length);check(visuals>=targets.length,'Impacts visuels soumis : '+visuals+'/'+targets.length);return {planned:targets.length,destroyed,visualSubmissions:visuals,intervalMs};});
 const repeat=STRESS_PROFILES[profile];
 await step('17c1-arene-vfx-point-fixe',async()=>{await ensure(M.arena);return runStressRepeat(api,{count:repeat.repeatVisualCount,intervalMs:repeat.repeatVisualIntervalMs,signal,onShot});});
 await step('17c2-arene-destruction-reconstruction',async()=>{await ensure(M.arena);return runStressRepeat(api,{count:repeat.repeatDamageCount,intervalMs:repeat.repeatDamageIntervalMs,destructive:true,signal,onShot});});
 for(let offset=0;offset<STRESS_CATALOG.length;offset+=5)await step('17c3-catalogue-'+(offset/5+1),async()=>{await ensure(M.arena);return runStressCatalog(api,STRESS_CATALOG.slice(offset,offset+5),signal);});
 for(const kind of STRESS_RIFT_MODES)await step('17c4-faille-'+kind,async()=>{await ensure(M.arena);return api.castStressRift(kind,signal);});
 if(shield)await step('17c5-sphere-tp',async()=>{await ensure(M.arena);return api.castStressRift('shield',signal);});
 if(volume)await step('17c6-portail-spherique',async()=>{await ensure(M.arena);return api.castStressVolume(signal);});
 await step('17d-arene-retour',async()=>{await ensure(M.arena);return await cross('arena-hub',M.hub);});
 for(let i=0;i<loops;i++)await step('18-portails-repetition-'+(i+1),async()=>{
  await ensure(M.hub);const trips=[];
  for(const [go,dest,back]of [['hub-quarry',M.quarry,'quarry-hub'],['hub-water',M.water,'water-hub'],['hub-forest',M.forest,'forest-hub']]){trips.push(await cross(go,dest));await frames(Math.ceil(n/3));trips.push(await cross(back,M.hub));}
  return trips;
 });
 // Preserve the five original workloads, then run clean procedural worlds.
 // No portal prewarm or pre-edited ground is used for these cold flights.
 for(const id of STRESS_GENERATED_MAPS){
  const prefix=id===M.naturalForest?'18a-foret-vierge':'18b-atlas';
  const plan=api.generatedPlan(id);
  await step(prefix+'-entree',async()=>{await ensure(id);poseGenerated(api,plan.start);await api.frame(signal);return {plan,initial:await settleGenerated(api,plan.start,signal)};});
  await step(prefix+'-vol-rapide',async()=>{await ensure(id);return runGeneratedFlight(api,plan.route,{speed:plan.speed,signal});});
  await step(prefix+'-retour-chunks',async()=>{await ensure(id);return runGeneratedFlight(api,plan.route.slice().reverse(),{speed:plan.returnSpeed,signal});});
  await step(prefix+'-sauts-lointains',async()=>{await ensure(id);return runGeneratedJumps(api,plan.start,[plan.farDry,plan.farOther,plan.farDry],{dwellMs:plan.jumpDwellMs,signal});});
  await step(prefix+'-publication',async()=>{await ensure(id);poseGenerated(api,plan.farDry);await api.frame(signal);return settleGenerated(api,plan.farDry,signal);});
  await step(prefix+'-construction-impact',async()=>{
   await ensure(id);poseGenerated(api,plan.farDry);await api.frame(signal);
   const site=findStressConstructionSite(api,plan.farDry,'stone',{excavate:true}),p={x:site.x,y:site.y},x=p.x,y=p.y,old=site.ground;
   api.dig(x,y);check(api.ground(x,y)===old-1,'Excavation générée incorrecte');await api.frame(signal);
   const target={x,y,z:Math.ceil(api.ground(x,y))+1};check(api.block(target)===null&&!api.placementError(target,'stone'),'Cible générée occupée après excavation');
   api.place(target,'stone');await api.frame(signal);check(api.block(target)==='stone','Construction générée absente');
   const at=api.now();api.blast({x:x+.5,y:y+.5,z:target.z+.5},4,'meteor');onShot({index:1,at,preset:'meteor',kind:'terrain-généré'});
   const offset=profile==='quick'?32:96,flight=await runGeneratedFlight(api,[p,{x:x+offset,y}],{speed:64,signal});
   await api.waitEffects(signal);check(api.block(target)===null,'Explosion sur terrain généré non appliquée');
   const {target:marker}=findStressConstructionSite(api,{x:x+offset,y},'glass');check(api.block(marker)===null,'Marqueur généré occupé');api.place(marker,'glass');await api.frame(signal);
   api.undo();await ready();check(api.block(marker)===null,'Annulation sur terrain généré incorrecte');api.redo();await ready();check(api.block(marker)==='glass','Rétablissement sur terrain généré incorrect');
   api.recordGeneratedCheck(id,target,marker);
   return {groundBefore:old,groundAfter:api.ground(x,y),target,destroyed:true,marker,flight};
  });
  if(id===M.atlas)await step(prefix+'-eau-naturelle-tempete',async()=>{
   await ensure(id);const p=plan.farOther;check(api.sampleTerrain(p.x,p.y).water!==null,'Site aquatique non généré');
   poseGenerated(api,p);await api.frame(signal);const initial=await settleGenerated(api,p,signal);
   api.weather('storm');try{const flight=await runGeneratedFlight(api,[p,{x:p.x+(profile==='quick'?32:128),y:p.y}],{speed:64,signal});return {initial,flight,waterKind:p.waterKind};}
   finally{if(!signal?.aborted)api.weather('fair');}
  });
 }
 await step('19-sauvegarde-integrite',async()=>{await ensure(M.hub);return await api.saveCheck(signal);});
 await step('20-verification-finale',async()=>{await frames();check(!api.errors().length,'Erreurs navigateur : '+api.errors().length);check(api.stats().portalViewFailures===0,'Échec de rendu de portail');return {errors:api.errors().length};});
 return results;
}
export function mountStressMacro({stress,trace,api,metadata,configure}){
 const params=new URLSearchParams(location.search),shield=params.get('shield')==='on',volume=params.get('volume')==='on',macro=STRESS_MACRO+(shield?'+shield-1':'')+(volume?'+volume-1':'');
 const doc=document,panel=doc.createElement('section');panel.id='stressLab';panel.setAttribute('aria-label','Banc de stress Brume');
 panel.style.cssText='position:fixed;right:12px;top:12px;z-index:1100;max-width:min(440px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;padding:12px;background:#17231fee;color:#e6eee8;border:1px solid #91ad96;border-radius:8px;font:13px system-ui;box-shadow:0 6px 24px #0006;display:grid;gap:8px';
 const title=doc.createElement('strong');title.textContent='BANC DE STRESS · campagne isolée';
 const status=doc.createElement('div');status.id='stressStatus';status.setAttribute('role','status');status.textContent='Chargement du laboratoire · '+stress.profile+' · lancement automatique';
 const controls=doc.createElement('div');controls.style.cssText='display:flex;flex-wrap:wrap;gap:6px;align-items:center';
 const choice=(values,current)=>{const s=doc.createElement('select');for(const [v,label]of values){const o=doc.createElement('option');o.value=v;o.textContent=label;s.append(o);}s.value=current;return s;};
 const profile=choice([['standard','Standard · 48 000 voxels'],['quick','Rapide · vérification']],stress.profile);profile.setAttribute('aria-label','Profil de stress');
 const graphics=choice(GRAPHICS_PRESET_OPTIONS,stress.graphics.mode);graphics.id='stressGraphics';graphics.setAttribute('aria-label','Configuration graphique');
 const settings=doc.createElement('details');const heading=doc.createElement('summary');heading.textContent='Paramètres graphiques personnalisables avant le test';settings.append(heading);const fields=new Map();
 const updateFields=video=>{for(const [key,select] of fields)select.value=String(video[key]);};
 for(const [key,label,options] of GRAPHICS_FIELDS){const row=doc.createElement('label');row.style.cssText='display:flex;justify-content:space-between;gap:8px;margin:4px 0;align-items:center';const name=doc.createElement('span');name.textContent=label;const select=choice(options.map(([v,l])=>[String(v),l]),String(stress.graphics.video[key]));select.id='stressVideo-'+key;select.setAttribute('aria-label',label);fields.set(key,select);select.onchange=()=>{graphics.value='custom';};row.append(name,select);settings.append(row);}
 graphics.onchange=()=>{if(graphics.value!=='custom')updateFields({...stress.graphics.video,...localGraphicsPatch(graphics.value)});};
 const chosenVideo=()=>Object.fromEntries(GRAPHICS_FIELDS.map(([key,,options])=>[key,options.find(([v])=>String(v)===fields.get(key).value)?.[0]]));
 const lockSettings=locked=>{graphics.disabled=locked;for(const select of fields.values())select.disabled=locked;};
 const trees=choice([['organic','Arbres organiques'],['blocks','Blocs historiques (diagnostic)']],stress.trees);trees.setAttribute('aria-label','Génération des arbres');
 const nexus=choice([['off','Nexus OFF · témoin'],['on','Nexus ON · Trinity (par défaut)']],stress.nexus);nexus.id='stressNexus';nexus.setAttribute('aria-label','Optimisation Nexus');
 const loops=choice([['1','1 cycle'],['3','3 cycles']],String(stress.loops));loops.setAttribute('aria-label','Répétitions portails');
 const button=(label,fn)=>{const b=doc.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;b.style.cssText='padding:5px 8px;cursor:pointer';controls.append(b);return b;};
 controls.append(profile,graphics,trees,loops,nexus);
 let controller=null,results=[],complete=false,started=null,finished=null,stage=null,stageFrameCount=0,statusValue='idle',frozenReport=null,initialMetadata=null,initialViewport=null,shotCount=0;
 const totalSteps=19+stress.loops+5+Math.ceil(STRESS_PROFILES[stress.profile].blastCount/4)+STRESS_GENERATED_STEPS+Math.ceil(STRESS_CATALOG.length/5) +STRESS_RIFT_MODES.length+Number(shield)+Number(volume),p=STRESS_PROFILES[stress.profile],totalShots=p.blastCount+p.repeatVisualCount+p.repeatDamageCount+STRESS_GENERATED_MAPS.length;const progress=doc.createElement('progress');progress.max=totalSteps;progress.value=0;progress.style.width='100%';
 const start=button(stress.auto?'Relancer le test':'Démarrer le test',()=>{const u=new URL(location.href);u.searchParams.set('stress','1');u.searchParams.set('profile',profile.value);u.searchParams.set('loops',loops.value);u.searchParams.set('trees',trees.value);u.searchParams.set('nexus',nexus.value);u.searchParams.set('run','1');writeStressGraphics(u.searchParams,graphics.value,chosenVideo());location.assign(u.href);});
 const stop=button('Arrêter',()=>controller?.abort());stop.disabled=true;
 const download=(full)=>{
  const report=makeReport(full),url=URL.createObjectURL(new Blob([JSON.stringify(report)],{type:'application/json'})),a=doc.createElement('a');
  a.href=url;a.download='brume-stress-'+stress.profile+'-'+new Date().toISOString().replace(/[:.]/g,'-')+(full?'-trace':'-resume')+'.json';doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const summaryButton=button('Résumé JSON',()=>download(false)),traceButton=button('Trace JSON',()=>download(true));
 const leave=doc.createElement('a');leave.href='./projects.html';leave.textContent='Retour au menu Mes projets';leave.style.color='#b9e8d0';
 panel.append(title,status,progress,controls,settings,leave);doc.body.append(panel);
 function formatReport(report,full){
  if(full)return report;const {frames,spikes,...summary}=report;return summary;
 }
 function makeReport(full=false,freeze=false){
  if(frozenReport)return formatReport(full?exportTraceReport(frozenReport):frozenReport,full);
  const report=trace.report({seconds:3600,threshold:16.7,includeFrames:full,rawFrames:freeze,metadata:{...(initialMetadata||metadata()),stressFixture:stress.manifest.fixture,stressMacro:macro,nexus:stress.nexus}});
  const all=trace.frames(),retained=all.length;
  const steps=results.map(s=>{const f=all.filter(x=>x.context?.stressStage===s.id);return {...s,summary:f.length===s.recordedFrames?stressStageSummary(f):s.summary,retainedFrames:f.length};});
  const stressResult={schema:2,activeStage:stage,expectedStages:totalSteps,expectedShots:totalShots,shotsFired:shotCount,expectedCatalogShots:STRESS_CATALOG.length,catalogShots:steps.filter(s=>s.id.startsWith('17c3-')&&s.state==='passed').flatMap(s=>s.value?.shots||[]).length,expectedRifts:STRESS_RIFT_MODES.length,riftsPassed:steps.filter(s=>s.id.startsWith('17c4-')&&s.state==='passed').length,fixture:stress.manifest.fixture,macro,shield,volume,profile:stress.profile,trees:stress.trees,nexus:stress.nexus,graphics:stress.graphics.mode,initialVideo:(initialMetadata||metadata()).video,loops:stress.loops,manifest:stress.manifest,status:statusValue,complete,started,finished,startupMs:started===null?null:started-stress.started,steps,errors:stress.errors.slice(),recordedFrames:stress.frames,retainedFrames:retained,traceTruncated:stress.frames>retained,viewport:initialViewport||{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},storage:api.storageStats(),anomalies:steps.flatMap(s=>['portalViewFailures','chunkWorkerFailures','surfacePreflightFailures','portalGpuWarmFailures','liquidWorkerFallbacks','reliefWorkerFallbacks','saveWorkerFallback'].filter(k=>(s.summary?.counterMax?.[k]||0)>0).map(k=>({stage:s.id,counter:k,value:s.summary.counterMax[k]})))};
  return formatReport({...report,stress:stressResult},full);
 }
 globalThis.brumesStressReport=(full=false)=>makeReport(full);
 const block=e=>{if(stress.running&&(!(e.target instanceof Node)||!panel.contains(e.target))){e.preventDefault();e.stopImmediatePropagation();}};
 for(const name of ['keydown','keyup','pointerdown','pointerup','click','wheel'])window.addEventListener(name,block,{capture:true,passive:false});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&stress.running){stress.note('visibility','Onglet masqué pendant le test');controller?.abort();}});
 window.addEventListener('resize',()=>{if(stress.running&&initialViewport&&(innerWidth!==initialViewport.width||innerHeight!==initialViewport.height||devicePixelRatio!==initialViewport.dpr)){stress.note('resize','Fenêtre redimensionnée pendant le test');controller?.abort();}});
 function setStatus(v){statusValue=v;panel.dataset.status=v;document.body.dataset.stressStatus=v;}
 function onStage(event){
  if(event.state==='running'){stage=event.id;stress.stage=stage;stageFrameCount=stress.frames;status.textContent='Scénario '+(results.length+1)+'/'+totalSteps+' · '+stage;return;}
  const f=trace.frames().filter(x=>x.context?.stressStage===event.id);
  const worstFrames=f.slice().sort((a,b)=>(b.interval||0)-(a.interval||0)).slice(0,5).map(x=>({frame:x.frame,now:x.now,interval:x.interval,cpu:x.cpu,gpu:x.gpu,context:x.context,phases:x.phases}));
  results.push({...event,recordedFrames:stress.frames-stageFrameCount,summaryTruncated:f.length<stress.frames-stageFrameCount,summary:stressStageSummary(f),worstFrames});progress.value=results.length;
  status.textContent=(event.state==='passed'?'OK':'ÉCHEC')+' · '+event.id+(event.error?' : '+event.error:'');
 }
 async function run(){
  if(controller)return;
  controller=new AbortController();stress.signal=controller.signal;stress.running=true;start.disabled=profile.disabled=trees.disabled=loops.disabled=nexus.disabled=summaryButton.disabled=traceButton.disabled=true;stop.disabled=false;lockSettings(true);settings.open=false;
  setStatus('running');started=performance.now();
  try{configure();trace.pause(false);trace.reset();stress.frames=0;initialMetadata=metadata();initialViewport={width:innerWidth,height:innerHeight,dpr:devicePixelRatio};await runStressMacro(api,{profile:stress.profile,loops:stress.loops,shield,volume,signal:controller.signal,onStage,onShot:event=>{shotCount++;status.textContent='Explosion '+shotCount+'/'+totalShots+' · '+event.kind+' · '+event.preset;}});complete=true;const renderFailure=results.some(r=>['portalViewFailures','chunkWorkerFailures','surfacePreflightFailures','portalGpuWarmFailures'].some(k=>(r.summary?.counterMax?.[k]||0)>0));setStatus(results.every(r=>r.state==='passed')&&!stress.errors.length&&!renderFailure?'passed':'failed');}
  catch(e){if(!controller.signal.aborted)stress.note('macro',e);setStatus(controller.signal.aborted?'stopped':'failed');}
  finally{finished=performance.now();trace.pause(true);api.stopCapture();stress.running=false;stress.signal=null;stress.stage='hors macro';stop.disabled=true;lockSettings(false);start.disabled=profile.disabled=trees.disabled=loops.disabled=nexus.disabled=summaryButton.disabled=traceButton.disabled=false;const ok=results.filter(r=>r.state==='passed').length;status.textContent='Terminé : '+ok+'/'+results.length+' scénarios réussis · '+stress.errors.length+' erreur(s) navigateur · '+statusValue;frozenReport=makeReport(true,true);}
 }
 setStatus('idle');
 // Bootstrap calls this only after the actual editor initialization.
 // Keeping run=1 also makes a refresh restart the disposable fixture.
 stress.start=run;
 if(!stress.auto)status.textContent='Cartes prêtes · Choisir la configuration puis démarrer le test';
 return {report:makeReport,stop:()=>controller?.abort()};
}
