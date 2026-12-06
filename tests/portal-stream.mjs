import assert from 'node:assert/strict';
import {createPortalScenePool,createPortalEpochs,portalPreviewHorizon} from '../dist/portal-stream.mjs';
import {createRenderRegion} from '../dist/render-region.mjs';
import {createWorldLoading} from '../dist/world-loading.mjs';
const a={id:'a',width:4096,height:4096,objects:[],buildRevision:1,renderSettings:{far:80}},b={id:'b',width:4096,height:4096,objects:[],buildRevision:2,renderSettings:{far:80}},c={...b,id:'c'};
const revision=m=>[m.blockRevision||0,m.buildRevision||0,m.forestRevision||0,m.editLevel||0,m.width,m.height].join(':');
let now=0,made=0,prepared=0,disposals=0,ready=true,fail=false;
function core(name){
 let s=null,visible=name==='primary';const cache=new WeakMap();
 return {name,portalRegion:(m,p,far)=>createRenderRegion({position:p},m,{cache,farOverride:far}),portalSnapshot:()=>s,
 install(m,region,epoch,ok){s={map:m,region,epoch,revision:revision(m),ready:ok};},setPortalActive(on){visible=on;},get visible(){return visible;},dispose(){disposals++;}};
}
const first=core('primary'),p={x:1000,y:8,z:1000},q={x:3000,y:8,z:3000};
first.install(a,first.portalRegion(a,p,80),5,true);
const pool=createPortalScenePool(first,{clock:()=>now,make(){made++;return core('spare');},prepare(core,{map,region,epoch,horizon}){if(fail)throw Error('cold worker');prepared++;assert(region.chunks.size<100);assert(horizon<=128);core.install(map,region,epoch,ready);}});
const opts={map:a,mode:'mj',terrainEpoch:5,portalWorldMaps:[a,b,c],localVideo:{horizon:'128'}},req={map:b,eye:{},exit:q,opts,quality:'high'};
pool.begin(opts);ready=false;let state=pool.request(req);assert(state&&!state.ready);assert.equal(state.epoch,6);assert(state.region.cell(q.x,q.z));assert(!state.region.cell(p.x,p.z));assert.equal(made,1);assert(!pool.canPromote(b,q,6));assert(!pool.promote(b,q,6));
assert.equal(pool.request({...req,map:c}),null,'only one secondary destination per frame');
now=80;ready=true;pool.begin(opts);state=pool.request(req);assert(state.ready);assert.equal(prepared,2);assert(!pool.canPromote(b,q,5));assert(pool.canPromote(b,q,6));assert.equal(pool.active.name,'primary','readiness check does not switch scene');assert(!pool.promote(b,q,5));assert(pool.promote(b,q,6));assert.equal(pool.active.name,'spare');assert(pool.active.visible&&!first.visible);
const opts2={...opts,map:b,terrainEpoch:6};pool.begin(opts2);state=pool.request({map:a,eye:{},exit:p,opts:opts2,quality:'low'});assert(state.ready&&state.epoch===7);assert.equal(made,1,'reuse the previous scene for return');
a.buildRevision++;assert(!pool.canPromote(a,p,7));assert(!pool.promote(a,p,7),'stale geometry cannot bypass loading');
now=160;pool.begin(opts2);state=pool.request({map:a,eye:{},exit:p,opts:opts2,quality:'low'});assert(state.ready);assert(pool.promote(a,p,7));assert.equal(pool.active.name,'primary');assert(first.visible);
now+=16000;pool.begin({...opts,map:a,terrainEpoch:7});assert.equal(pool.stats().portalSecondaryScenes,0);assert.equal(disposals,1);
fail=true;const bad={...req,opts:{...opts,terrainEpoch:7}};assert.equal(pool.request(bad),null);const count=made;now+=100;pool.begin(opts);assert.equal(pool.request(bad),null);assert.equal(made,count,'failed context has bounded retry cadence');
pool.dispose();assert.equal(disposals,3);
// Independent residency caches must not oscillate when previewing another
// area of the same infinite map.
const cacheA=new WeakMap(),cacheB=new WeakMap();
const ra=createRenderRegion({position:p},a,{cache:cacheA,farOverride:32}),rb=createRenderRegion({position:q},a,{cache:cacheB,farOverride:32});
assert.notEqual(ra.key,rb.key);assert.equal(createRenderRegion({position:p},a,{cache:cacheA,farOverride:32}),ra);
const frames=[],events=[],loading=createWorldLoading({requestFrame:f=>frames.push(f),schedule(){},setLoading:(active,m)=>events.push([active,m.id])});
loading.begin(a);loading.adopt(b);while(frames.length)frames.shift()();assert(loading.beforeRender(b));assert.deepEqual(events,[[true,'a'],[false,'b']]);
console.log('PASS: bounded two-scene pool, revision/epoch safety, warm handoff and return, independent regions, idle disposal and retry backoff.');

// A manual or cold switch must free the old secondary working set before
// building its replacement; an actual warm promotion must retain it.
let freed=0;
const main=core('manual-primary');main.install(a,main.portalRegion(a,p,80),1,true);
const manual=createPortalScenePool(main,{clock:()=>0,make(){const spare=core('manual-spare');return {...spare,dispose(){freed++;}};},prepare(core,{map,region,epoch}){core.install(map,region,epoch,true);}});
const manualOpts={...opts,terrainEpoch:1};
manual.begin(manualOpts);assert(manual.request({...req,opts:manualOpts}).ready);
assert.equal(manual.stats().portalSecondaryScenes,1);
manual.begin({...manualOpts,map:c,terrainEpoch:2});assert.equal(manual.stats().portalSecondaryScenes,0);assert.equal(freed,1);
manual.dispose();
console.log('PASS: cold/manual map change releases previous secondary residency.');

// Map epochs must not change solely because the observer changes chart.
// On return, preserve the full resident working set instead of making
// another small preview. Real edits invalidate the retained snapshot.
const epochs=createPortalEpochs();
const home=core('home'),h=home.portalRegion(a,p,80);home.install(a,h,100,true);
let preparations=0,retime=0;
const resident=createPortalScenePool(home,{clock:()=>retime,make:()=>core('destination'),prepare(core,{map,region,epoch}){preparations++;core.install(map,region,epoch,true);}});
let source=a,activeEpoch=100;
const portalTerrainEpoch=m=>epochs.forMap(m,source,activeEpoch);
const fromA={...opts,terrainEpoch:activeEpoch,portalTerrainEpoch};
resident.begin(fromA);const dest=resident.request({...req,opts:fromA});
assert.equal(dest.epoch,101);assert.equal(preparations,1);
assert(resident.promote(b,q,101));source=b;activeEpoch=101;
const fromB={...fromA,map:b,terrainEpoch:activeEpoch};
resident.begin(fromB);let retained=resident.request({map:a,eye:{},exit:p,opts:fromB,quality:'low'});
assert(retained.retained&&retained.ready);assert.equal(retained.region,h);assert.equal(retained.epoch,100);assert.equal(preparations,1,'return does not prepare or shrink the former foreground');
retime+=500;resident.begin(fromB);retained=resident.request({map:a,eye:{},exit:p,opts:fromB,quality:'ultra'});
assert.equal(retained.region,h);assert.equal(preparations,1,'adaptive resolution does not rebuild parked geometry');
assert.equal(resident.stats().portalRetainedHits,2);
assert(resident.canPromote(a,p,100));
a.buildRevision++;
const fresh=portalTerrainEpoch(a);assert.notEqual(fresh,100);
assert(!resident.canPromote(a,p,fresh),'remote edits invalidate retained geometry');
retime+=100;resident.begin(fromB);const rebuilt=resident.request({map:a,eye:{},exit:p,opts:fromB,quality:'low'});
assert(rebuilt.ready&&!rebuilt.retained);assert.equal(rebuilt.epoch,fresh);assert.equal(preparations,2);
assert(resident.promote(a,p,fresh));resident.dispose();
console.log('PASS: unchanged map epochs and exact foreground residency survive a warm return; edits invalidate cached geometry.');

const publicMap={...b,id:'filtered-view',objects:[]},guestPrimary=core('guest-primary');
guestPrimary.install(a,guestPrimary.portalRegion(a,p,80),1,true);
const guestPool=createPortalScenePool(guestPrimary,{clock:()=>0,make:()=>core('guest-spare'),prepare(core,{map,region,epoch}){core.install(map,region,epoch,true);}});
const grants=new Map([['p',{map:publicMap}]]),guestOpts={map:a,mode:'selected',terrainEpoch:1,portalViews:grants,portalWorldMaps:[a,b]};
guestPool.begin(guestOpts);assert.equal(guestPool.request({map:b,eye:{},exit:q,opts:guestOpts,quality:'low'}),null,'raw MJ map is refused');
assert(guestPool.request({map:publicMap,eye:{},exit:q,opts:guestOpts,quality:'low'}).ready);
guestPool.begin(guestOpts);assert.equal(guestPool.stats().portalSecondaryScenes,1);
grants.clear();guestPool.begin(guestOpts);assert.equal(guestPool.stats().portalSecondaryScenes,0,'revoked public context is freed');
assert.equal(guestPool.request({map:publicMap,eye:{},exit:q,opts:guestOpts,quality:'low'}),null);guestPool.dispose();
console.log('PASS: authorized player residency and immediate revocation.');

let gpuTime=0,gpuCalls=0,mode='compile';
const gpuPrimary=core('gpu-primary');gpuPrimary.install(a,gpuPrimary.portalRegion(a,p,80),5,true);
const gpuPool=createPortalScenePool(gpuPrimary,{clock:()=>gpuTime,make:()=>core('gpu-spare'),prepare(core,{map,region,epoch}){core.install(map,region,epoch,true);},warmGpu(state,eye,{retained}){gpuCalls++;return {captureReady:mode!=='compile',handoffReady:retained||mode==='done',progress:mode==='compile'?.1:mode==='capture'?.5:1};}});
gpuPool.begin(opts);assert(!gpuPool.request(req).ready,'CPU ready alone is not a renderable GPU scene');assert(gpuPool.warming(b));assert(!gpuPool.canPromote(b,q,6));assert(!gpuPool.promote(b,q,6));
mode='capture';gpuTime+=16;gpuPool.begin(opts);const early=gpuPool.request(req);assert(early.ready&&early.captureAvailable&&!early.handoffReady,'opening can show while foreground programs compile');assert(!gpuPool.canPromote(b,q,6));
mode='done';gpuTime+=16;gpuPool.begin(opts);assert(gpuPool.request(req).ready);assert(!gpuPool.warming(b));assert(gpuPool.canPromote(b,q,6));assert(gpuPool.promote(b,q,6));assert.equal(gpuCalls,3);gpuPool.dispose();
console.log('PASS: GPU capture and foreground handoff readiness are independent.');

// A completed scene may be re-rendered with a new eye while its same
// resident region receives background updates. Never treat that optical
// continuity as permission to promote a not-yet-ready destination.
let stableTime=0,stableReady=true,stableGpu=true;
const stablePrimary=core('stable-primary');stablePrimary.install(a,stablePrimary.portalRegion(a,p,80),5,true);
const stablePool=createPortalScenePool(stablePrimary,{clock:()=>stableTime,make:()=>core('stable-spare'),prepare(core,{map,region,epoch}){core.install(map,region,epoch,stableReady);},warmGpu(){return {captureReady:stableGpu,handoffReady:stableGpu,progress:stableGpu?1:.5};}});
stablePool.begin(opts);assert(stablePool.request(req).captureAvailable,'complete initial scene becomes an optical resident');
stableTime=300;stableReady=false;stablePool.begin(opts);
let maintained=stablePool.request({...req,eye:{position:{x:1,y:2,z:3}}});
assert(!maintained.ready&&maintained.captureAvailable&&!maintained.handoffReady);assert(!stablePool.canPromote(b,q,6));
stableTime=600;stableReady=true;stableGpu=false;stablePool.begin(opts);maintained=stablePool.request(req);
assert(maintained.captureAvailable&&!maintained.ready&&!maintained.handoffReady,'existing geometry remains optically available during GPU maintenance');
b.buildRevision++;stableTime=900;stablePool.begin(opts);maintained=stablePool.request(req);
assert(!maintained.captureAvailable&&!maintained.ready,'an actual destination revision cannot inherit the earlier readiness');
stablePool.dispose();
console.log('PASS: stable optical residency across background preparation, strict traversal readiness and revision invalidation.');

// A cutaway observation is never promoted into the playable world.
let obsTime=0,obsPrepares=0;const obsPrimary=core('obs-primary');obsPrimary.install(a,obsPrimary.portalRegion(a,p,80),5,true);
const obsPool=createPortalScenePool(obsPrimary,{clock:()=>obsTime,make:()=>core('obs-spare'),prepare(core,{map,region,epoch}){obsPrepares++;core.install(map,region,epoch,true);}});
const observation={actorId:'npc',level:0,cutaway:true};
obsPool.begin(opts);const obs=obsPool.request({...req,observation});assert(obs.ready&&obs.observationKey);
assert(!obsPool.canPromote(b,q,6));assert(!obsPool.promote(b,q,6));assert.equal(obsPool.request(req),null,'a different optical context cannot borrow this scene in the same frame');
for(let i=1;i<=12;i++){obsTime=i*16;obsPool.begin(opts);assert(obsPool.request({...req,observation,exit:{...q,x:q.x+i*.04}}).ready);}assert.equal(obsPrepares,1,'character movement does not re-run static preparation every 50 ms');
obsTime=260;obsPool.begin(opts);assert(obsPool.request({...req,observation}).ready);assert.equal(obsPrepares,1,'ready observation does not rebuild every quarter second');
obsTime=760;obsPool.begin(opts);assert(obsPool.request({...req,observation,exit:{...q,x:q.x+10}}).ready);assert.equal(obsPrepares,2,'maintenance retains a moving target inside the resident region');
const observedResident=obsPool.request({...req,observation,exit:{...q,x:q.x+10}}).region;obsTime+=16;obsPool.begin(opts);assert.equal(obsPool.request({...req,observation,exit:{...q,x:q.x+12}}).region,observedResident,'sector crossing does not change observation residency');
obsTime+=16;obsPool.begin(opts);assert(obsPool.request(req).ready);assert(obsPool.canPromote(b,q,6));obsPool.dispose();
console.log('PASS: observation has separate scene context and cannot be promoted.');

// CPU/worker preparation is active warming, too: do not cold-fallback at 2s while an exact destination is still being built.
const cpuPrimary=core('cpu-primary');cpuPrimary.install(a,cpuPrimary.portalRegion(a,p,80),5,true);
let cpuReady=false;const cpuPool=createPortalScenePool(cpuPrimary,{clock:()=>100,make(){const x=core('cpu-spare'),snapshot=x.portalSnapshot;return {...x,portalSnapshot:()=>{const s=snapshot();return s?{...s,preparing:!cpuReady}:s;}};},prepare(x,{map,region,epoch}){x.install(map,region,epoch,cpuReady);}});
cpuPool.begin(opts);assert(!cpuPool.request(req).ready);assert(cpuPool.warming(b));assert(!cpuPool.warming(c));assert(!cpuPool.canPromote(b,q,6));cpuPool.dispose();assert(!cpuPool.warming(b));

// Progressive preview and arrival retain exact near terrain/guard band.
const {portalPreviewHorizon,portalArrivalReady}=await import('../dist/portal-stream.mjs');
const organic={...b,terrainGenerator:{version:5,treeMode:'organic'}},legacy={...b,terrainGenerator:{version:5,treeMode:'blocks'}};
assert.equal(portalPreviewHorizon(organic,opts),64);assert.equal(portalPreviewHorizon(legacy,opts),128);assert.equal(portalPreviewHorizon({...organic,width:32,height:32},opts),0);
const nearRegion=createRenderRegion({position:q},organic,{farOverride:32});
assert(portalArrivalReady({map:organic,region:nearRegion,eye:q,nearReady:true,ready:false},organic));
assert(!portalArrivalReady({map:organic,region:nearRegion,eye:q,nearReady:false,ready:true},organic));
assert(!portalArrivalReady({map:organic,region:{cell:(x,z)=>x===q.x&&z===q.z},eye:q,nearReady:true},organic));
assert(!portalArrivalReady({map:legacy,region:nearRegion,eye:q,nearReady:true,ready:false},legacy));
assert(!portalArrivalReady({map:b,region:nearRegion,nearReady:true,ready:true},organic));
console.log('PASS: bounded organic portal preview and committed near arrival, legacy readiness and guard band.');

const budgetPrimary=core('budget-primary');budgetPrimary.install(a,budgetPrimary.portalRegion(a,p,80),5,true);
let allowBudget=false,budgetCalls=0,budgetRecorded=0;
const budgetPool=createPortalScenePool(budgetPrimary,{clock:()=>0,make:()=>core('budget-spare'),frameBudget:{allow(_key,{urgent}){return urgent||allowBudget},record(){budgetRecorded++}},prepare(core,{map,region,epoch}){budgetCalls++;core.install(map,region,epoch,true);}});
budgetPool.begin(opts);assert.equal(budgetPool.request({...req,urgent:false}),null);assert.equal(budgetCalls,0);assert(!budgetPool.canPromote(b,q,6));
budgetPool.begin(opts);assert(budgetPool.request({...req,urgent:true}).ready);assert.equal(budgetCalls,1);assert.equal(budgetRecorded,1);assert(budgetPool.canPromote(b,q,6));
budgetPool.begin(opts);assert.equal(budgetPool.request({...req,map:c,urgent:false}),null,'no old destination exposed when new work is deferred');
allowBudget=true;budgetPool.begin(opts);assert(budgetPool.request({...req,map:c,urgent:false}).ready);assert.equal(budgetCalls,2);
budgetPool.dispose();
console.log('PASS: optional preparation respects budget without delaying urgent traversal or exposing a different destination.');

const horizonMap={...a,terrainGenerator:{version:5}};
assert.equal(portalPreviewHorizon(horizonMap,opts),64);
assert.equal(portalPreviewHorizon(horizonMap,opts,null,5),512);
assert.equal(portalPreviewHorizon(horizonMap,{...opts,mode:'selected'},null,5),64);
assert.equal(portalPreviewHorizon({...horizonMap,portalSphereViewDistance:256},{...opts,mode:'selected'},null,5),256);
let spherePrep;
const spherePrimary=core('sphere-primary');spherePrimary.install(a,spherePrimary.portalRegion(a,p,80),1,true);
const spherePool=createPortalScenePool(spherePrimary,{clock:()=>0,make:()=>core('sphere-spare'),prepare(core,{map,region,epoch,horizon}){spherePrep={region,horizon};core.install(map,region,epoch,true);}});
spherePool.begin(opts);assert(spherePool.request({...req,map:horizonMap,sphereRadius:5}).ready);assert.equal(spherePrep.horizon,512);assert(spherePrep.region.cell(q.x+48,q.z),'spheres load a wider detailed region');spherePool.dispose();
console.log('PASS: sphere horizon and near residency are separate from classic portals.');

let nearClock=0;
const nearPrimary=core('near-primary');nearPrimary.install(a,nearPrimary.portalRegion(a,p,80),5,true);
const nearPool=createPortalScenePool(nearPrimary,{clock:()=>nearClock,make:()=>core('near-spare'),prepare(core,{map,region,epoch}){core.install(map,region,epoch,false);core.portalSnapshot().nearReady=true;},warmGpu:()=>({captureReady:false,handoffReady:false,progress:0})});
nearPool.begin(opts);const nearSphere=nearPool.request({...req,map:horizonMap,sphereRadius:5});
assert(nearSphere.captureAvailable);assert(!nearSphere.ready);assert(!nearSphere.handoffReady);assert(!nearPool.canPromote(horizonMap,q,nearSphere.epoch));
nearClock=500;nearPool.begin(opts);assert(nearPool.request({...req,map:horizonMap,sphereRadius:5}).captureAvailable);
nearClock=1000;nearPool.begin(opts);assert(!nearPool.request({...req,map:horizonMap}).captureAvailable,'classic portal still requires full readiness');
nearPool.dispose();
console.log('PASS: sphere optical near readiness independent of full handoff proof.');

const watchObservation={actorId:'watched',level:0,cutaway:true};
let watchPrep;
const watchPrimary=core('watch-primary');watchPrimary.install(a,watchPrimary.portalRegion(a,p,80),1,true);
const watchPool=createPortalScenePool(watchPrimary,{clock:()=>0,make:()=>core('watch-spare'),prepare(core,request){watchPrep=request;core.install(request.map,request.region,request.epoch,true);}});
watchPool.begin(opts);
const watched=watchPool.request({...req,map:horizonMap,sphereRadius:5,observation:watchObservation});
assert(watched?.ready);assert.equal(watchPrep.sphereRadius,5);assert.equal(watchPrep.observation,watchObservation);assert.equal(watchPrep.horizon,512);
watchPool.dispose();
console.log('PASS: observation sphere forwards observation and radius to the secondary scene.');
