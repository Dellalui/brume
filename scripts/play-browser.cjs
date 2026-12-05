const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
(async()=>{
 const W=await import('../dist/world.mjs'),{createBrumeServer}=await import('../server/index.mjs'),{createProjectAPI}=await import('../dist/project-api.mjs'),{createServerAPI}=await import('../dist/server-storage-client.mjs'),{buildCampaignBundle}=await import('../dist/campaign-transfer.mjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'brume-play-browser-')),key='brume-play-browser-private-key-123456';
 const server=createBrumeServer({directory:dir,token:key});let browser;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const baseURL='http://127.0.0.1:'+server.address().port;
  const owner=await createProjectAPI({baseURL}).login('alice','demo',key);
  const map=W.newMap('arena','Arena',24,24);W.prepareBlocks(map);
  const a=W.newObject('hero',8,10,'a'),b=W.newObject('hero',10,9,'b');Object.assign(a,{name:'Éléna',init:20,showHealth:true,hp:18,max:20,bars:[{name:'Mana',value:7,max:10,color:'#77aacc',visible:true}]});Object.assign(b,{name:'Thorne',init:10,showHealth:true});
  map.objects=[a,b];const world={version:4,active:map.id,maps:[map],log:[],round:1,turn:0};
  const project=await createProjectAPI({baseURL,token:owner.token}).create('Partie réseau test',await buildCampaignBundle(world,()=>null));
  const storage=createServerAPI({baseURL,token:owner.token,projectId:project.id});
  const executablePath=process.env.BRUME_CHROMIUM||execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim();
  browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  const errors=[],context=async()=>browser.newContext({viewport:{width:960,height:680}});
  async function pageFor(){const c=await context(),p=await c.newPage();p.on('pageerror',e=>errors.push(String(e)));return p;}
  const mj=await pageFor();await mj.goto(baseURL+'/dist/projects.html');await mj.locator('#profile').selectOption('alice');await mj.locator('#serverKey').fill(key);await mj.locator('#loginButton').click();
  await mj.getByRole('button',{name:'Ouvrir Partie réseau test',exact:true}).click();
  await mj.waitForFunction(()=>document.body.dataset.editorReady==='true'&&!document.querySelector('#app').inert,{}, {timeout:90000});
  assert.equal(await mj.locator('#map').getAttribute('data-nexus'),'on','normal MJ renderer defaults to Nexus');
  await mj.locator('#playSessionButton').click();await mj.waitForFunction(()=>document.querySelector('#playSessionStatus').textContent.includes('Session active'));
  async function invite(name){
   const old=await mj.locator('#playInviteLink').inputValue();await mj.locator('#playGuestName').fill(name);await mj.getByRole('button',{name:'Créer une invitation',exact:true}).click();
   await mj.waitForFunction(old=>{const el=document.querySelector('#playInviteLink');return el.value!==old&&el.value.includes('#invite=');},old);
   const p=await pageFor(),link=new URL(await mj.locator('#playInviteLink').inputValue());link.searchParams.set('walkDiagnostics','1');await p.goto(link.href);await p.getByRole('heading',{name:'En attente de personnage',exact:true}).waitFor();assert(await p.locator('#guestTools').isHidden());return p;
  }
  const guestA=await invite('Invité A');await mj.getByLabel('Personnage de Invité A',{exact:true}).selectOption('a');
  await guestA.waitForFunction(()=>document.body.dataset.guestReady==='true',{}, {timeout:90000});
  assert.equal(await guestA.locator('#guestGame').getAttribute('data-nexus'),'on','normal guest renderer defaults to Nexus');
  assert.equal(await guestA.locator('body').getAttribute('data-guest-mode'),'first');assert.match(await guestA.locator('#guestHud').getAttribute('aria-label'),/PV 18 \/ 20.*Mana 7 \/ 10/);
  const guestB=await invite('Invité B');await mj.getByLabel('Personnage de Invité B',{exact:true}).selectOption('b');
  await guestB.waitForFunction(()=>document.body.dataset.guestReady==='true',{}, {timeout:90000});await mj.locator('#playClose').click();
  // Drive the real guest input and confirm the authoritative editor wrote it.
  await guestA.bringToFront();await guestA.locator('#guestGame').focus();
  await guestA.waitForFunction(()=>!!document.querySelector('#guestGame').dataset.pose);
  const initial=JSON.parse(await guestA.locator('#guestGame').getAttribute('data-pose'));
  // Artificially hold outbound input: the local view must already move
  // before the authoritative MJ has received or saved any new input.
  let release,held=false,hold=new Promise(r=>release=r);
  await guestA.route('**/api/guest/action',async route=>{
   const body=route.request().postDataJSON();if(body?.kind==='walk'&&body.frames.some(f=>f.forward!==0||f.side!==0)&&!held){held=true;await hold;}await route.continue();
  });
  await guestA.keyboard.down('w');
  try{await guestA.waitForFunction(p=>{const q=JSON.parse(document.querySelector('#guestGame').dataset.pose);return Math.hypot(q.x-p.x,q.y-p.y)>.12;},initial,{timeout:10000});
   assert(held||await guestA.locator('body').getAttribute('data-guest-pending')!=='0','movement is locally predicted');
  }finally{release();}
  await guestA.waitForTimeout(1400);await guestA.keyboard.up('w');await guestA.unroute('**/api/guest/action');
  let moved=false;for(let i=0;i<30;i++){const saved=(await storage.load()).world.maps[0],actor=saved.objects.find(o=>o.id==='a');if(Math.hypot(actor.x-a.x,actor.y-a.y)>.25){moved=true;assert.equal(saved.objects.find(o=>o.id==='b').x,b.x);break;}await new Promise(r=>setTimeout(r,250));}
  assert(moved,'guest movement must be persisted by the MJ, without moving the other hero');
  await mj.bringToFront();await mj.locator('#combatMode').click();await mj.locator('#combatChoices input[type=checkbox][value=a]').check();await mj.locator('#combatChoices input[type=checkbox][value=b]').check();await mj.locator('#startCombat').click();
  for(const p of [guestA,guestB])await p.waitForFunction(()=>document.body.dataset.guestMode==='third'&&document.body.dataset.guestTransition==='false',{}, {timeout:90000});
  assert.match(await guestA.locator('#guestStatus').textContent(),/À vous/);assert.match(await guestB.locator('#guestStatus').textContent(),/Attendez votre tour/);assert(await guestB.locator('#guestMove').isDisabled());
  await mj.locator('#playSessionButton').click();await mj.locator('#play-health').uncheck();await mj.waitForFunction(()=>document.querySelector('#playSessionStatus').textContent==='Session mise à jour.'||!document.querySelector('#play-health').checked);
  await guestA.waitForFunction(()=>!document.querySelector('#guestHud').getAttribute('aria-label').includes('PV 18'));
  await mj.locator('#play-bars').uncheck();await guestA.waitForFunction(()=>!document.querySelector('#guestHud').getAttribute('aria-label').includes('Mana'));
  await mj.locator('#playClose').click();await mj.locator('#stopCombat').isVisible().then(async visible=>{if(visible)await mj.locator('#stopCombat').click();else{await mj.locator('#combatMode').click();await mj.locator('#stopCombat').click();}});
  await guestA.waitForFunction(()=>document.body.dataset.guestMode==='first'&&document.body.dataset.guestTransition==='false',{}, {timeout:90000});
  await mj.locator('#playSessionButton').click();mj.once('dialog',d=>d.accept());await mj.locator('.play-invite-row').filter({hasText:'Invité B'}).getByRole('button',{name:'Révoquer',exact:true}).click();await guestB.getByRole('heading',{name:'Invitation invalide',exact:true}).waitFor();
  assert.deepEqual(errors,[]);console.log('PASS: actual MJ editor and two independent invited browsers, waiting gate, assigned hero walking saved on host, turn transitions, canvas HUD visibility, revocation.');
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
