// Optional visual-only background solver for generated, source-free water.
// Solid collision stays live; no derived lava can exist in the admitted state.
// One in-flight snapshot, latest requested revision only, exact sync fallback.
export function createDeferredReservoirCache({solve,generated,isLiquid,workerFactory,canReuseRemoval=()=>false,notify=()=>{},deferTask=(fn,ms)=>setTimeout(fn,ms),cancelTask=id=>clearTimeout(id),timeoutMs=10000}){
 let state=null,worker=null,active=null,scheduled=null,failed=false,serial=0,submitted=0,completed=0,dropped=0,fallbacks=0,published=0,proofReuses=0,coldRejected=null,coldRequests=0,coldPublished=0,coldFallbacks=0,postMs=0,postMaxMs=0,frontierAdopted=0,frontierRejected=0,frontierAdoptMaxMs=0;
 const structural=m=>(m.buildRevision||0)-(m.forestBuildRevision||0);
 const context=(m,mode)=>JSON.stringify([mode,m.width,m.height,m.worldType,m.chunks.length,m.groups?.map(g=>[g.id,g.visible]),m.terrainGenerator,m.environment?.season]);
 const capture=(m,mode)=>({map:m,mode,context:context(m,mode),block:m.blockRevision||0,structural:structural(m),blocks:m.blocks,ground:m.ground,floor:m.floor,chunks:m.chunks,generator:m.terrainGenerator,objects:m.objects});
 const sameContext=(a,b)=>a&&a.map===b.map&&a.context===b.context&&a.blocks===b.blocks&&a.ground===b.ground&&a.floor===b.floor&&a.chunks===b.chunks&&a.generator===b.generator;
 const same=(a,b)=>sameContext(a,b)&&a.block===b.block&&a.structural===b.structural;
 const onlyReservoir=result=>!!result&&Array.isArray(result.cells)&&Array.isArray(result.irregular)&&!result.irregular.length&&result.cells.every(b=>b.kind==='water'&&b.naturalSpill===true&&!b.source&&!b.object);
 const noSources=m=>{
  for(const column of Object.values(m.blocks||{}))for(const material of Object.values(column))if(isLiquid(material))return false;
  return !(m.objects||[]).some(o=>o.type==='block'&&isLiquid(o.material));
 };
 function validEdit(old,next,edit,manual=false){
  const c=edit?.changes;
  return sameContext(old,next)&&edit?.impactOnly&&(manual||!edit.manualRemoval)&&edit.map===next.map&&edit.previousBlockRevision===old.block&&edit.previousStructuralBuildRevision===old.structural&&edit.blockRevision===next.block&&edit.buildRevision===(next.map.buildRevision||0)&&edit.previousObjects===old.objects&&edit.removedTreesOnly&&Array.isArray(c?.groundColumns)&&Array.isArray(c?.voxels)&&Array.isArray(c?.addedVoxels)&&Array.isArray(c?.objects)&&!c.naturalTreePromotions&&c.addedVoxels.every(id=>{
   const [x,y,z]=id.split(',');return !isLiquid(next.map.blocks?.[x+','+y]?.[z]);
  });
 }
 function fail(){
  if(failed)return;failed=true;fallbacks++;
  if(scheduled!==null){cancelTask(scheduled);scheduled=null;}
  if(active){cancelTask(active.timeout);active=null;}
  worker?.terminate();worker=null;
  if(state?.pending)notify();
 }
 function ensure(){
  if(failed)return false;
  if(worker)return true;
  try{worker=workerFactory?.()||null;}catch{fail();return false;}
  if(!worker){failed=true;return false;}
  worker.onmessage=({data})=>{
   if(!active||data.id!==active.id)return;
   const job=active;cancelTask(job.timeout);active=null;
   if(data.error||!onlyReservoir(data.result)){fail();return;}
   completed++;
   if(state===job.target&&same(state,capture(state.map,state.mode))&&state.pending){
    if(state.result===null){
     coldPublished++;
     // The main solve cache must not be empty when this scene becomes the
     // foreground. Adopt only the snapshot of this validated cold job.
     if(typeof solve.adoptReservoirState==='function'){
      const start=performance.now();let adopted=false;
      try{adopted=solve.adoptReservoirState(state.map,state.mode,data.result,data.frontier,data.proof);}catch{}
      frontierAdoptMaxMs=Math.max(frontierAdoptMaxMs,performance.now()-start);
      if(adopted)frontierAdopted++;else frontierRejected++;
     }
    }
    state.result=data.result;state.pending=false;
    state.proof=data.proof?.dependencies instanceof Set&&typeof data.proof.fixedStructures==='boolean'?data.proof:null;published++;
   }else dropped++;
   notify();pump();
  };
  worker.onerror=fail;worker.onmessageerror=fail;return true;
 }
 function pump(){
  if(failed||active||scheduled!==null||!state?.pending)return;
  // Do not serialize a full map on the impact's render callback.
  scheduled=deferTask(()=>{
   scheduled=null;
   if(failed||active||!state?.pending||!same(state,capture(state.map,state.mode)))return;
   const target=state,id=++serial;
   active={id,target,timeout:deferTask(fail,timeoutMs)};
   const start=performance.now();
   try{worker.postMessage({id,map:target.map,mode:target.mode,adoptFrontier:target.result===null});submitted++;}catch{fail();}
   finally{postMs=performance.now()-start;postMaxMs=Math.max(postMaxMs,postMs);}
  },0);
 }
 // A cold portal has no safe previous image of the destination. Wait for
 // the exact source-free result before publishing or promoting that scene.
 // Do not change collision policy: cold results are not waterOnly shortcuts.
 function prepareCold(map,mode){
  const next=capture(map,mode);
  if(same(state,next)){
   if(state.pending&&state.result===null&&!failed){pump();return true;}
   return false;
  }
  if(failed||!generated(map)||same(coldRejected,next))return false;
  let count=0;const ground=map.ground||{};
  for(const key in ground)if(Object.hasOwn(ground,key)&&++count>=256)break;
  // Small/dry unedited maps use the cheap exact synchronous path. Explicit
  // sources (even hidden ones) retain the existing object identity semantics.
  if(count<256||!noSources(map)||!ensure()){coldRejected=next;return false;}
  coldRejected=null;state={...next,result:null,safe:undefined,pending:true};coldRequests++;pump();return true;
 }
 function get(map,W,mode,edit=null,defer=false){
  const next=capture(map,mode);
  if(same(state,next)){
   if(!state.pending)return state.result;
   if(defer&&!failed&&state.result!==null){pump();return state.result;}
  }
  // A published worker result is authoritative. A subsequent verified
  // manual removal outside its exact dependencies needs no synchronous
  // reconciliation of the older main-thread cache. Any intersecting,
  // unknown or pending edit still takes the existing exact path.
  if(state?.safe&&!state.pending&&state.proof&&edit?.manualRemoval&&validEdit(state,next,edit,true)&&canReuseRemoval({...state.proof,result:state.result},map,W,edit)){
   state={...next,result:state.result,safe:true,pending:false,proof:state.proof};proofReuses++;return state.result;
  }
  if(defer&&!failed&&state?.result&&generated(map)&&validEdit(state,next,edit)&&(state.pending||state.result.cells.length>512||edit.changes.groundColumns.length>128)){
   // First admission checks every explicit source, including hidden/blocked
   // sources. Subsequent verified removals cannot introduce a new source.
   const safe=state.safe??(onlyReservoir(state.result)&&noSources(map));
   if(safe&&ensure()){
    state={...next,result:state.result,safe:true,pending:true};
    pump();return state.result;
   }
  }
  if(state?.pending&&state.result===null&&same(state,next))coldFallbacks++;
  const result=solve(map,W,mode,edit);
  state={...next,result,safe:undefined,pending:false};
  return result;
 }
 get.prepareCold=prepareCold;
 get.dispose=()=>{
  failed=true;if(scheduled!==null)cancelTask(scheduled);scheduled=null;
  if(active)cancelTask(active.timeout);active=null;
  if(worker){worker.onmessage=worker.onerror=worker.onmessageerror=null;worker.terminate();worker=null;}
  state=coldRejected=null;
 };
 get.waterOnly=map=>!!state?.safe&&state.mode==='mj'&&same(state,capture(map,'mj'));
 get.stats=()=>({liquidWorkerSubmitted:submitted,liquidWorkerCompleted:completed,liquidWorkerDropped:dropped,liquidWorkerPublished:published,liquidWorkerProofReuses:proofReuses,liquidWorkerFallbacks:fallbacks,liquidWorkerPending:Number(!!state?.pending),liquidWorkerColdRequests:coldRequests,liquidWorkerColdPublished:coldPublished,liquidWorkerColdFallbacks:coldFallbacks,liquidWorkerPostMs:postMs,liquidWorkerPostMaxMs:postMaxMs,liquidWorkerFrontierAdopted:frontierAdopted,liquidWorkerFrontierRejected:frontierRejected,liquidWorkerFrontierAdoptMaxMs:frontierAdoptMaxMs});
 return get;
}
