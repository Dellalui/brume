import {summarizeFrames} from './performance-trace.mjs';
const colors=['#9dcf88','#74b9f2','#e9bf73','#ed8790','#c5a7f2','#7bdbd0','#ffae80','#b8c3c7'];
const formats=[new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0}),new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1,minimumFractionDigits:1})];
const fmt=(v,d=1)=>Number.isFinite(v)?formats[d?1:0].format(v):'—';
const integer=v=>fmt(v,0);
const series=(key,label,kind='counter',factor=1)=>({key,label,value:f=>{const v=kind==='frame'?f[key]:kind==='phase'?f.phases[key]:kind==='delta'?(f.delta[key]||0):kind==='context'?f.context[key]:f.counters[key];return Number.isFinite(v)?v*factor:null}});
const fpsSeries={key:'fps',label:'FPS instantanés',value:f=>f.interval>0?1000/f.interval:null};
const charts=[
 {id:'times',name:'Temps de frame · ms',group:'base',series:[series('interval','Frame','frame'),series('cpu','CPU','frame'),series('gpu','GPU rendu','frame')],ref:16.67},
 {id:'fps',name:'Fréquence · FPS',group:'base',series:[fpsSeries],ref:60},
 {id:'chunks',name:'Chunks · résidence et attente',group:'profilerStreaming',series:[series('residentChunks','Résidents'),series('terrainChunks','Cache'),series('streamPending','À préparer')]},
 {id:'sectorQueue',name:'Secteurs · files de publication',group:'profilerStreaming',series:[series('nearSectorPending','Sol proche'),series('horizonSectorPending','Horizon'),series('horizonVegetationPlanPending','Plan forêt'),series('reliefUploadPending','Relief'),series('treeLODWaiting','LOD arbres')]},
 {id:'workers',name:'Workers · activité simultanée',group:'profilerStreaming',series:[series('chunkWorkerBusy','Chunks actifs'),series('chunkWorkerReady','Résultats prêts'),series('horizonWorkerBusy','Horizon'),series('reliefWorkerBusy','Relief')]},
 {id:'work',name:'Travaux terminés · par frame',group:'profilerStreaming',series:[series('chunkWorkerApplied','Chunks','delta'),series('nearSectorBuilds','Sol','delta'),series('horizonSectorBuilds','Horizon','delta'),series('reliefSectorBuilds','Relief','delta')]},
 {id:'verticalRelief',name:'Tranches verticales · travail par frame',group:'profilerStreaming',series:[series('reliefSlabBuilds','Reconstruites','delta'),series('reliefSlabHits','Réutilisées','delta')]},
 {id:'liquidSolves',name:'Liquides · recalculs et réutilisations',group:'profilerStreaming',series:[series('liquidSolves','Simulations','delta'),series('liquidRemoteReuses','Poses éloignées sans recalcul','delta')]},
 {id:'terrainTransfer',name:'Horizon · buffers transférés (Mio) / frame',group:'profilerStreaming',series:[series('horizonWorkerTransferBytes','Octets transférés','delta',1/1048576)]},
 {id:'forestPlan',name:'Plan forêt · travaux par frame',group:'profilerStreaming',series:[series('nearVegetationPlanSlices','Tranches proches','delta'),series('horizonVegetationPlanSlices','Tranches distantes','delta'),series('nearVegetationPlanCommits','Plans proches publiés','delta'),series('horizonVegetationPlanCommits','Plans distants publiés','delta'),series('horizonWorkerSectorReuses','Secteurs déjà reçus','delta')]},
 {id:'vegetationCPU',name:'Sous-phases végétation / LOD · ms CPU (déjà incluses dans les phases)',group:'profilerPhases',series:[series('nearVegetationMs','Forêt proche'),series('horizonVegetationMs','Forêt distante'),series('horizonProxyMs','Proxies'),series('treeLODFrameMs','File LOD')]},
 {id:'lod',name:'LOD et végétation · par frame',group:'profilerStreaming',series:[series('treeLODBuilds','LOD calculés'),series('treeLODSwaps','LOD basculés'),series('treeLODCacheHits','Cache LOD'),series('forestAdded','Arbres activés','context')]},
 {id:'fallbacks',name:'Streaming · replis synchrones et travaux rejetés / frame',group:'profilerStreaming',series:[series('horizonWorkerFallbacks','Horizon','delta'),series('reliefWorkerFallbacks','Relief','delta'),series('chunkWorkerFailures','Erreurs chunks','delta'),series('chunkWorkerDiscarded','Chunks périmés','delta'),series('nearSectorDiscarded','Lots proches annulés','delta'),series('horizonSectorDiscarded','Lots distants annulés','delta')]},
 {id:'gpuPasses',name:'GPU · rendu avec ou sans mise à jour des ombres (ms)',group:'profilerRendering',series:[{key:'shadowGpu',label:'Avec ombres',value:f=>f.gpuShadows===true?f.gpu:null},{key:'plainGpu',label:'Sans mise à jour',value:f=>f.gpuShadows===false?f.gpu:null}],ref:16.67},
 {id:'triangles',name:'Triangles · dernier rendu',group:'profilerRendering',series:[series('triangles','Triangles')]},
 {id:'calls',name:'Appels de dessin',group:'profilerRendering',series:[series('calls','Draw calls')]},
 {id:'ssrStatus',name:'Reflets écran · état (1 = actif)',group:'profilerRendering',series:[series('waterSSRStatus','État'),series('waterSSRVisiblePlanes','Plans visibles'),series('waterSSRGeneric','SSR de secours')]},
 {id:'ssrPass',name:'Reflets · passes / frame',group:'profilerRendering',series:[series('waterSSRWorldRenders','Scène principale'),series('waterMirrorPasses','Vues miroir hors champ'),series('waterSSPRPasses','Reprojection pixels'),series('waterSSRComposites','Composition shader')]},
 {id:'ssrBudget',name:'Reflets SSR · budget de recherche',group:'profilerRendering',series:[series('waterSSRSteps','Échantillons max / rayon')]},
 {id:'liquidFrontier',name:'Liquides · sources et frontières',group:'profilerRendering',series:[series('liquidActiveSources','Sources actives'),series('liquidPassiveSources','Sources passives')]},
 {id:'liquidVolume',name:'Liquides · volumes et maillage',group:'profilerRendering',series:[series('liquidVolumeRuns','Intervalles'),series('liquidBuriedCells','Cellules enterrées'),series('liquidBoundaryCells','Frontière maillée')]},
 {id:'liquidMass',name:'Liquides · simulation finie (1/16 bloc)',group:'profilerRendering',series:[series('liquidFiniteUnits','Quantité'),series('liquidFiniteRejected','Quantité rejetée'),series('liquidFinitePending','Frontière restante')]},
 {id:'liquidReservoir',name:'Liquides · alimentation naturelle',group:'profilerRendering',series:[series('liquidReservoirRuns','Intervalles alimentés'),series('liquidReservoirColumns','Colonnes connectées'),series('liquidReservoirLimited','Budget atteint')]},
 {id:'liquidOptics',name:'Liquides · optique',group:'profilerRendering',series:[series('waterTransmissionCopies','Copies image / frame'),series('waterMedium','Immersion (1 eau / 2 lave)')]},
 {id:'mirrorPixels',name:'Reflets miroir · pixels / frame',group:'profilerRendering',series:[series('waterMirrorPixels','Pixels des vues miroir','counter',1/1000000)]},
 {id:'ssprPixels',name:'Reflets SSPR · pixels source (Mpx / frame)',group:'profilerRendering',series:[series('waterSSPRSamples','Pixels reprojetés (budget)','counter',1/1000000)]},
 {id:'shadows',name:'Ombres · attente et mises à jour',group:'profilerRendering',series:[series('localShadowPending','En attente'),series('shadowUpdates','Passes / frame','delta'),series('pointShadows','Lumières à ombres')]},
 {id:'uploads',name:'Transferts anticipés · Kio estimés / frame',group:'profilerRendering',series:[series('surfacePreflightFrameEstimatedBytes','Surfaces','counter',1/1024)]},
 {id:'preflightCPU',name:'Temps CPU des opérations de préparation (ms)',group:'profilerRendering',series:[series('surfacePreflightFrameMs','Prétransfert GPU'),series('treeLODFrameMs','LOD arbres')]},
 {id:'geometry',name:'Ressources WebGL · nombre',group:'profilerResources',series:[series('profileGeometries','Géométries'),series('profileTextures','Textures'),series('profilePrograms','Programmes')]},
 {id:'memory',name:'Mémoire · Mio',group:'profilerResources',series:[series('treeLODCacheBytes','Cache LOD','counter',1/1048576),series('profileHeapBytes','Heap JS (si disponible)','counter',1/1048576)]},
 {id:'entities',name:'Entités et végétation · nombre',group:'profilerResources',series:[series('objects','Objets persistants','context'),series('biomeVegetation','Instances proches'),series('horizonBiomeVegetation','Instances distantes')]},
 {id:'forestTriangles',name:'Végétation distante · triangles',group:'profilerRendering',series:[series('horizonBiomeVegetationTriangles','Végétation naturelle'),series('horizonFoliageTriangles','Feuillage des arbres matérialisés')]},
 {id:'terrainMeshTriangles',name:'Terrain distant · surfaces et murs',group:'profilerRendering',series:[series('horizonPlanes','Surfaces avant fusion'),series('horizonPackedPlanes','Surfaces résidentes'),series('horizonWalls','Murs avant fusion'),series('horizonPackedWalls','Murs résidents')]},
 {id:'terrainOcclusion',name:'Occlusion du relief · géométrie écartée',group:'profilerRendering',series:[series('terrainOcclusionTriangles','Triangles potentiellement évités'),series('terrainOcclusionCulled','Lots masqués')]},
 {id:'blockMeshTriangles',name:'Blocs opaques · triangles',group:'profilerRendering',series:[series('reliefSourceTriangles','Faces individuelles'),series('reliefResidentTriangles','Triangles résidents'),series('reliefCameraTriangles','Soumis caméra')]},
 {id:'forestClusters',name:'Forêt naturelle distante · triangles',group:'profilerRendering',series:[series('horizonForestResidentTriangles','Résidents'),series('horizonForestCameraTriangles','Soumis caméra'),series('horizonForestFullTriangles','Équivalent détail maximal (adaptatif)')]},
 {id:'forestClusterCalls',name:'Forêt naturelle distante · lots et dessins',group:'profilerRendering',series:[series('horizonForestClusterBatches','Lots'),series('horizonForestCameraCalls','Dessins caméra'),series('horizonForestVisibleClusters','Lots adaptatifs visibles')]},
];
export function mountPerformancePanel(doc,trace,{settings,metadata,onChange,setCapture,notify=()=>{}}){
 const root=doc.getElementById('performanceProfiler'),body=root.querySelector('.profiler-body'),summary=root.querySelector('.profiler-summary'),status=root.querySelector('.profiler-status'),phaseTable=root.querySelector('.profiler-phases'),spikeTable=root.querySelector('.profiler-spikes'),chartHost=root.querySelector('.profiler-charts');
 const dock=doc.getElementById('performanceDock'),capture=doc.getElementById('profilerCapture'),toggle=doc.getElementById('profilerToggle'),quickExport=doc.getElementById('profilerExport'),quickStatus=doc.getElementById('profilerQuickStatus');
 let cards=new Map(),visible=false,signature='',lastRevision=-1,lastState='',dirty=true,configured=false,previousCapture=false,lastDraw=-Infinity;
 function refreshDock(){const recording=trace.enabled(),n=trace.count();capture.setAttribute('aria-pressed',String(recording));text(capture,recording?'Arrêter capture':'Démarrer capture');toggle.setAttribute('aria-expanded',String(visible));text(toggle,visible?'Masquer':'Graphiques');quickExport.disabled=!n;quickExport.title=n?'Exporter les '+n+' frames enregistrées':'Démarrez une capture pour obtenir des mesures';root.querySelector('[data-profiler-export]').disabled=!n;root.querySelector('[data-profiler-pause]').disabled=!recording;text(quickStatus,(recording?(trace.paused()?'En pause':'Capture active'):'Capture arrêtée')+' · '+integer(n)+' frames');}
 function show(on=true){visible=!!on;root.hidden=!visible;refreshDock();if(visible)draw(true)}
 function togglePanel(){show(!visible)}
 body.addEventListener('scroll',()=>{dirty=true},{passive:true});
 const text=(el,v)=>{if(el.textContent!==v)el.textContent=v};
 function download(){
  if(!trace.count()){notify('Aucune mesure. Démarrez une capture et déplacez-vous dans le monde.');return false}
  const v=settings(),report=trace.report({seconds:Number(v.profilerHistory),threshold:Number(v.profilerSpike),metadata:metadata()});
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=doc.createElement('a');a.href=url;a.download='brume-performance-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('Export de '+report.frames.length+' frames lancé.');return true;
 }
 function pause(){if(!trace.enabled()){notify('Démarrez d’abord une capture.');return}trace.pause(!trace.paused());onChange();draw(true)}
 function reset(){trace.reset();draw(true)}
 root.querySelector('[data-profiler-pause]').onclick=pause;
 root.querySelector('[data-profiler-reset]').onclick=reset;
 root.querySelector('[data-profiler-export]').onclick=download;
 root.querySelector('[data-profiler-close]').onclick=()=>show(false);capture.onclick=()=>setCapture(!trace.enabled());toggle.onclick=togglePanel;quickExport.onclick=download;
 for(const el of [root,dock])for(const name of ['pointerdown','pointerup','click','dblclick','wheel','contextmenu','keydown','keyup'])el.addEventListener(name,e=>{if((name==='keydown'||name==='keyup')&&['F8','F10','Escape'].includes(e.key))return;e.stopPropagation()});
 function configure(v){
  const on=!!v.profiler;trace.configure(on);
  if(on&&(!configured||!previousCapture))visible=true;
  configured=true;previousCapture=on;root.hidden=!visible;refreshDock();
  if(visible)draw(true);
 }
 function makeChart(c){
  const card=doc.createElement('section'),title=doc.createElement('h4'),canvas=doc.createElement('canvas'),legend=doc.createElement('div');card.className='profiler-chart';title.textContent=c.name;canvas.height=90;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',c.name);legend.className='profiler-legend';card.append(title,canvas,legend);chartHost.append(card);return {card,canvas,legend,c};
 }
 function drawChart(card,frames,end,seconds){
  const {canvas,legend,c}=card;
  const latest=frames.at(-1),all=c.series.map((s,i)=>({s,color:colors[i%colors.length],latest:latest?s.value(latest):null}));
  if(legend.children.length!==all.length)legend.replaceChildren(...all.map(()=>doc.createElement('span')));all.forEach((a,i)=>{const el=legend.children[i];el.style.color=a.color;text(el,a.s.label+' '+fmt(a.latest))});
  const rect=canvas.getBoundingClientRect(),view=body.getBoundingClientRect();
  if(rect.bottom<view.top||rect.top>view.bottom||!rect.width)return;
  const w=Math.max(100,Math.round(rect.width)),h=90,d=Math.min(1.5,doc.defaultView.devicePixelRatio||1),ctx=canvas.getContext('2d');if(!ctx)return;
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
  ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);ctx.font='10px system-ui';ctx.textBaseline='middle';
  const left=42,right=w-6,top=5,bottom=h-17,n=Math.max(1,Math.floor(right-left)),start=end-seconds*1000;
  let max=c.ref||1;
  for(const f of frames)for(const {s}of all){const v=s.value(f);if(Number.isFinite(v))max=Math.max(max,v)}
  max*=1.08;
  const yy=v=>bottom-(bottom-top)*Math.max(0,v)/max;
  ctx.strokeStyle='#ffffff17';ctx.fillStyle='#adbdb5';
  for(let i=0;i<=3;i++){const y=top+(bottom-top)*i/3;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();ctx.fillText(fmt(max*(1-i/3),max>=100?0:1),1,y)}
  ctx.fillText('-'+seconds+' s',left,h-6);ctx.textAlign='right';ctx.fillText('0 s',right,h-6);ctx.textAlign='left';
  if(c.ref){ctx.strokeStyle='#d7b87288';ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(left,yy(c.ref));ctx.lineTo(right,yy(c.ref));ctx.stroke();ctx.setLineDash([])}
  // Per-pixel min/max envelopes preserve one-frame spikes even at high Hz.
  for(const {s,color}of all){
   const lo=new Float64Array(n).fill(Infinity),hi=new Float64Array(n).fill(-Infinity);
   for(const f of frames){const v=s.value(f),x=Math.min(n-1,Math.floor((f.now-start)/(seconds*1000)*n));if(x<0||!Number.isFinite(v))continue;lo[x]=Math.min(lo[x],v);hi[x]=Math.max(hi[x],v)}
   ctx.strokeStyle=color;ctx.lineWidth=1.2;ctx.beginPath();
   for(let x=0;x<n;x++)if(hi[x]!==-Infinity){const y=yy(lo[x]),z=yy(hi[x]);ctx.moveTo(left+x,y);ctx.lineTo(left+x,Math.min(y-.5,z));if(x&&hi[x-1]!==-Infinity){ctx.moveTo(left+x-1,yy(hi[x-1]));ctx.lineTo(left+x,z)}}ctx.stroke();
  }
 }
 function table(el,headers,rows){
  const t=doc.createElement('table'),head=doc.createElement('thead'),tr=doc.createElement('tr');
  for(const label of headers){const th=doc.createElement('th');th.textContent=label;tr.append(th)}head.append(tr);t.append(head);const b=doc.createElement('tbody');
  for(const row of rows){const tr=doc.createElement('tr');for(const value of row){const td=doc.createElement('td');td.textContent=value;tr.append(td)}b.append(tr)}t.append(b);el.replaceChildren(t);
 }
 function draw(force=false){
  if(doc.hidden)return;refreshDock();if(!visible)return;
  const v=settings(),seconds=Number(v.profilerHistory)||30,threshold=Number(v.profilerSpike)||33.3,f=trace.latest(),end=f?.now??performance.now(),now=performance.now();
  // Graph redraws are presentation work, not part of measurement. Bound
  // their frequency while retaining every raw frame and GPU query.
  if(!force&&!dirty&&trace.enabled()&&!trace.paused()&&now-lastDraw<1000)return;
  const state=!trace.enabled()?'Capture arrêtée · historique conservé':trace.paused()?'Capture en pause':!f?'En attente de rendu':performance.now()-f.now>600?'Repos · historique conservé':'Capture en cours';
  const revision=trace.revision();if(!force&&!dirty&&lastRevision===revision&&lastState===state)return;lastRevision=revision;lastState=state;dirty=false;lastDraw=now;
  const frames=trace.window(seconds),s=summarizeFrames(frames);
  text(status,state+' · GPU '+(v.profilerGPU?(f?.counters.profileGpuSupported===1?'mesuré (si résultat prêt)':f?.counters.profileGpuSupported===0?'non disponible':'en attente'):'désactivé')+' · '+integer(s.count)+' frames'+(v.profilerGPU&&f?.counters.profileGpuSupported===1?' · '+integer(f.counters.gpuQueriesPending)+' requêtes en attente / '+integer(f.counters.gpuQueriesDropped)+' ignorées':''));
  text(root.querySelector('[data-profiler-pause]'),trace.paused()?'Reprendre':'Pause');
  text(summary,'FPS '+fmt(s.fps)+'  |  CPU '+fmt(s.avgCPU)+' ms  |  GPU '+fmt(s.avgGPU)+' ms\nP95 '+fmt(s.p95)+' · P99 '+fmt(s.p99)+' · max '+fmt(s.worst)+' ms · GPU '+integer(s.gpuCount)+' mesures');
  const phases=new Map();if(v.profilerPhases)for(const row of frames)for(const k in row.phases){const ms=row.phases[k];let a=phases.get(k);if(!a){a={sum:0,max:0};phases.set(k,a);}a.sum+=ms;a.max=Math.max(a.max,ms);}
  const ranked=[...phases].sort((a,b)=>b[1].max-a[1].max);
  const selected=charts.filter(c=>c.group==='base'||v[c.group]);if(v.profilerPhases){const top=ranked.slice(0,6).map(([k])=>series(k,k,'phase'));if(top.length)selected.splice(2,0,{id:'phaseTimeline',name:'Phases CPU · 6 pics les plus élevés (ms)',series:top.sort((a,b)=>a.key.localeCompare(b.key))})}
  const key=selected.map(c=>c.id).join('|');if(key!==signature){signature=key;chartHost.replaceChildren();cards=new Map(selected.map(c=>[c.id,makeChart(c)]))}
  for(const definition of selected){const c=cards.get(definition.id);c.c=definition;drawChart(c,frames,end,seconds)}
  phaseTable.hidden=!v.profilerPhases;spikeTable.hidden=!v.profilerSpikes;
  if(v.profilerPhases){
   // Reuse the phase aggregates already computed for the timeline.
   table(phaseTable,['Phase CPU (ms)','Dernière','Moy. / frame','Max'],ranked.map(([k,a])=>[k,fmt(f?.phases[k]),fmt(a.sum/Math.max(1,frames.length)),fmt(a.max)]));
  }
  if(v.profilerSpikes){
   const slow=frames.filter(f=>Math.max(f.interval||0,f.cpu,f.gpu||0)>=threshold).slice(-12).reverse();
   table(spikeTable,['Pic récent','Frame / CPU / GPU (ms)','Phase CPU maximale','Travaux simultanés'],slow.map(f=>{
    const p=Object.entries(f.phases).sort((a,b)=>b[1]-a[1])[0],d=Object.entries(f.delta).filter(([k])=>!['terrainReuses','reliefSectorHits','surfacePreflightEstimatedBytes','nearSectorReuses','horizonSectorReuses'].includes(k)).sort((a,b)=>b[1]-a[1]).slice(0,4);
    return [fmt((f.now-end)/1000)+' s',[f.interval,f.cpu,f.gpu].map(x=>fmt(x)).join(' / '),p?p[0]+' '+fmt(p[1]):'—',d.map(([k,n])=>k+' +'+n).join(', ')||'—'];
   }));
   const note=doc.createElement('p');note.textContent='Événements navigateur / CPU : '+trace.events().length+' (si pris en charge). Seuil : '+threshold+' ms. Les travaux simultanés sont des corrélations, pas une preuve de causalité.';spikeTable.append(note);const events=trace.events().slice(-8).reverse();if(events.length){const details=doc.createElement('div');table(details,['Événement navigateur / CPU','Durée (ms)','Début relatif'],events.map(e=>[e.type,fmt(e.duration),fmt((e.start-end)/1000)+' s']));spikeTable.append(details)}
  }
 }
 return {configure,draw,pause,reset,download,show,togglePanel};
}
