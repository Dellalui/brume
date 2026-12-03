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
  const launch=await page.locator('#stressStartLogin').getAttribute('href');assert(launch&&launch.includes('stress=1')&&launch.includes('run=1'),'homepage exposes automatic stress test');
  const u=new URL(launch,base+'/dist/projects.html');u.searchParams.set('profile','quick');await page.goto(u.href);
  let progressLog=setInterval(async()=>{try{const p=await page.evaluate(()=>({status:document.body.dataset.stressStatus,stage:globalThis.brumesStress?.stage,frames:globalThis.brumesStress?.frames,editorError:document.body.dataset.editorError}));console.log('stress progress',JSON.stringify(p));}catch{}},15000);
  let failure=null;try{await page.waitForFunction(()=>['passed','failed','stopped'].includes(document.body.dataset.stressStatus),{},{timeout:600000,polling:1000});}catch(error){failure=error;}finally{clearInterval(progressLog);}
  const report=await page.evaluate(()=>globalThis.brumesStressReport?.(false)||({stress:{status:'startup-failed',errors:globalThis.brumesStress?.errors||[],editorError:document.body.dataset.editorError}}));
  fs.writeFileSync(process.env.BRUME_STRESS_REPORT||'brume-stress-browser.json',JSON.stringify({...report,pageErrors:errors},null,2));if(failure)throw failure;
  assert.equal(await page.evaluate(()=>localStorage.getItem('brumes-v4')),'STRESS-SENTINEL');assert.equal(await page.evaluate(()=>localStorage.getItem('brumes-settings-v1')),'STRESS-SETTINGS-SENTINEL');
  assert.equal(report.stress.manifest.maps.length,7);assert.equal(report.stress.expectedShots,12);assert.equal(report.stress.shotsFired,12,'quick macro must launch arena and procedural impacts');
  for(const prefix of ['18a-foret-vierge','18b-atlas']){const f=report.stress.steps.find(s=>s.id===prefix+'-vol-rapide');assert.equal(f?.state,'passed',prefix);assert(f.value.renderedCameraChunks>=2);assert.equal(report.stress.steps.find(s=>s.id===prefix+'-publication')?.value?.nearReady,true);assert.equal(report.stress.steps.find(s=>s.id===prefix+'-construction-impact')?.state,'passed',prefix+' impact');}
  for(const id of ['17c-arene-verification','17c1-arene-vfx-point-fixe','17c2-arene-destruction-reconstruction'])assert.equal(report.stress.steps.find(s=>s.id===id)?.state,'passed',id);assert.equal(report.stress.complete,true);assert.equal(report.stress.status,'passed',JSON.stringify(report.stress.steps.filter(x=>x.state!=='passed').map(({id,error})=>({id,error}))));assert.deepEqual(errors,[]);
  console.log('PASS: isolated real WebGL quick stress macro; report saved.');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
