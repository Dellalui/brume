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
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error'&&/Shader Error|VALIDATE_STATUS|shader compilation/i.test(m.text()))errors.push(m.text());});
  const link=new URL(inviteURL(baseURL,inv.token));link.searchParams.set('walkDiagnostics','1');
  await page.goto(link.href);
  await page.waitForFunction(()=>document.body.dataset.guestReady==='true',{}, {timeout:90000});
  await page.waitForFunction(()=>!document.querySelector('#guestSelfFx').hidden&&document.querySelector('#guestSelfFxLabel').textContent.includes('Flammes'));
  // Render the attached ground mist and energy aura, then look almost straight up.
  hero.effect={kind:'mist',color:'#b4c9c5',size:1.6,speed:1,density:1};hero.aura={enabled:true,kind:'azure',color:'#65dfff',radius:1.2,intensity:.8,speed:1};
  await page.waitForFunction(()=>document.querySelector('#guestSelfFxLabel').textContent.includes('Brume au sol')&&document.querySelector('#guestSelfFxLabel').textContent.includes('Aura active')&&Number(document.body.dataset.guestSelfFxCount)>0);
  async function edgePixels(){return page.evaluate(()=>{const c=document.querySelector('.scene-labels'),g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height).data;let edge=0,center=0;for(let y=0;y<c.height;y+=4)for(let x=0;x<c.width;x+=4){if(d[(y*c.width+x)*4+3]<12)continue;if(x<c.width*.24||x>c.width*.76||y<c.height*.14||y>c.height*.86)edge++;else if(x>c.width*.35&&x<c.width*.65&&y>c.height*.35&&y<c.height*.65)center++;}return {edge,center};});}
  const straight=await edgePixels();assert(straight.edge>100,'personal VFX draw real pixels, not just a status label');assert(straight.center<10,'aiming area stays clear');
  await page.mouse.move(480,440);await page.mouse.down({button:'right'});await page.mouse.move(480,100,{steps:2});await page.mouse.up({button:'right'});
  await page.waitForFunction(()=>Number(document.body.dataset.guestTilt)<-.8&&Number(document.body.dataset.guestSelfFxCount)>0);
  const up=await edgePixels();assert(up.edge>100,'attached mist and aura stay visibly rendered when looking up');assert(up.center<10);
  await page.mouse.move(480,100);await page.mouse.down({button:'right'});await page.mouse.move(480,290,{steps:2});await page.mouse.up({button:'right'});
  await page.waitForFunction(()=>Math.abs(Number(document.body.dataset.guestTilt))<.08);
  console.log('PASS: actual first-person mist and aura pixels persist at steep upward pitch',straight,up);
  // Exercise the new GLSL seal with an actual WebGL player and verify the
  // personal quality choice reaches the renderer without changing the map.
  hero.aura={enabled:true,kind:'runes',color:'#65dfff',radius:1.2,intensity:.8,speed:1};
  const setQuality=quality=>page.evaluate(q=>{const el=document.querySelector('#guestEffects');el.value=q;el.dispatchEvent(new Event('change'));},quality);
  await setQuality('ultra');await page.waitForFunction(()=>document.body.dataset.guestVfxQuality==='ultra'&&Number(document.body.dataset.guestVfxParticles)>0);
  await setQuality('minimal');await page.waitForFunction(()=>document.body.dataset.guestVfxQuality==='minimal'&&Number(document.body.dataset.guestVfxParticles)>0&&Number(document.body.dataset.guestVfxParticles)<=165);
  await setQuality('balanced');await page.waitForFunction(()=>document.body.dataset.guestVfxQuality==='balanced');
  console.log('PASS: personal VFX quality switches, procedural textures and WebGL aura shader.');
  // Render the actual spell shaders to a small GPU target and inspect pixels.
  // Identical tint ensures the visual changes are not merely color changes.
  const blastVariants=await page.evaluate(async()=>{
   const T=await import('/dist/vendor/three.module.min.js'),{createSpellBodies}=await import('/dist/spell-bodies.mjs');
   const gpu=new T.WebGLRenderer({antialias:false}),target=new T.WebGLRenderTarget(128,128),scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.1,100),pack=createSpellBodies(),pixels=new Uint8Array(128*128*4),results=[];
   camera.position.set(4,3,7);camera.lookAt(0,.4,0);const body=pack.create('blast','balanced');scene.add(body.group);
   try{for(const id of ['blast-one','blast-two','blast-one']){body.setSeed(id);body.update(.35,1.8);gpu.setRenderTarget(target);gpu.render(scene,camera);gpu.readRenderTargetPixels(target,0,0,128,128,pixels);let visible=0,hash=0;for(let i=0;i<pixels.length;i+=4){if(pixels[i]+pixels[i+1]+pixels[i+2]>24)visible++;hash=Math.imul(hash^pixels[i],16777619)^pixels[i+1];}results.push({id,visible,hash});}}finally{gpu.setRenderTarget(null);body.dispose();pack.dispose();target.dispose();gpu.dispose();}return results;
  });
  assert(blastVariants.every(v=>v.visible>20),JSON.stringify(blastVariants));assert.notEqual(blastVariants[0].hash,blastVariants[1].hash);assert.equal(blastVariants[0].hash,blastVariants[2].hash);console.log('PASS: distinct seeded conventional explosions on real WebGL',blastVariants);
  const signatures=await page.evaluate(async()=>{
   const T=await import('/dist/vendor/three.module.min.js'),{createSpellBodies}=await import('/dist/spell-bodies.mjs');
   const gpu=new T.WebGLRenderer({antialias:false});gpu.setSize(160,160);const target=new T.WebGLRenderTarget(160,160),scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,80);camera.position.set(5,3.8,8);camera.lookAt(0,1.1,0);scene.background=new T.Color('#000000');const pack=createSpellBodies(),pixels=new Uint8Array(160*160*4),results=[];
   try{for(const kind of ['blast','fire','ice','storm','arcane','toxic','holy','void','dust','distortion','blackhole','shockwave','nuclear']){const spell=pack.create(kind,'balanced','sphere','#ffb46a');scene.add(spell.group);for(const age of kind==='nuclear'?[.38,1.1,1.35,2.35]:[.38]){spell.update(age,1.2);gpu.setRenderTarget(target);gpu.render(scene,camera);gpu.readRenderTargetPixels(target,0,0,160,160,pixels);let visible=0,hash=0;for(let i=0;i<pixels.length;i+=4){if(pixels[i]+pixels[i+1]+pixels[i+2]>24)visible++;hash=Math.imul(hash^pixels[i],16777619)^pixels[i+1];}results.push({kind,age,visible,hash});}scene.remove(spell.group);spell.dispose();}}finally{gpu.setRenderTarget(null);target.dispose();pack.dispose();gpu.dispose();}return results;
  });
  assert(signatures.every(s=>s.visible>20),JSON.stringify(signatures));assert.equal(new Set(signatures.filter(s=>s.age===.38).map(s=>s.hash)).size,13,'all thirteen families have distinct rendered silhouettes at identical tint');assert.equal(new Set(signatures.filter(s=>s.kind==='nuclear').map(s=>s.hash)).size,4,'mushroom cloud evolves over its visible lifetime');console.log('PASS: thirteen different spell signatures and nuclear animation stages rendered on real WebGL',signatures);
  // Render the dense poison from outside and from inside a single volume.
  const cloudPixels=await page.evaluate(async()=>{
   const T=await import('/dist/vendor/three.module.min.js'),{createSpellBodies}=await import('/dist/spell-bodies.mjs');const gpu=new T.WebGLRenderer({antialias:false,alpha:true}),target=new T.WebGLRenderTarget(128,128),scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.05,30),pack=createSpellBodies(),buf=new Uint8Array(128*128*4);
   gpu.setSize(128,128);gpu.setClearColor(0,0);const cloud=pack.create('toxic','balanced','sphere','#a5e557');scene.add(cloud.group);cloud.update(.8,2);const core=cloud.group.getObjectByName('Noyau turbulent 3D'),m=new T.Matrix4();core.getMatrixAt(0,m);const center=new T.Vector3().setFromMatrixPosition(m);core.count=1;
   const samples=[];try{for(const inside of [false,true]){camera.position.copy(center).add(new T.Vector3(0,0,inside?0:5));camera.lookAt(center.clone().add(new T.Vector3(0,0,-1)));gpu.setRenderTarget(target);gpu.render(scene,camera);gpu.readRenderTargetPixels(target,0,0,128,128,buf);let alpha=0,n=0;for(let y=52;y<76;y++)for(let x=52;x<76;x++){alpha+=buf[(y*128+x)*4+3];n++;}samples.push({inside,centerAlpha:alpha/n});}}finally{gpu.setRenderTarget(null);cloud.dispose();pack.dispose();target.dispose();gpu.dispose();}return samples;
  });
  assert(cloudPixels.every(s=>s.centerAlpha>65),JSON.stringify(cloudPixels));console.log('PASS: poison interior has visible density outside and inside the volume',cloudPixels);
  // The continuous mushroom also renders inside its proxy, in orthographic
  // view, and respects opaque geometry in front of the visible density.
  const nuclearVolume=await page.evaluate(async()=>{
   const T=await import('/dist/vendor/three.module.min.js'),{createSpellBodies}=await import('/dist/spell-bodies.mjs');
   const gpu=new T.WebGLRenderer({antialias:false,alpha:true}),target=new T.WebGLRenderTarget(128,128),scene=new T.Scene(),pack=createSpellBodies(),spell=pack.create('nuclear','balanced','sphere','#ffb76a'),buf=new Uint8Array(128*128*4);
   const camera=new T.PerspectiveCamera(45,1,.05,30),ortho=new T.OrthographicCamera(-3,3,3,-3,.05,30),blocker=new T.Mesh(new T.PlaneGeometry(8,8),new T.MeshBasicMaterial({color:0}));
   gpu.setSize(128,128);gpu.setClearColor(0,0);scene.add(spell.group);spell.update(1.1,1.2);blocker.position.set(0,1.3,3);
   const samples=[];try{for(const kind of ['outside','inside','ortho','occluded']){
    const view=kind==='ortho'?ortho:camera;view.position.set(0,1.3,kind==='inside'?0:6);view.lookAt(0,1.3,-1);if(kind==='occluded')scene.add(blocker);
    gpu.setRenderTarget(target);gpu.render(scene,view);gpu.readRenderTargetPixels(target,0,0,128,128,buf);let alpha=0,rgb=0,n=0;
    for(let y=58;y<70;y++)for(let x=58;x<70;x++){const i=(y*128+x)*4;alpha+=buf[i+3];rgb+=buf[i]+buf[i+1]+buf[i+2];n++;}samples.push({kind,alpha:alpha/n,rgb:rgb/n});
   }}finally{gpu.setRenderTarget(null);blocker.geometry.dispose();blocker.material.dispose();spell.dispose();pack.dispose();target.dispose();gpu.dispose();}return samples;
  });
  assert(nuclearVolume.slice(0,3).every(s=>s.alpha>35&&s.rgb>12),JSON.stringify(nuclearVolume));assert(nuclearVolume[3].rgb<2,JSON.stringify(nuclearVolume));console.log('PASS: continuous nuclear density outside, inside, orthographic and behind opaque terrain',nuclearVolume);
  // Regression: a giant cloud can be partially in front of the far plane
  // while all of its rear proxy faces are clipped. It must still be visible.
  const clippedCloud=await page.evaluate(async()=>{
   const T=await import('/dist/vendor/three.module.min.js'),{createSpellBodies}=await import('/dist/spell-bodies.mjs');
   const gpu=new T.WebGLRenderer({antialias:false,alpha:true}),target=new T.WebGLRenderTarget(128,128),scene=new T.Scene(),pack=createSpellBodies(),spell=pack.create('nuclear','balanced','sphere','#ffb76a'),buf=new Uint8Array(128*128*4);
   const camera=new T.PerspectiveCamera(45,1,.05,30);gpu.setSize(128,128);gpu.setClearColor(0,0);scene.add(spell.group);spell.update(1.1,1.2);
   const samples=[];
   try{for(const [kind,z,near,far]of [['normal',1.8,.05,30],['farCutsProxy',1.8,.05,2.6],['nearCutsVolume',1.2,.9,12],['farBeforeVolume',1.8,.05,.2]]){
    camera.position.set(0,1.3,z);camera.lookAt(0,1.3,-1);camera.near=near;camera.far=far;camera.updateProjectionMatrix();
    gpu.setRenderTarget(target);gpu.render(scene,camera);gpu.readRenderTargetPixels(target,0,0,128,128,buf);
    let alpha=0,covered=0,n=0;for(let y=56;y<72;y++)for(let x=56;x<72;x++){const a=buf[(y*128+x)*4+3];alpha+=a;covered+=Number(a>20);n++;}
    samples.push({kind,alpha:alpha/n,coverage:covered/n});
   }}finally{gpu.setRenderTarget(null);spell.dispose();pack.dispose();target.dispose();gpu.dispose();}return samples;
  });
  assert(clippedCloud.slice(0,3).every(f=>f.alpha>35&&f.coverage>.8),JSON.stringify(clippedCloud));assert.equal(clippedCloud[3].coverage,0,JSON.stringify(clippedCloud));console.log('PASS: nuclear volume survives near/far clipping without a geometric hole',clippedCloud);
  // Refraction must move real background pixels, not paint a white dome.
  const frontFrames=await page.evaluate(async()=>{
   const T=await import('/dist/vendor/three.module.min.js'),{createNuclearFrontFactory}=await import('/dist/nuclear-front.mjs'),{createOpticalEffects}=await import('/dist/optical-effects.mjs');
   const gpu=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true}),scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.05,60),optical=createOpticalEffects(),pack=createNuclearFrontFactory(optical),front=pack.create('balanced'),pixels=new Uint8Array(128*128*4),results=[];
   gpu.setSize(128,128);scene.background=new T.Color('#606060');scene.add(front.group);const cfg={radius:3,visualScale:1,shakeEnabled:true,shakeRange:12,shakeTravel:1.2};
   const pattern=new T.Mesh(new T.PlaneGeometry(70,70),new T.ShaderMaterial({vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 vUv;void main(){float c=mod(floor(vUv.x*100.)+floor(vUv.y*100.),2.);gl_FragColor=vec4(vec3(.12+.68*c),1.); #include <colorspace_fragment>\n}'.replace('; #include',';\n#include')}));
   pattern.position.set(0,3,-12);scene.add(pattern);const gl=gpu.getContext();
   function render(warp){if(warp)optical.render(gpu,scene,camera);else gpu.render(scene,camera);gl.readPixels(0,0,128,128,gl.RGBA,gl.UNSIGNED_BYTE,pixels);return pixels.slice();}
   function difference(a,b){let changed=0,total=0;for(let i=0;i<a.length;i+=4){const d=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);if(d>9)changed++;total+=d;}return{changed,total};}
   try{for(const [age,inside]of [[.35,false],[.65,false],[.65,true],[2,false]]){
    camera.position.set(0,inside?1.5:8,inside?1:18);camera.lookAt(0,inside?1.5:1,inside?-8:0);front.update(age,cfg);
    front.group.visible=false; // isolate the optical front from its dust
    const base=render(false),warped=render(true);
    results.push({age,inside,...difference(base,warped)});
   }
   pattern.visible=false;front.update(.65,cfg);front.group.visible=false;
   results.push({flat:true,...difference(render(false),render(true))});
   }finally{pattern.geometry.dispose();pattern.material.dispose();front.dispose();pack.dispose();optical.dispose();gpu.dispose();}return results;
  });
  assert(frontFrames.slice(0,3).every(f=>f.changed>20),JSON.stringify(frontFrames));assert.equal(frontFrames[3].changed,0);assert.equal(frontFrames[4].changed,0,'flat background cannot acquire a tinted shell');console.log('PASS: optical nuclear pressure front outside and inside, no colored shell, no residual distortion',frontFrames);
  const q=createThrowQueue(),terminal=[];
  assert(q.fire(map,true,{x:5,y:8.5,z:.7},{x:1,y:0,z:0},{preset:'blast',destroy:false,range:20,speed:100,impactDelay:5,shakeEnabled:true,shakeIntensity:4,shakeDuration:4,shakeRange:100,shakeTravel:.3,layers:[{id:'one',kind:'blast',duration:8}]},W,0));
  let detonations=0;const warning=q.advance(map,true,100,()=>detonations++,{onFlightEnd:e=>terminal.push(e)});
  assert.equal(warning[0].phase,'charge');assert.equal(detonations,0);assert.equal(terminal.length,1);
  clearInterval(timer);timer=null;await flight;
  await sync(false,[...warning,...terminal].map(e=>({...e,level:0})));await page.waitForFunction(()=>Number(document.body.dataset.guestCharges)>0&&Number(document.body.dataset.guestRenderedCharges)>0,{}, {timeout:5000});assert.equal(detonations,0);
  const effects=q.advance(map,true,5100,()=>detonations++);assert.equal(detonations,1);assert.equal(effects[0].phase,'impact');await sync(false,effects.map(e=>({...e,level:0})));await page.waitForFunction(()=>Number(document.body.dataset.guestCharges)===0&&Number(document.body.dataset.guestRenderedCharges)===0,{}, {timeout:5000});
  await page.waitForFunction(()=>Number(document.body.dataset.guestShakeMagnitude)>0.001,{}, {timeout:5000});await page.evaluate(()=>{const el=document.querySelector('#guestShake');el.checked=false;el.dispatchEvent(new Event('change'));});await page.waitForFunction(()=>Number(document.body.dataset.guestShakeMagnitude)===0);console.log('PASS: invited client receives actual camera shake and comfort toggle stops it');
  await sync(); // No later snapshot contains the impact; server keeps the animation alive.
  await page.waitForFunction(()=>Number(document.body.dataset.guestImpacts)>0&&Number(document.body.dataset.guestRenderedImpacts)>0,{}, {timeout:7000});
  try{await page.waitForFunction(()=>Number(document.body.dataset.guestFlightFrames)>0,{}, {timeout:7000});}catch(e){console.error('Guest flight diagnostics',await page.evaluate(()=>({...document.body.dataset})),errors);throw e;}
  assert.equal(heartbeatError,null);
  assert.deepEqual(errors,[]);
  console.log('PASS: real SQLite server, invited Chromium WebGL client and retained projectile flight plus explosion rendered without construction privileges; first-person fire status visible.');
 }finally{if(timer)clearInterval(timer);await flight;if(browser)await browser.close();await new Promise(ok=>server.close(ok));fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
