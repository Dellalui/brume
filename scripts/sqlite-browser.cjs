const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
(async()=>{
 const {createBrumeServer}=await import('../server/index.mjs'),{defaultWorld}=await import('../dist/world.mjs'),{buildCampaignBundle}=await import('../dist/campaign-transfer.mjs'),{createServerAPI}=await import('../dist/server-storage-client.mjs');
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'brume-sqlite-browser-')),token='browser-test-token-123456789012345';
 let server,browser;const errors=[];
 try{
  server=createBrumeServer({directory:root,token});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const baseURL='http://127.0.0.1:'+server.address().port,api=createServerAPI({token,baseURL});
  const fixture=defaultWorld();fixture.maps[0].objects[0].imageId='test-portrait';
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRaoAAAAASUVORK5CYII=';
  const bundle=await buildCampaignBundle(fixture,()=>png),file=path.join(root,'fixture.json');fs.writeFileSync(file,JSON.stringify(bundle));
  const executablePath=process.env.BRUME_CHROMIUM||execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim();
  browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:1280,height:900},acceptDownloads:true});page.on('pageerror',e=>errors.push(String(e)));
  const ready=()=>page.waitForFunction(()=>document.body.dataset.editorReady==='true'&&!document.querySelector('#app').inert,{},{timeout:90000});
  await page.goto(baseURL+'/dist/');await page.locator('#serverAccessToken').fill(token);await page.locator('#serverAccessSubmit').click();
  await page.locator('#serverCampaignFile').setInputFiles(file);await page.locator('#serverImportFile').click();await ready();
  assert.equal(await page.evaluate(()=>globalThis.brumesWorldStorage.kind),'server');
  await page.waitForFunction(async()=>document.querySelector('#saveStatus')?.textContent.includes('SQLite'),{},{timeout:45000});
  assert.equal(await api.images.get('test-portrait'),png);
  await page.locator('#mapsButton').click();assert.equal(await page.locator('#campaignStorageMode').textContent(),'Stockage serveur SQLite');
  await page.locator('#editMapName').fill('Carte sauvegardée SQLite');await page.locator('#editMapName').dispatchEvent('change');
  await page.waitForFunction(async()=>document.querySelector('#saveStatus')?.textContent.includes('SQLite'),{},{timeout:45000});
  const dl=page.waitForEvent('download');await page.locator('#campaignExport').click();const downloaded=await dl,exported=JSON.parse(fs.readFileSync(await downloaded.path(),'utf8'));
  assert.equal(exported.world.maps[0].name,'Carte sauvegardée SQLite');assert(exported.images.some(i=>i.id==='test-portrait'&&i.data===png));
  await page.locator('#mapsDialog .dialogclose').click();await page.locator('#save').click();
  for(let i=0;i<80;i++){if((await api.load()).world.maps[0].name==='Carte sauvegardée SQLite')break;await new Promise(r=>setTimeout(r,250));}
  assert.equal((await api.load()).world.maps[0].name,'Carte sauvegardée SQLite');
  await page.reload();await ready();await page.locator('#mapsButton').click();assert.equal(await page.locator('#editMapName').inputValue(),'Carte sauvegardée SQLite');
  assert.deepEqual(errors,[],'no uncaught browser errors');
  console.log('PASS: actual browser login, campaign import, editor save through SQLite worker, portable image export and reload.');
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(root,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
