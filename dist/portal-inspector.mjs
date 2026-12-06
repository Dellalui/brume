import {normalizePortalConfig,portalActive,resolvePortalDestination,resolvePortalObservation,clearPortalLink,configureNewPortal,PORTAL_SHAPE_OPTIONS} from './portals.mjs';

// Native form fields in the existing selection inspector. Nothing is
// committed before Apply; destination names are DOM text, not HTML.
export function mountPortalInspector(root,{world,map,portal:o,W,change,locked,notify,remove,visit,uid}){
 const doc=root.ownerDocument,config=normalizePortalConfig(o.portalConfig),legacy=!o.portalConfig;
 const node=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const field=(label,input,parent=root)=>{const l=node('label',label);l.append(input);parent.append(l);return input;};
 const select=(id,options,value)=>{const n=node('select');n.id=id;for(const [v,t] of options){const op=node('option',t);op.value=v;n.append(op);}n.value=value;return n;};
 const number=(id,value,min,max,step=1)=>{const n=node('input');n.id=id;n.type='number';n.min=min;n.max=max;n.step=step;n.value=value??'';return n;};
 const checkbox=(id,label,checked)=>{const n=node('input');n.type='checkbox';n.id=id;n.checked=checked;const l=node('label');l.className='check';l.append(n,doc.createTextNode(label));root.append(l);return n;};
 const button=(id,label,fn,cls='wide')=>{const b=node('button',label);b.type='button';b.id=id;b.className=cls;b.onclick=fn;root.append(b);return b;};
 root.replaceChildren(node('h3','Portail · destination et apparence'));
 const enabled=checkbox('portalEnabled','Portail actif',config.enabled);
 const automatic=checkbox('portalAutomatic','Traversée automatique (personnages et vol MJ)',legacy?false:config.automatic);
 const mapInput=field('Monde de destination',select('portalTarget',[['','Aucune destination'],...world.maps.map(m=>[m.id,m.name+(m===map?' (ici)':'')])],o.target||''));
 const destinationMode=field('Type de destination',select('portalDestinationMode',[['coordinates','Coordonnées uniques'],['linked','Autre portail'],['observe','Observer un joueur / PNJ']],config.viewMode==='observe'?'observe':o.targetPortal||config.sphereRadius&&!Number.isInteger(o.spawnX)?'linked':'coordinates'));
 const coordinateBox=node('div'),coordinateRow=node('div');coordinateRow.className='row';coordinateBox.append(coordinateRow);
 const x=field('Arrivée X',number('spawnX','',0,W.INFINITE_MAP_SIZE),coordinateRow),y=field('Arrivée Y',number('spawnY','',0,W.INFINITE_MAP_SIZE),coordinateRow);
 const z=field('Altitude Z (vide : sol)',number('spawnZ',o.spawnZ,-10000,10000,.1),coordinateBox);
 const yaw=field('Orientation de la destination (°)',number('spawnFacing',Math.round((o.spawnFacing??(config.sphereRadius?0:o.facing)??0)*180/Math.PI),-36000,36000,.1),coordinateBox);
 const exitPitch=field('Inclinaison de la destination (°)',number('portalExitPitch',config.exitPitch*180/Math.PI,-90,90,.1),coordinateBox);
 root.append(coordinateBox);
 const linkBox=node('div'),link=field('Portail d’arrivée',select('portalLinkedTarget',[],' '),linkBox);root.append(linkBox);
 const observationBox=node('div'),actorChoices=[['','Choisir un personnage'],...world.maps.flatMap(m=>(m.objects||[]).filter(W.character).map(a=>[JSON.stringify([m.id,a.id]),a.name+' · '+m.name]))];
 const savedActor=JSON.stringify([config.followActorMap,config.followActorId]);
 const followedChoice=actorChoices.find(([id])=>id===savedActor)?.[0]||actorChoices.find(([id])=>id&&JSON.parse(id)[1]===config.followActorId)?.[0]||'';
 const observedActor=field('Personnage à observer',select('portalObservedActor',actorChoices,followedChoice),observationBox);
 const cut=node('input');cut.type='checkbox';cut.id='portalFollowCutaway';cut.checked=config.followCutaway;
 const cutLabel=node('label');cutLabel.className='check';cutLabel.append(cut,doc.createTextNode('Dégager les blocs entre la caméra et le personnage'));observationBox.append(cutLabel);
 const observeHelp=node('p','Observation dynamique en troisième personne, y compris si le personnage change de monde. Ce mode est une fenêtre magique : aucun franchissement ni interaction distante.');observeHelp.className='micro';observationBox.append(observeHelp);root.append(observationBox);
 const note=node('p');note.className='micro';root.append(note);
 let selectedMap=null;
 function populate(reset=false){
  const target=world.maps.find(m=>m.id===mapInput.value);selectedMap=target;
  const origin=target?W.mapSpawn(target):{x:0,y:0},relative=target&&W.isInfiniteMap(target),off=axis=>relative?-origin[axis]:1;
  for(const [input,key,axis] of [[x,'spawnX','x'],[y,'spawnY','y']]){
   const offset=off(axis);input.min=offset;input.max=(target?.[axis==='x'?'width':'height']??W.INFINITE_MAP_SIZE)-1+offset;
   input.value=(reset?origin[axis]:o[key]??origin[axis])+offset;
  }
  z.min=target?W.minBlockHeight(target):-10000;z.max=target?W.maxBlockHeight(target):10000;
  z.disabled=!(target?.blocks||config.sphereRadius)||locked;
  if(reset){z.value='';yaw.value=Math.round((config.sphereRadius?0:o.facing||0)*180/Math.PI);exitPitch.value=(config.sphereRadius?0:config.pitch)*180/Math.PI;}
  link.replaceChildren();const blank=node('option','Choisir un portail');blank.value='';link.append(blank);
  for(const p of target?.objects||[])if(p.type==='portal'&&!(target===map&&p.id===o.id)){const op=node('option',p.name+(portalActive(target,p)?'':' (inactif)'));op.value=p.id;link.append(op);}
  if(!reset&&o.targetPortal&&!Array.from(link.options).some(op=>op.value===o.targetPortal)){const missing=node('option','Portail supprimé ou absent');missing.value=o.targetPortal;link.append(missing);}
  link.value=reset?'':o.targetPortal||'';
  note.textContent=target?(relative?'X et Y relatifs au point de départ du monde (0, 0).':'X et Y commencent à 1. Les coordonnées désignent une case.'):'Sans destination, le portail ne transporte personne.';
  toggle();
 }
 function toggle(){const observe=destinationMode.value==='observe',linked=destinationMode.value==='linked';mapInput.parentElement.hidden=observe;coordinateBox.hidden=observe||linked;linkBox.hidden=observe||!linked;observationBox.hidden=!observe;note.hidden=observe;link.disabled=locked||!selectedMap;automatic.disabled=locked||observe;}
 mapInput.onchange=()=>{populate(true);updateAccess();};destinationMode.onchange=toggle;populate();
 const rotation=field('Orientation du portail (°)',number('portalYaw',Math.round((o.facing||0)*180/Math.PI*10)/10,-36000,36000,.1));
 const pitch=field('Inclinaison verticale (°)',number('portalPitch',config.pitch*180/Math.PI,-90,90,.1));
 const rotationHelp=node('p','Anneau vert Y : orientation. Anneau rouge X : inclinaison verticale, jusqu’à une ouverture horizontale. Maj : pas de 15°.');rotationHelp.className='micro';root.append(rotationHelp);
 const shape=field('Forme',select('portalShape',PORTAL_SHAPE_OPTIONS,config.shape));
 const sphereRadius=field('Rayon sphérique (0 = portail plan)',number('portalSphereRadius',config.sphereRadius||0,0,20,.5));
 const sphereCrossingMode=field('Franchissement de la sphère',select('sphereCrossingMode',[['both','Entrée et sortie (par défaut)'],['exit','Entrer librement, téléporter à la sortie'],['enter','Téléporter à l’entrée uniquement']],config.sphereCrossingMode||'both'));
 const sphereHelp=node('p','De 1 à 20 cases : sphère permanente. Choisissez des coordonnées ou une autre sphère de même rayon. Les angles des deux extrémités définissent la rotation de la vue et du franchissement. Le Z explicite désigne le centre de la sphère distante ; vide, il suit le sol avec le décalage vertical du centre source. Les projectiles et sorts offensifs ont des autorisations indépendantes, appliquées à chaque franchissement de la membrane.');sphereHelp.className='micro';root.append(sphereHelp);
 const frameWidth=field('Épaisseur du bord lumineux',number('portalFrameWidth',config.frameWidth,.015,.2,.005));
 const frameHelp=node('p','Le bord et la membrane suivent la même ouverture. La largeur et la hauteur définissent son enveloppe.');frameHelp.className='micro';root.append(frameHelp);
 const colorInput=node('input');colorInput.type='color';colorInput.id='portalTint';colorInput.value=config.color;field('Teinte lumineuse',colorInput);
 const distortion=field('Distorsion optique',number('portalDistortion',config.distortion,0,1.5,.05));
 const distortionHelp=node('p','Sphère : 0 = aucune déformation de la vue distante ; 1,5 = lentille forte. Le masque noir, les collisions et la trajectoire restent inchangés.');distortionHelp.className='micro';root.append(distortionHelp);
 const intensity=field('Intensité lumineuse',number('portalIntensity',config.intensity,.1,2,.1));
 const animation=field('Vitesse d’animation',number('portalAnimation',config.animation,0,3,.1));
 root.append(node('h3','Fonctionnement et autorisations MJ'));
 const liveView=checkbox('portalLiveView','Fenêtre 3D dynamique (sinon téléportation avec chargement)',config.liveView);
 const passCharacters=checkbox('portalPassCharacters','Passage des personnages',config.passCharacters);
 const passProjectiles=checkbox('portalPassProjectiles','Passage des projectiles',config.passProjectiles);
 const passOffensiveSpells=checkbox('portalPassOffensiveSpells','Passage des sorts offensifs',config.passOffensiveSpells);
 const passHelp=node('p','Les passages interdits ne traversent pas. Les sorts offensifs sont identifiés dans le compositeur de projectiles. Le vol libre du MJ reste indépendant.');passHelp.className='micro';root.append(passHelp);
 const access=field('Qui peut voir à travers ?',select('portalViewAccess',[['mj','MJ uniquement (caméra libre)'],['all','Tous les personnages'],['selected','Personnages autorisés']],config.viewAccess));
 const permissions=node('div'),actorInputs=new Map(),authorized=new Set(config.viewActors);
 const permissionsHelp=node('p','Autorisation liée au personnage, y compris si le MJ le contrôle. La traversée reste indépendante. Le brouillard et les groupes masqués restent appliqués.');permissionsHelp.className='micro';root.append(permissionsHelp,permissions);
 const actors=world.maps.flatMap(m=>(m.objects||[]).filter(W.character).map(a=>({a,m})));
 for(const {a,m} of actors){
  if(actorInputs.has(a.id))continue;
  const input=node('input');input.type='checkbox';input.checked=authorized.has(a.id);input.disabled=locked;actorInputs.set(a.id,input);
  const label=node('label');label.className='check';label.append(input,doc.createTextNode(a.name+' · '+m.name));permissions.append(label);
 }
 if(!actorInputs.size)permissions.append(node('p','Aucun personnage dans la campagne.'));
 const updateAccess=()=>{const observe=destinationMode.value==='observe',sphere=Number(sphereRadius.value)>=1;distortionHelp.hidden=!sphere;sphereCrossingMode.parentElement.hidden=!sphere;sphereCrossingMode.disabled=locked||!sphere;z.disabled=locked||!(selectedMap?.blocks||sphere);yaw.parentElement.hidden=false;exitPitch.parentElement.hidden=false;if(observe)liveView.checked=true;permissions.hidden=access.value!=='selected';access.disabled=locked||!liveView.checked;for(const input of [automatic,liveView,passCharacters,passProjectiles,passOffensiveSpells]){input.disabled=locked||observe;input.parentElement.hidden=observe;}passHelp.hidden=observe;const reverse=root.querySelector('#reversePortal');if(reverse)reverse.disabled=locked||observe;};
 sphereRadius.onchange=()=>{if(Number(sphereRadius.value)>=1&&destinationMode.value==='observe'){destinationMode.value='coordinates';toggle();}updateAccess();};access.onchange=updateAccess;liveView.onchange=updateAccess;destinationMode.onchange=()=>{toggle();if(destinationMode.value==='observe')access.value='mj';updateAccess();};updateAccess();
 const read=()=>{
  const radius=Number(sphereRadius.value);if(!Number.isFinite(radius)||radius<0||radius>20||radius>0&&radius<1)throw Error('Rayon sphérique : 0 ou 1 à 20 cases.');
  const observe=destinationMode.value==='observe';if(radius&&observe)throw Error('Une sphère ne peut pas suivre un personnage.');if(observe&&!observedActor.value)throw Error('Choisissez le joueur ou PNJ à observer.');const [followActorMap,followActorId]=observe?JSON.parse(observedActor.value):['',''];
  const values=[distortion,intensity,animation,frameWidth].map(n=>n.value.trim()===''?NaN:Number(n.value));
  if(values.some((n,i)=>!Number.isFinite(n)||n<Number([distortion,intensity,animation,frameWidth][i].min)||n>Number([distortion,intensity,animation,frameWidth][i].max)))throw Error('Paramètres visuels hors limites.');
  if(rotation.value.trim()===''||!Number.isFinite(Number(rotation.value)))throw Error('Orientation invalide.');
  const inclinations=[pitch,exitPitch].map(n=>n.value.trim()===''?NaN:Number(n.value));
  if(inclinations.some(n=>!Number.isFinite(n)||Math.abs(n)>90))throw Error('Inclinaison hors limites (-90 à 90°).');
  const next={...o,facing:W.mod(Number(rotation.value),360)*Math.PI/180,portalConfig:normalizePortalConfig({pitch:inclinations[0]*Math.PI/180,exitPitch:inclinations[1]*Math.PI/180,shape:shape.value,...(radius?{sphereRadius:radius,sphereCrossingMode:sphereCrossingMode.value}:{}),color:colorInput.value,enabled:enabled.checked,automatic:automatic.checked,viewMode:observe?'observe':'spatial',followActorId,followActorMap,followCutaway:cut.checked,liveView:observe||liveView.checked,passCharacters:passCharacters.checked,passProjectiles:passProjectiles.checked,passOffensiveSpells:passOffensiveSpells.checked,viewAccess:access.value,viewActors:[...actorInputs].filter(([,input])=>input.checked).map(([id])=>id),distortion:values[0],intensity:values[1],animation:values[2],frameWidth:values[3]})};
  if(radius){next.name=o.portalConfig?.sphereRadius?o.name:'Portail sphérique';}
  const placement=W.placementError(map,next);if(placement)throw Error(placement);
  clearPortalLink(next);
  if(observe)return next;
  const target=world.maps.find(m=>m.id===mapInput.value);if(!target)return next;
  if(radius&&destinationMode.value==='linked'&&!link.value)return next;
  next.target=target.id;
  
  if(destinationMode.value==='linked'){
   const linked=target.objects.find(p=>p.type==='portal'&&p.id===link.value&&!(target===map&&p.id===o.id));if(!linked)throw Error('Sélectionnez un portail existant.');
   if(radius?linked.portalConfig?.sphereRadius!==radius:!!linked.portalConfig?.sphereRadius)throw Error('Les deux extrémités doivent être compatibles (même rayon sphérique).');
   next.targetPortal=link.value;
  }else{
   const origin=W.mapSpawn(target),relative=W.isInfiniteMap(target);
   if(x.value.trim()===''||y.value.trim()==='')throw Error('Renseignez X et Y.');
   next.spawnX=Number(x.value)+(relative?origin.x:-1);next.spawnY=Number(y.value)+(relative?origin.y:-1);
   if(!Number.isInteger(next.spawnX)||!Number.isInteger(next.spawnY)||!W.activeCell(target,next.spawnX,next.spawnY))throw Error('Destination hors carte ou chunk inactif.');
   if(z.value.trim()!==''&&(target.blocks||radius)){const altitude=Number(z.value);if(!Number.isFinite(altitude)||altitude<W.minBlockHeight(target)||altitude>W.maxBlockHeight(target))throw Error('Altitude hors limites.');next.spawnZ=altitude;}
   if(yaw.value.trim()===''||!Number.isFinite(Number(yaw.value)))throw Error('Orientation invalide.');next.spawnFacing=W.mod(Number(yaw.value),360)*Math.PI/180;
  }
  return next;
 };
 function commit(next){
  clearPortalLink(o);Object.assign(o,next);o.blocking=false;o.blocksSight=false;o.shadow=false;
 }
 button('applyPortal','Appliquer le portail',()=>{try{const next=read();change(()=>commit(next));notify('Portail enregistré.');}catch(e){notify(e.message);}},'primary wide').disabled=locked;
 const status=node('p');status.className='micro';
 status.textContent=config.viewMode==='observe'?(resolvePortalObservation(world,map,o,W)?'Suivi du personnage disponible.':'Personnage indisponible.') :resolvePortalDestination(world,map,o,W)?'Destination enregistrée et disponible.':'Aucune destination utilisable pour le moment.';
 root.append(status);
 button('visitPortal','Voir la destination (caméra MJ)',()=>visit(o)).disabled=!resolvePortalDestination(world,map,o,W);
 button('reversePortal','Créer / lier le retour',()=>{
  try{
   const next=read(),dest=resolvePortalDestination(world,map,next,W);if(!dest)throw Error('Configurez et activez une destination valide.');
   let p=dest.linked;
   if(p){if(p.locked||dest.target.groups?.some(g=>g.id===p.group&&g.locked))throw Error('Le portail de retour est verrouillé.');}
   else{
    p=configureNewPortal(W.newObject('portal',dest.x,dest.y,uid()),dest.sphere?{sphereRadius:dest.sphere.radius}:null);p.name='Retour · '+o.name;p.facing=dest.heading;p.portalConfig.pitch=dest.pitch||0;
    p.x=dest.x+.5-p.w/2;p.y=dest.y+.5-p.d/2;if(dest.sphere){p.height=next.height;p.baseZ=dest.sphere.destination.y-Math.max(.1,p.height||1)/2;p.level=dest.level;}else if(dest.z!==undefined)p.baseZ=dest.z;
    p.group=dest.target.groups.find(g=>g.id==='decor')?.id||dest.target.groups[0].id;
    if(W.placementError(dest.target,p))throw Error('Pas assez de place pour créer le retour.');
   }
   change(()=>{
    commit(next);o.targetPortal=p.id;delete o.spawnX;delete o.spawnY;delete o.spawnZ;delete o.spawnFacing;
    p.portalConfig=normalizePortalConfig(p.portalConfig);p.target=map.id;p.targetPortal=o.id;delete p.spawnX;delete p.spawnY;delete p.spawnZ;delete p.spawnFacing;
    if(!dest.linked){if(dest.sphere){p.portalConfig.passProjectiles=next.portalConfig.passProjectiles;p.portalConfig.passOffensiveSpells=next.portalConfig.passOffensiveSpells;}dest.target.objects.push(p);}
    if(dest.target!==map)dest.target.buildRevision=(dest.target.buildRevision||0)+1;
   });notify('Liaison aller-retour enregistrée.');
  }catch(e){notify(e.message);}
 }).disabled=locked||config.viewMode==='observe';
 button('clearPortalDestination','Déconnecter',()=>change(()=>{clearPortalLink(o);if(o.portalConfig){o.portalConfig.followActorId='';o.portalConfig.followActorMap='';}})).disabled=locked;
 button('removePortal','Supprimer le portail',()=>remove(o),'danger wide').disabled=locked;
 const help=node('p','Traversée en vol libre MJ (construction et jeu), par un personnage hors combat, ou clic en mode Jouer. Une destination bloquée est refusée. La vue réelle charge aussi une zone de destination dans un autre monde. Un espace secondaire prioritaire est conservé pour le franchissement. La traversée reste possible en qualité minimale.');help.className='micro';root.append(help);
 if(locked)for(const el of root.querySelectorAll('input,select'))el.disabled=true;
}
