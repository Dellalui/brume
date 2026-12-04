import {RECIPE_PRESETS,EFFECT_TYPES,SHAPES,SOUND_PROFILES,SOUND_SIZES,normalizeLayers,normalizeLayer,recipeDuration,arrangeLayers} from './effect-recipes.mjs';
import {throwConfig,FLIGHT_STYLES} from './throw-effects.mjs';
import {feedbackSettings} from './impact-feedback.mjs';
import {TERRAIN_PROFILES} from './impact-terrain-style.mjs';
export function createThrowComposer(root,{getItem,getSaved,onChange,onSave,onDelete,onPreview,onSoundPreview=()=>{},getRiftPortals=()=>[],getRiftMaps=()=>[]}){
 const openLayers=new Map(),openPanels=new Map();
 const doc=root.ownerDocument,node=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e};
 const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b};
 function select(items,value,change){const e=node('select');for(const [id,name]of items){const o=node('option',name);o.value=id;e.append(o)}e.value=value;e.onchange=()=>change(e.value);return e}
 function field(text,input){const l=node('label');l.append(node('span',text),input);return l}
 function input(type,value,change,min,max,step){const e=node('input');e.type=type;e.value=value;if(min!==undefined)e.min=min;if(max!==undefined)e.max=max;if(step!==undefined)e.step=step;e.onchange=()=>change(type==='number'?Number(e.value):e.value);return e}
 function check(value,change){const e=node('input');e.type='checkbox';e.checked=value;e.onchange=()=>change(e.checked);return e}
 function edit(fn){const item=getItem();if(item?.kind!=='throw')return;item.layers=throwConfig(item).layers;fn(item);item.layers=normalizeLayers(item.layers);onChange();render()}
 function render(){const item=getItem();root.replaceChildren();if(item?.kind!=='throw')return;const cfg=throwConfig(item),saved=getSaved(),all=[...RECIPE_PRESETS,...saved.map(p=>({...p,id:'saved:'+p.id}))];
  const head=node('div');head.className='composer-toolbar';
  const library=select([['','Choisir un preset…'],...all.map(p=>[p.id,p.name])],'',id=>{const p=all.find(p=>p.id===id);if(!p)return;edit(o=>{o.layers=normalizeLayers(p.layers);o.name=p.name;o.recipeId=id.startsWith('saved:')?p.id.slice(6):null;o.preset=RECIPE_PRESETS.some(x=>x.id===p.id)?p.id:'blast';Object.assign(o,{portalTransfer:false,riftDuration:10,riftTargetMode:'none',riftTargetMap:'',riftTargetPortal:'',riftTargetX:null,riftTargetY:null,riftTargetZ:null,riftTargetYaw:0,riftTargetPitch:0,riftTargetLevel:0,riftShared:true},id.startsWith('saved:')?{}:{power:3,damageStrength:1,visualScale:1.25,impactDelay:0,debrisEnabled:true,destroy:true,terrainProfile:'auto',damageShape:undefined,portalTravelKind:'projectile'},feedbackSettings(p.settings),p.settings||{})})});library.setAttribute('aria-label','Bibliothèque de presets');head.append(library,button('Prévisualiser au viseur',onPreview));root.append(head);
  root.append(field('Nom du preset',input('text',cfg.name,v=>edit(o=>o.name=v))));
  const overview=node('p',`${cfg.radius} cases · Force ×${cfg.damageStrength} · ${cfg.impactDelay>0?cfg.impactDelay.toFixed(1)+' s de charge':'Impact immédiat'} · ${cfg.destroy?'Destruction active':'Aperçu visuel'}`);overview.className='throw-overview';root.append(overview);if(cfg.portalTransfer){
   const notice=node('p','Faille de deux blocs : le tir au viseur lance un trou noir. Une destination fixe ouvre directement le portail. Sans cible, seule la faille visuelle apparaît. Aucun retour ni dégât.');notice.className='micro';root.append(notice);
   const fields=node('div');fields.className='throw-grid';
   fields.append(field('Durée de la faille (s)',input('number',cfg.riftDuration,v=>edit(o=>o.riftDuration=v),1,120,1)),
    field('Destination',select([['none','Aucune (effet visuel)'],['impact','Point visé (projectile)'],['map','Point de départ d’un monde'],['coordinates','Coordonnées dans un monde'],['linked','Portail existant']],cfg.riftTargetMode,v=>edit(o=>{o.riftTargetMode=v;}))),
    field('Passage partagé',check(cfg.riftShared,v=>edit(o=>o.riftShared=v))));
   if(cfg.riftTargetMode==='linked'){
    const targets=getRiftPortals(cfg.riftShared),value=cfg.riftTargetMap&&cfg.riftTargetPortal?JSON.stringify([cfg.riftTargetMap,cfg.riftTargetPortal]):'';
    const choices=[['','Aucun portail'],...targets.map(p=>[JSON.stringify([p.mapId,p.portalId]),p.label])];
    if(value&&!choices.some(([id])=>id===value))choices.push([value,'Portail indisponible']);
    fields.append(field('Portail de destination',select(choices,value,v=>edit(o=>{const [m,p]=v?JSON.parse(v):['',''];o.riftTargetMap=m;o.riftTargetPortal=p;}))));
   }else if(['map','coordinates'].includes(cfg.riftTargetMode)){
    const maps=getRiftMaps(),target=maps.find(m=>m.id===cfg.riftTargetMap),choices=[['','Aucun monde'],...maps.map(m=>[m.id,m.label])];
    if(cfg.riftTargetMap&&!target)choices.push([cfg.riftTargetMap,'Monde indisponible']);
    fields.append(field('Monde de destination',select(choices,cfg.riftTargetMap,v=>edit(o=>{o.riftTargetMap=v;o.riftTargetPortal='';o.riftTargetX=o.riftTargetY=o.riftTargetZ=null;}))));
    if(cfg.riftTargetMode==='coordinates'){
     const optional=(label,key,min,max,step=1)=>{const e=input('number',cfg[key]??'',v=>edit(o=>o[key]=v),min,max,step);e.onchange=()=>edit(o=>o[key]=e.value.trim()===''?null:Number(e.value));return field(label,e);};
     fields.append(optional('Arrivée X','riftTargetX',target?.minX??-262144,target?.maxX??262144),optional('Arrivée Y','riftTargetY',target?.minY??-262144,target?.maxY??262144));
     if(!target||target.blocks)fields.append(optional('Altitude Z (vide : sol)','riftTargetZ',target?.minZ??-10000,target?.maxZ??10000,.1));
     const hint=node('p',target?.relative?'X et Y relatifs au point de départ du monde (0, 0).':'X et Y commencent à 1, comme dans le portail de base.');hint.className='micro';fields.append(hint);
    }
    fields.append(field('Orientation du plan d’arrivée (°)',input('number',cfg.riftTargetYaw,v=>edit(o=>o.riftTargetYaw=v),-36000,36000,.1)),
     field('Inclinaison du plan d’arrivée (°)',input('number',cfg.riftTargetPitch,v=>edit(o=>o.riftTargetPitch=v),-90,90,.1)),
     field('Niveau d’arrivée',input('number',cfg.riftTargetLevel,v=>edit(o=>o.riftTargetLevel=v),0,1000,1)));
   }
   root.append(fields);
  }
  const terrain=field('Profil de destruction du terrain',select(TERRAIN_PROFILES,cfg.terrainProfile,v=>edit(o=>o.terrainProfile=v)));root.append(terrain);const terrainHelp=node('p','Profil actif : '+(TERRAIN_PROFILES.find(([id])=>id===cfg.groundStyle)?.[1]||cfg.groundStyle)+'. La forme de la première couche limite toujours la zone. La taille visuelle reste indépendante.');terrainHelp.className='micro';root.append(terrainHelp);
  const panel=(name,key,content,initial=false)=>{const d=node('details');d.className='throw-section throw-fold';d.open=openPanels.get(key)??initial;d.ontoggle=()=>openPanels.set(key,d.open);d.append(node('summary',name),content);return d;};
  const flight=node('fieldset');flight.className='projectile-flight-card';flight.append(node('legend','Projectile en vol'));
  const flightGrid=node('div');flightGrid.className='effect-layer-grid';
  flightGrid.append(field('Style de vol',select(FLIGHT_STYLES,cfg.flightStyle,v=>edit(o=>o.flightStyle=v))),field('Type de passage portail',select([['projectile','Projectile'],['spell','Sort offensif']],cfg.portalTravelKind,v=>edit(o=>o.portalTravelKind=v))),field('Longueur de traînée (cases)',input('number',cfg.trailLength,v=>edit(o=>o.trailLength=v),0,24,.5)),field('Taille du projectile ×',input('number',cfg.flightSize,v=>edit(o=>o.flightSize=v),.25,3,.05)),field('Couleur du projectile',input('color',cfg.flightColor,v=>edit(o=>o.flightColor=v))));
  flight.append(flightGrid,button('Couleur automatique',()=>edit(o=>delete o.flightColor)));root.append(panel('Projectile : traînée, taille et couleur','flight',flight));
  const settings=Object.fromEntries(['range','speed','power','damageStrength','impactDelay','debrisEnabled','destroy','terrainProfile','visualScale','visualQuality','flightStyle','trailLength','flightSize','portalTravelKind','portalTransfer','riftDuration','riftTargetMode','riftTargetMap','riftTargetPortal','riftTargetX','riftTargetY','riftTargetZ','riftTargetYaw','riftTargetPitch','riftTargetLevel','riftShared'].filter(k=>cfg[k]!==undefined).map(k=>[k,cfg[k]]));settings.flightColor=item.flightColor||'';Object.assign(settings,feedbackSettings(cfg));
  const feedback=node('fieldset');feedback.className='projectile-flight-card impact-feedback-card';feedback.append(node('legend','Secousses et sons à l’impact'));
  feedback.append(field('Tremblement de caméra',check(cfg.shakeEnabled,v=>edit(o=>o.shakeEnabled=v))));
  const shakeGrid=node('div');shakeGrid.className='effect-layer-grid';
  shakeGrid.append(field('Intensité (degrés)',input('number',cfg.shakeIntensity,v=>edit(o=>o.shakeIntensity=v),0,5,.1)),field('Durée des secousses (s)',input('number',cfg.shakeDuration,v=>edit(o=>o.shakeDuration=v),.05,4,.05)),field('Portée des secousses (cases)',input('number',cfg.shakeRange,v=>edit(o=>o.shakeRange=v),1,160,1)),field('Fréquence (Hz)',input('number',cfg.shakeFrequency,v=>edit(o=>o.shakeFrequency=v),1,30,1)),field('Propagation du souffle (s)',input('number',cfg.shakeTravel,v=>edit(o=>o.shakeTravel=v),0,3,.1)));feedback.append(shakeGrid);const shakeHelp=node('p','Propagation 0 = secousse immédiate. Une valeur positive décale la secousse selon la distance dans le jeu.');shakeHelp.className='micro';feedback.append(shakeHelp);
  feedback.append(field('Son à l’impact',check(cfg.soundEnabled,v=>edit(o=>o.soundEnabled=v))),field('Son au lancement',check(cfg.flightSound,v=>edit(o=>o.flightSound=v))));
  const soundGrid=node('div');soundGrid.className='effect-layer-grid';soundGrid.append(field('Volume du preset (0–1)',input('number',cfg.soundVolume,v=>edit(o=>o.soundVolume=v),0,1,.05)),field('Portée du son (0 = auto)',input('number',cfg.soundRange,v=>edit(o=>{o.soundRange=v;o.soundRangeVersion=2}),0,600,1)));feedback.append(soundGrid);
  const help=node('p','Chaque couche choisit son propre son. Portée 0 = automatique selon sa taille. Décalage audio 0 = synchronisé au visuel.');help.className='micro';feedback.append(help);root.append(panel('Audio et secousses','feedback',feedback));
  const actions=node('div');actions.className='composer-toolbar';actions.append(button('Enregistrer',()=>onSave({id:item.recipeId||null,name:cfg.name,layers:cfg.layers,settings})),button('Enregistrer une copie',()=>onSave({id:null,name:cfg.name+' — copie',layers:cfg.layers,settings})));
  if(item.recipeId)actions.append(button('Supprimer ce preset',()=>onDelete(item.recipeId)));root.append(actions);
  const timing=node('div');timing.className='composer-toolbar';timing.append(button('Tout ensemble',()=>edit(o=>o.layers=arrangeLayers(o.layers,false))),button('Enchaîner',()=>edit(o=>o.layers=arrangeLayers(o.layers,true))),button('+ Ajouter un effet',()=>edit(o=>o.layers.push(normalizeLayer({kind:'fire'},o.layers.length)))));root.append(timing);
  const total=recipeDuration(cfg.layers),summary=node('p',`${cfg.layers.filter(l=>l.enabled).length} couches · ${cfg.impactDelay>0?'charge '+cfg.impactDelay.toFixed(1)+' s':'instantané'} · animation ${total.toFixed(1)} s`);summary.className='micro';summary.setAttribute('role','status');root.append(summary);
  const timeline=node('div');timeline.className='effect-timeline';timeline.setAttribute('aria-label','Chronologie des effets');if(cfg.impactDelay>0){const charge=node('div');charge.className='throw-charge-track';const bar=node('span',`Charge ${cfg.impactDelay.toFixed(1)} s`);bar.style.width=(cfg.impactDelay/Math.max(.1,total+cfg.impactDelay)*100)+'%';charge.append(bar);timeline.append(charge);}
  cfg.layers.forEach((l,i)=>{const row=node('div');row.className='effect-track';const bar=node('span',`${i+1} · ${EFFECT_TYPES.find(t=>t.id===l.kind).name} · ${l.delay.toFixed(1)}–${(l.delay+l.duration).toFixed(1)} s`);bar.style.marginLeft=((cfg.impactDelay+l.delay)/Math.max(.1,total+cfg.impactDelay)*100)+'%';bar.style.width=(l.duration/Math.max(.1,total+cfg.impactDelay)*100)+'%';bar.style.borderColor=l.color;bar.style.opacity=l.enabled?'1':'.35';bar.title=bar.textContent;row.append(bar);timeline.append(row)});root.append(timeline);
  cfg.layers.forEach((layer,index)=>{const card=node('fieldset');card.className='effect-layer-card';card.dataset.layer=index;const legend=node('legend',`${index+1} · ${EFFECT_TYPES.find(t=>t.id===layer.kind).name}`);card.append(legend);
   const set=(key,value)=>edit(o=>o.layers[index][key]=value),enabled=node('input');enabled.type='checkbox';enabled.checked=layer.enabled;enabled.onchange=()=>set('enabled',enabled.checked);card.append(field('Actif',enabled));
   const grid=node('div');grid.className='effect-layer-grid';
   grid.append(field('Effet',select(EFFECT_TYPES.map(t=>[t.id,t.name]),layer.kind,v=>edit(o=>{o.layers[index].kind=v;o.layers[index].color=EFFECT_TYPES.find(t=>t.id===v).color}))),field('Forme visuelle',select(SHAPES.map(s=>[s.id,s.name]),layer.shape,v=>set('shape',v))),field('Délai (s)',input('number',layer.delay,v=>set('delay',v),0,3600,.1)),field('Durée (s)',input('number',layer.duration,v=>set('duration',v),.1,3600,.1)),field('Taille générale ×',input('number',layer.size,v=>set('size',v),.05,20,.05)),field('Largeur ×',input('number',layer.widthScale,v=>set('widthScale',v),.1,8,.1)),field('Hauteur ×',input('number',layer.heightScale,v=>set('heightScale',v),.1,8,.1)),field('Élévation (cases)',input('number',layer.lift,v=>set('lift',v),0,32,.1)),field('Intensité',input('number',layer.strength,v=>set('strength',v),0,3,.1)),field('Couleur',input('color',layer.color,v=>set('color',v))));card.append(grid);
   const sound=node('div');sound.className='effect-layer-grid';
   sound.append(field('Son indépendant',select(SOUND_PROFILES,layer.soundProfile,v=>set('soundProfile',v))),field('Taille sonore',select(SOUND_SIZES,layer.soundSize,v=>set('soundSize',v))),field('Volume de la couche',input('number',layer.soundGain,v=>set('soundGain',v),0,1,.05)),field('Décalage audio (s)',input('number',layer.soundDelay,v=>set('soundDelay',v),0,10,.05)));
   const soundPanel=node('div');soundPanel.append(sound,button('Écouter le son',()=>onSoundPreview(layer,cfg)));card.append(panel('Son de la couche','sound:'+index,soundPanel));
   const controls=node('div');controls.className='composer-toolbar';controls.append(button('Dupliquer',()=>edit(o=>o.layers.splice(index+1,0,{...o.layers[index]}))),button('Retirer',()=>edit(o=>o.layers.splice(index,1))));card.append(controls);const fold=node('details');fold.className='throw-layer-fold';fold.open=openLayers.get(index)??index===0;fold.ontoggle=()=>openLayers.set(index,fold.open);fold.append(node('summary',`${index+1} · ${EFFECT_TYPES.find(t=>t.id===layer.kind).name} · ${layer.duration.toFixed(1)} s${layer.enabled?'':' · désactivé'}`),card);root.append(fold);
  });
  const note=node('p','Le projectile suit le viseur, puis lance le compte à rebours au premier contact. La destruction et les couches commencent à la fin de la charge. La première couche active définit la forme des dégâts ; les autres sont visuelles. Le rayon et la force destructrice se règlent au-dessus du compositeur. Largeur, hauteur et élévation sont purement visuelles, indépendantes du rayon destructeur. Les lentilles suivent aussi ces dimensions.');note.className='micro';root.append(note);
 }
 return{render};
}
