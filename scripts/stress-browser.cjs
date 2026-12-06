const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {budgets,bounded,monitorStress,assertCoverage}=require('./stress-watchdog.cjs');
(async()=>{
 const root=path.resolve(__dirname,'..'),errors=[];
 const workload=process.env.BRUME_STRESS_WORKLOAD||'quick',graphics=process.env.BRUME_STRESS_GRAPHICS||'medium',nexus=process.env.BRUME_STRESS_NEXUS==='off'?'off':'on';
 const reportPath=process.env.BRUME_STRESS_REPORT||'brume-stress-browser.json';
 const watchdog={};
 let report=null, failure=null, exportAttempted=false, cleanupFailed=false, page;
 function writeReport(){
  const data=report||{stress:{status:'report-unavailable',complete:false,profile:workload,graphics,
    activeStage:watchdog.lastProgress?.stage,diagnosticOnly:true}};
  fs.writeFileSync(reportPath+'.tmp',JSON.stringify({...data,pageErrors:errors,
    watchdog:{...watchdog,failure:failure?String(failure):null}},null,2));
  fs.renameSync(reportPath+'.tmp',reportPath);
 }
 async function collectReport(){
  exportAttempted=true;
  const data=await bounded(()=>page.evaluate(()=>globalThis.brumesStressReport?.(false)),60000,'STRESS_REPORT_TIMEOUT');
  assert(data?.stress,'STRESS_REPORT_MISSING');
  report=data;
 }
 writeReport();
 const server=http.createServer((req,res)=>{let f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';if(!f.startsWith(root+path.sep)){res.statusCode=403;res.end();return;}try{res.setHeader('Content-Type',/\.m?js$/.test(f)?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':f.endsWith('.png')?'image/png':f.endsWith('.webp')?'image/webp':'application/octet-stream');res.end(fs.readFileSync(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  let executablePath=process.env.BRUME_CHROMIUM||undefined,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'];
  if(process.env.BRUME_CHROMIUM_MODULE){const {default:pack}=await import(process.env.BRUME_CHROMIUM_MODULE);executablePath=await pack.executablePath();args=pack.args;}
  const limits=budgets(workload,graphics);
  browser=await chromium.launch({executablePath,args,headless:true,timeout:60000});
  page=await browser.newPage({viewport:{width:1280,height:900}});
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(120000);
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>{localStorage.setItem('brumes-v4','STRESS-SENTINEL');localStorage.setItem('brumes-settings-v1','STRESS-SETTINGS-SENTINEL');});
  await page.goto(base+'/dist/projects.html');
  const launch=await page.locator('#stressStartLogin').getAttribute('href');assert(launch&&launch.includes('stress=1')&&launch.includes('run=0'),'homepage exposes automatic stress test');
  assert(['quick','standard'].includes(workload));assert(['low','medium','high','custom'].includes(graphics));
  const u=new URL(launch,base+'/dist/projects.html');u.searchParams.set('profile',workload);if(process.env.BRUME_STRESS_SHIELD==='on')u.searchParams.set('shield','on');if(process.env.BRUME_STRESS_VOLUME==='on')u.searchParams.set('volume','on');u.searchParams.set('run','0');u.searchParams.delete('nexus');if(nexus==='off')u.searchParams.set('nexus','off');u.searchParams.set('loops','1');u.searchParams.set('graphics',graphics==='custom'?'medium':graphics);await page.goto(u.href);
  await page.locator('#stressGraphics').waitFor();await page.locator('#stressGraphics').selectOption(graphics==='custom'?'medium':graphics);assert.equal(await page.locator('#stressNexus').inputValue(),nexus,'default or explicit OFF selected before user interaction');assert.equal(await page.locator('#map').getAttribute('data-nexus'),nexus,'actual renderer uses the requested mode');await page.locator('#stressNexus').selectOption(nexus);
  if(graphics==='custom'){await page.locator('#stressLab details summary').click();await page.locator('#stressVideo-resolution').selectOption('0.5');await page.locator('#stressVideo-shadowPacing').selectOption('false');assert.equal(await page.locator('#stressGraphics').inputValue(),'custom');}
  await Promise.all([page.waitForURL(url=>url.searchParams.get('run')==='1'),page.getByRole('button',{name:'Démarrer le test'}).click()]);
  const terminal=await monitorStress(()=>page.evaluate(()=>({
    status:document.body.dataset.stressStatus,
    stage:globalThis.brumesStress?.stage,
    frames:globalThis.brumesStress?.frames,
    macroErrors:globalThis.brumesStress?.errors?.length,
    editorError:document.body.dataset.editorError
  })),limits,watchdog,{onSample:(progress,state)=>{
    console.log('stress progress',JSON.stringify({...progress,elapsedMs:state.elapsedMs,idleMs:state.idleMs,stageElapsedMs:state.stageElapsedMs}));
    writeReport();
  }});
  await collectReport();
  assert.equal(terminal.status,'passed',JSON.stringify(report.stress.steps?.filter(s=>s.state!=='passed')||report.stress.errors));
  assert.equal(report.stress.status,'passed');
  assert.equal(report.stress.complete,true);
  assert.deepEqual(report.stress.errors,[]);
  assertCoverage(report.stress,workload);
  if(process.env.BRUME_STRESS_VOLUME==='on'){const volume=report.stress.steps.find(s=>s.id==='17c6-portail-spherique');assert.equal(volume?.state,'passed');assert.equal(volume.value.crossed,true);assert.equal(volume.value.removedOnExit,true);assert.equal(volume.value.interior,true);assert.equal(volume.value.exterior,true);assert.equal(volume.value.seamless,true);assert.equal(volume.value.localDepth,true);assert.equal(volume.value.corona,true);assert.equal(volume.value.linkedSpheres,true);assert.equal(volume.value.linkedSphereActualTransit,true);assert.equal(volume.value.linkedSphereFreeEntry,true);assert.equal(volume.value.linkedSphereCoordinates,true);assert.equal(volume.value.linkedSphereOrientation,true);assert.equal(volume.value.linkedSphereStable1500,true);assert.equal(volume.value.linkedSphereProjectiles,true);assert.equal(volume.value.linkedSphereObservation,true);assert.equal(volume.value.linkedSphereEffects,true);assert.equal(volume.value.airborne,true);assert.equal(volume.value.persistent,true);assert.equal(volume.value.retainedAtOrigin,true);assert.equal(volume.value.sharedPublished,true);assert.equal(volume.value.sharedPlayerViews,2);assert(Number.isFinite(volume.value.airWaitMs));assert(volume.value.captures>0);assert.equal(volume.value.spatialReady,1);assert(volume.value.boundaryBuilds>0);assert(Number.isInteger(volume.value.boundaryBlocked));assert(Number.isFinite(volume.value.boundaryCpuMs));assert(Number.isFinite(volume.value.boundaryCpuMaxMs));assert(volume.value.capturePixels>0);assert(volume.value.remoteFar>0);assert(Number.isFinite(volume.value.sphereHorizon));assert(Number.isFinite(volume.value.captureCpuMs));assert(Number.isFinite(volume.value.captureCpuMaxMs));}
  if(process.env.BRUME_STRESS_SHIELD==='on'){const shield=report.stress.steps.find(s=>s.id==='17c5-sphere-tp');assert.equal(shield?.state,'passed');assert.equal(shield.value.removedOnExit,true);assert.equal(shield.value.radius,10);}
  const storage=await bounded(()=>page.evaluate(()=>[localStorage.getItem('brumes-v4'),localStorage.getItem('brumes-settings-v1')]),60000,'STRESS_STORAGE_CHECK_TIMEOUT');
  assert.deepEqual(storage,['STRESS-SENTINEL','STRESS-SETTINGS-SENTINEL']);
  assert.equal(report.stress.manifest.maps.length,7);const shots=workload==='quick'?12:62;assert.equal(report.stress.expectedShots,shots);assert.equal(report.stress.shotsFired,shots,'macro must launch all arena and procedural impacts');assert.equal(report.stress.graphics,graphics);assert.equal(report.stress.nexus,nexus);assert.equal(report.metadata.nexus,nexus);if(nexus==='on')assert(report.stress.steps.some(s=>s.summary?.counterMax?.nexusRequests>0),'Nexus was never exercised');else assert(!report.stress.steps.some(s=>s.summary?.counterMax?.nexusRequests>0),'Nexus leaked into control');assert.equal(report.stress.expectedCatalogShots,25);assert.equal(report.stress.catalogShots,report.stress.expectedCatalogShots);assert.equal(report.stress.expectedRifts,5);assert.equal(report.stress.riftsPassed,5);assert.equal(report.stress.steps.length,report.stress.expectedStages);for(const step of report.stress.steps.filter(s=>s.id.startsWith('17c4-'))){assert.equal(step.value.created,true);if(step.id.endsWith('-none'))assert.equal(step.value.expired,true);else{assert.equal(step.value.crossed,true);assert(step.value.trip.handoff);assert(step.value.trip.readyMs>=step.value.trip.waitMs);}}assert.equal(report.stress.profile,workload);assert.deepEqual(report.stress.initialVideo,report.metadata.video);if(graphics==='custom'){assert.equal(report.metadata.video.resolution,'0.5');assert.equal(report.metadata.video.shadowPacing,false);}else assert.equal(report.metadata.video.horizon,{low:'16',medium:'32',high:'64'}[graphics]);
  for(const prefix of ['18a-foret-vierge','18b-atlas']){const f=report.stress.steps.find(s=>s.id===prefix+'-vol-rapide');assert.equal(f?.state,'passed',prefix);assert(f.value.renderedCameraChunks>=2);assert.equal(report.stress.steps.find(s=>s.id===prefix+'-publication')?.value?.nearReady,true);assert.equal(report.stress.steps.find(s=>s.id===prefix+'-construction-impact')?.state,'passed',prefix+' impact');}
  for(const id of ['17c-arene-verification','17c1-arene-vfx-point-fixe','17c2-arene-destruction-reconstruction'])assert.equal(report.stress.steps.find(s=>s.id===id)?.state,'passed',id);assert.equal(report.stress.complete,true);assert.equal(report.stress.status,'passed',JSON.stringify(report.stress.steps.filter(x=>x.state!=='passed').map(({id,error})=>({id,error}))));assert.deepEqual(errors,[]);
 }catch(error){
  failure=error;
  if(page&&!exportAttempted){
   try{await collectReport();}catch(exportError){watchdog.reportError=String(exportError);}
  }else if(!report&&exportAttempted)watchdog.reportError=String(error);
 }finally{
  // Write before teardown as well as after it; a dead renderer must not eat the artifact.
  try{writeReport();}catch(error){failure??=error;console.error(error);}
  try{await bounded(()=>browser?.close(),30000,'STRESS_BROWSER_CLOSE_TIMEOUT');}
  catch(error){watchdog.browserCloseError=String(error);failure??=error;cleanupFailed=true;}
  try{await bounded(()=>new Promise((resolve,reject)=>{
   server.close(error=>error?reject(error):resolve());
   server.closeAllConnections();
  }),10000,'STRESS_SERVER_CLOSE_TIMEOUT');}
  catch(error){watchdog.serverCloseError=String(error);failure??=error;cleanupFailed=true;}
  if(errors.length&&!failure)failure=new Error('STRESS_PAGE_ERRORS: '+errors.join('; '));
  writeReport();
  if(cleanupFailed){console.error(failure);process.exit(1);}
 }
 if(failure)throw failure;
 console.log('PASS: isolated real WebGL stress macro; report saved.');
})().catch(error=>{console.error(error);process.exitCode=1;});
