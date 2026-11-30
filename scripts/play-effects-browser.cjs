const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
(async()=>{
 const W=await import('../dist/world.mjs'),{createBrumeServer}=await import('../server/index.mjs'),{createProjectAPI}=await import('../dist/project-api.mjs'),{createPlayAPI}=await import('../dist/play-api.mjs'),{buildCampaignBundle}=await import('../dist/campaign-transfer.mjs'),{PLAY_VERSION,inviteURL}=await import('../dist/play-protocol.mjs'),{createThrowQueue}=await import('../dist/throw-effects.mjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'brume-live-fx-browser-')),key='brume-fx-browser-private-key-123456';
 const server=createBrumeServer({directory:dir,token:key});let browser,timer,flight=null,heartbeatError=null;
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  const baseURL='http://127.0.0.1:'+server.address().port,owner=await createProjectAPI({baseURL}).login('alice','demo',key);
  const map=W.newMap('arena','Arena',24,24),hero=W.newObject('hero',4,8,'a');W.prepareBlocks(map);hero.facing=Math.PI/2;hero.effect={kind:'fire',color:'#ff8800',size:1,speed:1,density:1};map.objects=[hero];
  W.setBlock(map,8,8,0,'stone');W.setBlock(map,8,8,1,'stone');
  const world={version:4,active:map.id,maps:[map],log:[],round:1,turn:0};
  const project=await createProjectAPI({baseURL,token:owner.token}).create('Live effects browser',await buildCampaignBundle(world,()=>null));
  const mj=createPlayAPI({baseURL,token:owner.token,projectId:project.id}),host='4'.repeat(32);
  const sync=(full=false,impacts=[])=>mj('sync',{host,version:PLAY_VERSION,mapId:map.id,...(full?{map}:{}),actors:map.objects,impacts,effectClock:Date.now(),effects:[],round:1});
  await sync(true);
  const inv=await mj('invite',{host,name:'Player'});await mj('assign',{host,id:inv.id,actorId:hero.id});
  // Keep the live session open during initial GPU loading.
  timer=setInterval(()=>{if(!flight)flight=sync().catch(e=>{heartbeatError=e}).finally(()=>{flight=null});},150);
  const executablePath=process.env.BRUME_CHROMIUM||execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim();
  browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  const page=await browser.newPage({viewport:{width:960,height:680}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const link=new URL(inviteURL(baseURL,inv.token));link.searchParams.set('walkDiagnostics','1');
  await page.goto(link.href);
  await page.waitForFunction(()=>document.body.dataset.guestReady==='true',{}, {timeout:90000});
  await page.waitForFunction(()=>!document.querySelector('#guestSelfFx').hidden&&document.querySelector('#guestSelfFxLabel').textContent.includes('Flammes'));
  const q=createThrowQueue(),terminal=[];
  assert(q.fire(map,true,{x:5,y:8.5,z:.7},{x:1,y:0,z:0},{preset:'blast',destroy:false,range:20,speed:100,layers:[{id:'one',kind:'blast',duration:8}]},W,0));
  const effects=q.advance(map,true,100,()=>{},{onFlightEnd:e=>terminal.push(e)});
  assert.equal(effects[0].phase,'impact');assert.equal(terminal.length,1);
  clearInterval(timer);timer=null;await flight;
  await sync(false,[...effects,...terminal].map(e=>({...e,level:0})));
  await sync(); // No later snapshot contains the impact; server keeps the animation alive.
  await page.waitForFunction(()=>Number(document.body.dataset.guestImpacts)>0&&Number(document.body.dataset.guestRenderedImpacts)>0,{}, {timeout:7000});
  try{await page.waitForFunction(()=>Number(document.body.dataset.guestFlightFrames)>0,{}, {timeout:7000});}catch(e){console.error('Guest flight diagnostics',await page.evaluate(()=>({...document.body.dataset})),errors);throw e;}
  assert.equal(heartbeatError,null);
  assert.deepEqual(errors,[]);
  console.log('PASS: real SQLite server, invited Chromium WebGL client and retained projectile flight plus explosion rendered without construction privileges; first-person fire status visible.');
 }finally{if(timer)clearInterval(timer);await flight;if(browser)await browser.close();await new Promise(ok=>server.close(ok));fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
