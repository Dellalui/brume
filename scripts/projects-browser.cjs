const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
(async()=>{
 const {createBrumeServer}=await import('../server/index.mjs'),{createProjectAPI}=await import('../dist/project-api.mjs');
 const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'brume-projects-browser-')),key='admin';
 const staticServer=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep)){res.writeHead(404);res.end();return;}try{res.setHeader('Content-Type',file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':file.endsWith('.mjs')||file.endsWith('.js')?'text/javascript':file.endsWith('.webp')?'image/webp':file.endsWith('.jpg')?'image/jpeg':'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404);res.end();}});
 const backend=createBrumeServer({directory:dir,token:key,demoAdmin:true});let browser;
 try{
  await new Promise(r=>staticServer.listen(0,'127.0.0.1',r));await new Promise(r=>backend.listen(0,'127.0.0.1',r));
  const executablePath=process.env.BRUME_CHROMIUM||execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim();
  browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  for(const [server,baseURL] of [[false,'http://127.0.0.1:'+staticServer.address().port],[true,'http://127.0.0.1:'+backend.address().port]]){
   const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   const login=async profile=>{await page.locator('#profile').selectOption(profile);if(server)await page.locator('#serverKey').fill(key);await page.locator('#loginButton').click();await page.locator('#projectsPanel').waitFor({state:'visible'});};
   const create=async name=>{await page.locator('#newProject').click();await page.locator('#projectName').fill(name);await page.locator('#submitCreate').click();await page.getByRole('heading',{name,exact:true}).waitFor();};
   await page.goto(baseURL+'/dist/projects.html');if(server){assert.equal(await page.locator('#serverKey').inputValue(),'admin');assert((await page.locator('#modeDescription').textContent()).includes('admin de test'));}await login('alice');await create('Test Alice');
   await page.getByRole('button',{name:'Partager Test Alice',exact:true}).click();await page.getByRole('checkbox',{name:'Autoriser Bob'}).check();await page.waitForFunction(()=>document.querySelector('#shareStatus').textContent==='Accès accordé.');await page.locator('#closeShare').click();
   await page.locator('#logout').click();await login('bob');assert.equal(await page.getByRole('heading',{name:'Test Alice',exact:true}).count(),0);
   await create('Test Bob');await page.locator('#sharedTab').click();await page.getByRole('heading',{name:'Test Alice',exact:true}).waitFor();
   await page.getByRole('button',{name:'Ouvrir Test Alice',exact:true}).click();await page.waitForFunction(()=>document.body.dataset.editorReady==='true'&&!document.querySelector('#app').inert,{}, {timeout:90000});
   assert.equal(await page.evaluate(()=>globalThis.brumesProject.role),'editor');
   await page.locator('#mapsButton').click();await page.locator('#editMapName').fill('Carte partagée');await page.locator('#editMapName').dispatchEvent('change');
   await page.locator('#projectBack').click();await page.waitForURL('**/projects.html');await page.locator('#projectsPanel').waitFor({state:'visible'});
   await page.locator('#logout').click();await login('alice');await page.getByRole('heading',{name:'Test Alice',exact:true}).waitFor();await page.getByRole('button',{name:'Ouvrir Test Alice',exact:true}).click();
   await page.waitForFunction(()=>document.body.dataset.editorReady==='true'&&!document.querySelector('#app').inert,{}, {timeout:90000});
   await page.locator('#mapsButton').click();assert.equal(await page.locator('#editMapName').inputValue(),'Carte partagée');
   // One click from the home page: the demo campaign is created and opened.
   await page.locator('#projectBack').click();await page.waitForURL('**/projects.html');await page.locator('#logout').click();await page.locator('#loginPanel').waitFor({state:'visible'});
   if(server)await page.locator('#serverKey').fill(key);await page.locator('#profile').selectOption('bob');
   await page.locator('#tryDemoLogin').click();await page.waitForURL('**/index.html?workspace=1');await page.waitForFunction(()=>document.body.dataset.editorReady==='true'&&!document.querySelector('#app').inert,{}, {timeout:90000});
   assert.equal(await page.evaluate(()=>globalThis.brumesProject.name),'Campagne de démonstration');assert.equal(await page.evaluate(()=>globalThis.brumesProject.role),'owner');
   assert.deepEqual(errors,[]);await context.close();
   console.log('PASS: '+(server?'SQLite':'browser')+' dashboard login, separate project lists, share by profile without links, editor isolation, save and return, one-click demo campaign.');
  }
 }finally{if(browser)await browser.close();await Promise.all([new Promise(r=>staticServer.close(r)),new Promise(r=>backend.close(r))]);fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
