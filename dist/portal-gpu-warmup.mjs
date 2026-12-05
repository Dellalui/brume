import * as T from './vendor/three.module.min.js';
// One small offscreen job per animation frame. A resident CPU scene is
// not necessarily a resident GPU scene (program link, attributes, textures).
// No worker touches WebGL and no stale portal image is published.
const LAYER=30;
const renderable=o=>o.isMesh||o.isLine||o.isPoints||o.isSprite;
const materials=o=>Array.isArray(o.material)?o.material:[o.material];
function collect(scene,eye,exclude){
 const blocked=new Set(exclude),objects=[],lights=[];
 function visit(o){
  if(!o.visible||blocked.has(o))return;
  if(o.layers.test(eye.layers)){
   if(o.isLight)lights.push(o);
   else if(renderable(o)&&o.material&&materials(o).some(m=>m?.visible!==false))objects.push(o);
  }
  for(const child of o.children)visit(child);
 }
 visit(scene);return {objects,lights};
}
function representatives(objects){
 const seen=new Set(),out=[];
 for(const o of objects){
  const g=o.geometry,attributes=Object.entries(g?.attributes||{}).map(([k,a])=>k+':'+a.itemSize).sort().join(',');
  const key=JSON.stringify([materials(o).map(m=>[m?.id,m?.version]),o.type,!!o.isInstancedMesh,!!o.instanceColor,!!o.morphTexture,!!o.isSkinnedMesh,!!o.isBatchedMesh,attributes,Object.keys(g?.morphAttributes||{}).sort(),o.receiveShadow]);
  if(seen.has(key))continue;seen.add(key);out.push(o);
 }
 return out;
}
function bytes(o){
 const g=o.geometry,attrs=[...Object.values(g?.attributes||{}),g?.index,o.instanceMatrix,o.instanceColor];
 return attrs.reduce((n,a)=>n+(a?.array?.byteLength||a?.data?.array?.byteLength||0),0);
}
function batchFor(items,start,upload,maxObjects,maxBytes){
 const list=[];let total=0;
 for(let i=start;i<items.length&&list.length<maxObjects;i++){
  const o=items[i],size=upload?bytes(o):0;
  if(list.length&&total+size>maxBytes)break;
  total+=size;list.push(o);
 }
 return list;
}
export function createPortalGpuWarmup(gpu,{clock=()=>performance.now(),maxCompile=1,maxUpload=8,maxBytes=2*1024*1024,reusePlan=false,onError=()=>{}}={}){
 let jobs=new WeakMap(),target=null,disposed=false,slices=0,compileBatches=0,uploadBatches=0,failures=0,lastMs=0,maxMs=0,last=null;
 const supported=gpu?.isWebGLRenderer&&typeof gpu.compile==='function'&&typeof gpu.properties?.get==='function';
 const done={captureReady:true,handoffReady:true,progress:1,failed:false};
 function withState(phase,exclude,fn){
  const prior=gpu.getRenderTarget(),face=gpu.getActiveCubeFace?.()??0,mip=gpu.getActiveMipmapLevel?.()??0,shadow=gpu.shadowMap;
  const enabled=shadow?.enabled,auto=shadow?.autoUpdate,needs=shadow?.needsUpdate,autoClear=gpu.autoClear,infoAuto=gpu.info?.autoReset,hidden=[];
  try{
   if(shadow){shadow.enabled=phase.shadow;shadow.autoUpdate=false;shadow.needsUpdate=false;}
   if(gpu.info)gpu.info.autoReset=false;gpu.autoClear=true;
   if(!phase.screen){target??=new T.WebGLRenderTarget(32,32,{depthBuffer:true,stencilBuffer:false});gpu.setRenderTarget(target);}else gpu.setRenderTarget(null);
   for(const root of exclude)if(root?.visible){root.visible=false;hidden.push(root);}
   return fn();
  }finally{
   for(const root of hidden)root.visible=true;gpu.setRenderTarget(prior,face,mip);gpu.autoClear=autoClear;
   if(shadow){shadow.enabled=enabled;shadow.autoUpdate=auto;shadow.needsUpdate=needs;}
   if(gpu.info)gpu.info.autoReset=infoAuto;
  }
 }
 function compile(scene,eye,list){
  // Three r180's compile(object,camera,targetScene) uses the target
  // scene's real lights and traverses only the submitted object(s).
  const subset={traverse(fn){for(const o of list)fn(o);},traverseVisible(){}};
  const programs=new Set();
  for(const m of gpu.compile(subset,eye,scene)||[]){
   // Keep the program objects, not a mutable material.currentProgram.
   // Poll on our own frame, never leave a callback accessing a disposed map.
   const props=gpu.properties.get(m);
   for(const program of props.programs?.values()||[])programs.add(program);
   if(props.currentProgram)programs.add(props.currentProgram);
  }
  return programs;
 }
 function upload(scene,eye,list,lights){
  const camera=eye.clone(),saved=[],intensities=[],ranges=new Map();
  const multiGeometry=new Set(list.filter(o=>Array.isArray(o.material)).map(o=>o.geometry));
  camera.layers.set(LAYER);
  try{
   for(const light of lights)if(light.castShadow&&light.shadow&&!light.shadow.map){intensities.push([light,light.shadow.intensity]);light.shadow.intensity=0;}
   for(const o of [...list,...lights]){
    saved.push([o,o.layers.mask,o.frustumCulled,o.isInstancedMesh?o.count:null]);
    o.layers.enable(LAYER);
    if(!o.isLight)o.frustumCulled=false;
    // Attribute uploads use the actual buffers even for one triangle.
    // Never rasterize a forest just to warm a 32px scratch target.
    // Keep multi-material draw groups intact so all textures are touched.
    if(o.isInstancedMesh)o.count=Math.min(o.count,1);
    const g=o.geometry;
    if(g?.setDrawRange&&!multiGeometry.has(g)&&!ranges.has(g)){
     ranges.set(g,{...g.drawRange,instanceCount:g.isInstancedBufferGeometry?g.instanceCount:null});
     g.setDrawRange(g.drawRange.start,Math.min(3,g.drawRange.count));
     if(g.isInstancedBufferGeometry)g.instanceCount=Math.min(1,g.instanceCount);
    }
   }
   gpu.render(scene,camera);
  }finally{
   for(const [o,mask,frustum,count]of saved){o.layers.mask=mask;o.frustumCulled=frustum;if(count!==null)o.count=count;}
   for(const [g,r]of ranges){g.setDrawRange(r.start,r.count);if(r.instanceCount!==null)g.instanceCount=r.instanceCount;}
   for(const [light,intensity]of intensities)light.shadow.intensity=intensity;
  }
 }
 function status(job){
  if(job.failed)return {...done,failed:true};
  if(job.finished)return done;
  const captureReady=job.phase>=job.capturePhases,handoffReady=job.retained||job.phase>=job.phases.length;
  const complete=job.phases.slice(0,job.phase).reduce((n,p)=>n+p.items.length,0)+job.cursor;
  return {captureReady,handoffReady,progress:job.total?Math.min(1,complete/job.total):1,failed:false};
 }
 function step(state,eye,{player=false,retained=false}={}){
  lastMs=0;
  if(disposed||!supported||!state?.scene||!eye?.isCamera)return done;
  const scene=state.scene,key=JSON.stringify([state.map.id,state.epoch,state.revision,state.region?.key,state.observationKey||'',retained,player,state.shadowsEnabled,state.wantsShadows]);
  let job=jobs.get(scene);
  if(!job||job.map!==state.map||job.key!==key){
   const exclude=[...(state.exclude||[]),...[...(state.cache?.values()||[])].map(v=>v.root).filter(r=>r?.userData.portalSurface)];
   const capture=collect(scene,eye,exclude),front=reusePlan?(player||retained?null:exclude.length?collect(scene,eye,[]):capture):collect(scene,eye,[]);
   const captureReps=representatives(capture.objects);
   const capShadow=!!(retained&&state.shadowsEnabled),frontShadow=!!state.wantsShadows;
   const phases=[{items:captureReps,shadow:capShadow,screen:false,upload:false,exclude,lights:capture.lights},
    {items:retained?(reusePlan?captureReps:representatives(capture.objects)):capture.objects,shadow:capShadow,screen:false,upload:true,exclude,lights:capture.lights}];
   const capturePhases=phases.length;
   if(!player&&!retained){
    const reps=reusePlan&&front===capture?captureReps:representatives(front.objects);
    // Warm both outputs: the foreground may draw directly to sRGB or
    // through the linear water framebuffer. No actual canvas draw here.
    phases.push({items:reps,shadow:frontShadow,screen:true,upload:false,exclude:[],lights:front.lights},
     {items:reps,shadow:frontShadow,screen:false,upload:false,exclude:[],lights:front.lights},
     {items:reps,shadow:frontShadow,screen:false,upload:true,exclude:[],lights:front.lights});
   }
   job={key,map:state.map,phases,capturePhases,phase:0,cursor:0,pending:null,retained,total:phases.reduce((n,p)=>n+p.items.length,0),failed:false};
   jobs.set(scene,job);
  }
  const advance=()=>{while(job.phase<job.phases.length&&job.cursor>=job.phases[job.phase].items.length){job.phase++;job.cursor=0;}if(job.phase>=job.phases.length){job.finished=true;job.phases=[];job.pending=null;}};
  if(!job.failed&&!job.finished)advance();last=status(job);if(job.failed||job.finished)return last;
  const before=clock();
  try{
   const phase=job.phases[job.phase];
   if(job.pending){
    if([...job.pending.programs].some(p=>typeof p.isReady==='function'&&!p.isReady()))return last;
    job.cursor+=job.pending.count;job.pending=null;advance();return last=status(job);
   }
   const uploadLimit=Math.max(1,Math.min(maxUpload,Math.floor(maxUpload*4/Math.max(4,job.lastUploadMs||0))));
   const list=batchFor(phase.items,job.cursor,phase.upload,phase.upload?uploadLimit:maxCompile,maxBytes);
   // A preview refresh may have retired a mesh since the plan was made.
   const live=list.filter(o=>o.parent&&o.material);
   if(!live.length){job.cursor+=list.length;advance();return last=status(job);}
   slices++;
   if(phase.upload){
    withState(phase,phase.exclude,()=>upload(scene,eye,live,phase.lights));uploadBatches++;job.lastUploadMs=clock()-before;
    job.cursor+=list.length;advance();
   }else{
    const programs=withState(phase,phase.exclude,()=>compile(scene,eye,live));compileBatches++;
    job.pending={programs,count:list.length};
   }
   return last=status(job);
  }catch(error){job.failed=true;job.pending=null;job.phases=[];failures++;onError(error,state.map);return last=status(job);}
  finally{lastMs=clock()-before;maxMs=Math.max(maxMs,lastMs);}
 }
 return {step,beginFrame(){last=null;lastMs=0;},stats:()=>({portalGpuWarmSlices:slices,portalGpuCompileBatches:compileBatches,portalGpuUploadBatches:uploadBatches,portalGpuWarmFailures:failures,portalGpuWarmMs:lastMs,portalGpuWarmMaxMs:maxMs,portalGpuWarmProgress:last?.progress??0,portalGpuCaptureReady:Number(last?.captureReady??false),portalGpuHandoffReady:Number(last?.handoffReady??false)}),
  dispose(){disposed=true;target?.dispose();target=null;jobs=new WeakMap();last=null;}};
}
