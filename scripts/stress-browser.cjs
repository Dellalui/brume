const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const root=path.resolve(__dirname,'..'),errors=[];
 const server=http.createServer((req,res)=>{let f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';if(!f.startsWith(root+path.sep)){res.statusCode=403;res.end();return;}try{res.setHeader('Content-Type',/\.m?js$/.test(f)?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':f.endsWith('.png')?'image/png':f.endsWith('.webp')?'image/webp':'application/octet-stream');res.end(fs.readFileSync(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  let executablePath=process.env.BRUME_CHROMIUM||undefined,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'];
  if(process.env.BRUME_CHROMIUM_MODULE){const {default:pack}=await import(process.env.BRUME_CHROMIUM_MODULE);executablePath=await pack.executablePath();args=pack.args;}
  browser=await chromium.launch({executablePath,args,headless:true});const page=await browser.newPage({viewport:{width:1280,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>{localStorage.setItem('brumes-v4','STRESS-SENTINEL');localStorage.setItem('brumes-settings-v1','STRESS-SETTINGS-SENTINEL');});
  await page.goto(base+'/dist/projects.html');
  const launch=await page.locator('#stressStartLogin').getAttribute('href');assert(launch&&launch.includes('stress=1')&&launch.includes('run=0'),'homepage exposes automatic stress test');
  const workload=process.env.BRUME_STRESS_WORKLOAD||'quick',graphics=process.env.BRUME_STRESS_GRAPHICS||'medium';
  assert(['quick','standard'].includes(workload));assert(['low','medium','high','custom'].includes(graphics));
  const u=new URL(launch,base+'/dist/projects.html');u.searchParams.set('profile',workload);u.searchParams.set('run','0');u.searchParams.set('graphics',graphics==='custom'?'medium':graphics);await page.goto(u.href);
  await page.locator('#stressGraphics').waitFor();await page.locator('#stressGraphics').selectOption(graphics==='custom'?'medium':graphics);
  if(graphics==='custom'){await page.locator('#stressLab details summary').click();await page.locator('#stressVideo-resolution').selectOption('0.5');await page.locator('#stressVideo-shadowPacing').selectOption('false');assert.equal(await page.locator('#stressGraphics').inputValue(),'custom');}
  await Promise.all([page.waitForURL(url=>url.searchParams.get('run')==='1'),page.getByRole('button',{name:'Démarrer le test'}).click()]);
  let progressLog=setInterval(async()=>{try{const p=await page.evaluate(()=>({status:document.body.dataset.stressStatus,stage:globalThis.brumesStress?.stage,frames:globalThis.brumesStress?.frames,editorError:document.body.dataset.editorError}));console.log('stress progress',JSON.stringify(p));}catch{}},15000);
  let failure=null;try{await page.waitForFunction(()=>['passed','failed','stopped'].includes(document.body.dataset.stressStatus),{},{timeout:workload==='standard'?1500000:900000,polling:1000});}catch(error){failure=error;}finally{clearInterval(progressLog);}
  const report=await page.evaluate(()=>globalThis.brumesStressReport?.(false)||({stress:{status:'startup-failed',errors:globalThis.brumesStress?.errors||[],editorError:document.body.dataset.editorError}}));
  fs.writeFileSync(process.env.BRUME_STRESS_REPORT||'brume-stress-browser.json',JSON.stringify({...report,pageErrors:errors},null,2));if(failure)throw failure;
  assert.equal(await page.evaluate(()=>localStorage.getItem('brumes-v4')),'STRESS-SENTINEL');assert.equal(await page.evaluate(()=>localStorage.getItem('brumes-settings-v1')),'STRESS-SETTINGS-SENTINEL');
  assert.equal(report.stress.manifest.maps.length,7);const shots=workload==='quick'?12:62;assert.equal(report.stress.expectedShots,shots);assert.equal(report.stress.shotsFired,shots,'macro must launch all arena and procedural impacts');assert.equal(report.stress.graphics,graphics);assert.equal(report.stress.expectedCatalogShots,25);assert.equal(report.stress.catalogShots,report.stress.expectedCatalogShots);assert.equal(report.stress.expectedRifts,5);assert.equal(report.stress.riftsPassed,5);assert.equal(report.stress.steps.length,report.stress.expectedStages);for(const step of report.stress.steps.filter(s=>s.id.startsWith('17c4-'))){assert.equal(step.value.created,true);if(step.id.endsWith('-none'))assert.equal(step.value.expired,true);else{assert.equal(step.value.crossed,true);assert(step.value.trip.handoff);assert(step.value.trip.readyMs>=step.value.trip.waitMs);}}assert.equal(report.stress.profile,workload);assert.deepEqual(report.stress.initialVideo,report.metadata.video);if(graphics==='custom'){assert.equal(report.metadata.video.resolution,'0.5');assert.equal(report.metadata.video.shadowPacing,false);}else assert.equal(report.metadata.video.horizon,{low:'16',medium:'32',high:'64'}[graphics]);
  for(const prefix of ['18a-foret-vierge','18b-atlas']){const f=report.stress.steps.find(s=>s.id===prefix+'-vol-rapide');assert.equal(f?.state,'passed',prefix);assert(f.value.renderedCameraChunks>=2);assert.equal(report.stress.steps.find(s=>s.id===prefix+'-publication')?.value?.nearReady,true);assert.equal(report.stress.steps.find(s=>s.id===prefix+'-construction-impact')?.state,'passed',prefix+' impact');}
  for(const id of ['17c-arene-verification','17c1-arene-vfx-point-fixe','17c2-arene-destruction-reconstruction'])assert.equal(report.stress.steps.find(s=>s.id===id)?.state,'passed',id);assert.equal(report.stress.complete,true);assert.equal(report.stress.status,'passed',JSON.stringify(report.stress.steps.filter(x=>x.state!=='passed').map(({id,error})=>({id,error}))));assert.deepEqual(errors,[]);
  console.log('PASS: isolated real WebGL stress macro; report saved.');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
