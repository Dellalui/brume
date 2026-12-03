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
  await page.goto(base+'/dist/?stress=1&profile=quick&run=1');
  let failure=null;try{await page.waitForFunction(()=>['passed','failed','stopped'].includes(document.body.dataset.stressStatus),{},{timeout:420000});}catch(error){failure=error;}
  const report=await page.evaluate(()=>globalThis.brumesStressReport?.(false)||({stress:{status:'startup-failed',errors:globalThis.brumesStress?.errors||[],editorError:document.body.dataset.editorError}}));
  fs.writeFileSync(process.env.BRUME_STRESS_REPORT||'brume-stress-browser.json',JSON.stringify({...report,pageErrors:errors},null,2));if(failure)throw failure;
  assert.equal(await page.evaluate(()=>localStorage.getItem('brumes-v4')),'STRESS-SENTINEL');assert.equal(await page.evaluate(()=>localStorage.getItem('brumes-settings-v1')),'STRESS-SETTINGS-SENTINEL');
  assert.equal(report.stress.manifest.maps.length,4);assert.equal(report.stress.complete,true);assert.equal(report.stress.status,'passed',JSON.stringify(report.stress.steps.filter(x=>x.state!=='passed').map(({id,error})=>({id,error}))));assert.deepEqual(errors,[]);
  console.log('PASS: isolated real WebGL quick stress macro; report saved.');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
