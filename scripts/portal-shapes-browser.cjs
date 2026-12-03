const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
(async()=>{
 const root=path.resolve(__dirname,'..'),errors=[];
 const server=http.createServer((req,res)=>{
  if(req.url==='/favicon.ico'){res.statusCode=204;return res.end();}
  if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">');}
  const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
  if(!file.startsWith(root+path.sep)){res.statusCode=403;return res.end();}
  try{res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BRUME_CHROMIUM||execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim(),headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  const page=await browser.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('http://127.0.0.1:'+server.address().port);
  const metrics=await page.evaluate(async()=>{
   const T=await import('/dist/vendor/three.module.min.js'),{createPortalModel}=await import('/dist/portal-visuals.mjs'),{PORTAL_SHAPES,portalShapeRadius}=await import('/dist/portal-shapes.mjs');
   const n=192,gpu=new T.WebGLRenderer({alpha:true,antialias:false});gpu.setSize(n,n);gpu.setClearColor(0,0);
   const target=new T.WebGLRenderTarget(n,n),scene=new T.Scene(),camera=new T.OrthographicCamera(-1.25,1.25,1.25,-1.25,.1,20);
   const tex=new T.DataTexture(new Uint8Array([20,72,30,255]),1,1);tex.needsUpdate=true;
   const pixels=new Uint8Array(n*n*4),results=[];
   for(const shape of PORTAL_SHAPES)for(const pitch of [0,.65])for(const origin of [0,500000]){
    const model=createPortalModel({w:2,height:2,d:.24,portalConfig:{shape,pitch,frameWidth:.075}}),surface=model.userData.portalSurface,u=surface.material.uniforms;
    u.hasView.value=1;u.destination.value=tex;u.captureRect.value.set(0,0,1,1);u.proximity.value=.5;
    model.position.set(origin,-1,origin);scene.add(model);scene.updateMatrixWorld(true);
    camera.position.set(origin,0,origin+5);camera.lookAt(origin,0,origin);camera.updateMatrixWorld(true);
    gpu.setRenderTarget(target);gpu.render(scene,camera);gpu.readRenderTargetPixels(target,0,0,n,n,pixels);
    let inside=0,outside=0,holes=0,leaks=0;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
     const px=((x+.5)/n*2-1)*1.25,py=((y+.5)/n*2-1)*1.25/Math.cos(pitch),r=portalShapeRadius(shape,px,py),alpha=pixels[(y*n+x)*4+3];
     if(r<.90){inside++;if(alpha<245)holes++;}
     else if(r>1.10){outside++;if(alpha>8)leaks++;}
    }
    const at=(x,y)=>{const ix=Math.floor((x/1.25*.5+.5)*n),iy=Math.floor((y*Math.cos(pitch)/1.25*.5+.5)*n);return [...pixels.slice((iy*n+ix)*4,(iy*n+ix)*4+4)];};
    results.push({shape,pitch,origin,inside,outside,holes,leaks,center:at(0,0),corner:at(.76,.76)});
    // Real WebGL: pending mist must be translucent, move over time,
    // and stay inside all the same projected aperture silhouettes.
    u.hasView.value=0;u.loading.value=1;u.elapsed.value=0;
    gpu.render(scene,camera);gpu.readRenderTargetPixels(target,0,0,n,n,pixels);
    const previous=pixels.slice();u.elapsed.value=1.5;
    gpu.render(scene,camera);gpu.readRenderTargetPixels(target,0,0,n,n,pixels);
    let mistInside=0,translucent=0,moving=0,mistLeaks=0;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
     const px=((x+.5)/n*2-1)*1.25,py=((y+.5)/n*2-1)*1.25/Math.cos(pitch),r=portalShapeRadius(shape,px,py),i=(y*n+x)*4+3,alpha=pixels[i];
     if(r<.75){mistInside++;if(alpha>35&&alpha<220)translucent++;if(Math.abs(alpha-previous[i])>8)moving++;}
     else if(r>1.10&&alpha>8)mistLeaks++;
    }
    if(!mistInside||translucent<mistInside*.9||moving<mistInside*.2||mistLeaks)throw Error('Loading membrane '+JSON.stringify({shape,pitch,origin,mistInside,translucent,moving,mistLeaks}));
    scene.remove(model);surface.geometry.dispose();surface.material.dispose();
   }
   // A deferred capture stays attached to its own aperture, even while
   // the viewing camera moves. Test the actual GLSL sampling, not just
   // the JavaScript cache flag.
   const model=createPortalModel({w:2,height:2,d:.24,portalConfig:{shape:'gate'}});
   model.position.set(0,-1,0);scene.add(model);scene.updateMatrixWorld(true);
   const surf=model.userData.portalSurface,u=surf.material.uniforms;
   const pattern=new T.DataTexture(new Uint8Array([255,0,0,255,0,255,0,255,0,0,255,255,255,255,0,255]),2,2);
   pattern.minFilter=pattern.magFilter=T.NearestFilter;pattern.needsUpdate=true;
   u.hasView.value=1;u.destination.value=pattern;u.captureRect.value.set(0,0,1,1);u.viewBlend.value=1;u.proximity.value=0;
   const move=x=>{camera.position.set(x,0,5);camera.lookAt(x,0,0);camera.updateMatrixWorld(true);};
   const sample=()=>{
    gpu.setRenderTarget(target);gpu.render(scene,camera);gpu.readRenderTargetPixels(target,0,0,n,n,pixels);
    const p=surf.localToWorld(new T.Vector3(.4,.25,0)).project(camera),x=Math.floor((p.x*.5+.5)*n),y=Math.floor((p.y*.5+.5)*n);
    return [...pixels.slice((y*n+x)*4,(y*n+x)*4+4)];
   };
   move(0);u.captureViewProjection.value.multiplyMatrices(camera.matrixWorldInverse,surf.matrixWorld).premultiply(camera.projectionMatrix);
   const original=sample();move(.8);const wrong=sample();u.captureCached.value=1;const cached=sample();
   const delta=(a,b)=>a.slice(0,3).reduce((s,v,i)=>s+Math.abs(v-b[i]),0);
   if(delta(original,cached)>12||delta(original,wrong)<80||cached[3]<245)throw Error('Cached aperture projection '+JSON.stringify({original,wrong,cached}));
   // A narrow crop boundary is feathered instead of splitting the
   // membrane into an opaque triangle and a flat empty triangle.
   const e=u.captureViewProjection.value.elements,oldU=((e[0]*.4+e[4]*.25+e[12])/(e[3]*.4+e[7]*.25+e[15]))*.5+.5;
   u.captureRect.value.set(0,0,oldU/.97,1);const feathered=sample();
   if(feathered[3]<=120||feathered[3]>=240)throw Error('Cached crop edge must be feathered '+JSON.stringify({feathered,oldU}));
   // An uncovered old crop must not stretch its boundary texel.
   u.captureRect.value.set(0,0,.4,1);const uncovered=sample();u.hasView.value=0;u.loading.value=1;const fallback=sample();
   if(delta(uncovered,fallback)>3||Math.abs(uncovered[3]-fallback[3])>3||uncovered[3]>=220)throw Error('Uncovered cached aperture becomes translucent mist '+JSON.stringify({uncovered,fallback}));
   // A scrying window deliberately maps the target camera into local UVs,
   // independent of source camera and the old spatial projection.
   u.observationView.value=1;u.hasView.value=1;u.loading.value=0;u.captureCached.value=0;
   move(0);const observed=sample();move(.8);const observedMoved=sample();u.captureCached.value=1;const observedCached=sample();
   if(delta(observed,observedMoved)>12||delta(observed,observedCached)>12||observedCached[3]<245)throw Error('Observation UV independent from source eye '+JSON.stringify({observed,observedMoved,observedCached}));
   scene.remove(model);surf.geometry.dispose();surf.material.dispose();pattern.dispose();
   gpu.setRenderTarget(null);
   // Real GPU integration, not only a mocked scheduler: exercise a
   // shadowed foreground and a linear capture with real Three programs.
   const {createPortalGpuWarmup}=await import('/dist/portal-gpu-warmup.mjs');
   const warmScene=new T.Scene(),sun=new T.DirectionalLight(0xffffff,2),ambient=new T.HemisphereLight(0xffffff,0x444444,1);
   sun.castShadow=true;sun.shadow.autoUpdate=false;warmScene.add(sun,sun.target,ambient);
   const g=new T.BoxGeometry(.8,.8,.8),m=new T.MeshStandardMaterial({color:0x729e5a}),mesh=new T.InstancedMesh(g,m,20);mesh.castShadow=mesh.receiveShadow=true;for(let i=0;i<20;i++)mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(i*.1-.8,0,0));warmScene.add(mesh);
   const eye=new T.PerspectiveCamera(60,1,.1,100);eye.position.set(0,2,5);eye.lookAt(0,0,0);eye.updateMatrixWorld(true);
   const warm=createPortalGpuWarmup(gpu,{maxCompile:1,maxUpload:1});const state={map:{id:'warm'},scene:warmScene,epoch:1,revision:'1',region:{key:'r'},cache:new Map(),exclude:[],wantsShadows:true};
   gpu.shadowMap.enabled=true;gpu.shadowMap.autoUpdate=false;let status,frames=0;
   for(;frames<120;frames++){status=warm.step(state,eye);if(status.handoffReady)break;await new Promise(r=>requestAnimationFrame(r));}
   const warmStats=warm.stats();if(!status?.handoffReady||status.failed||warmStats.portalGpuWarmFailures||mesh.count!==20||mesh.layers.mask!==1||gpu.getRenderTarget()!==null)throw Error('GPU warmup '+JSON.stringify({status,warmStats,frames}));
   warm.dispose();g.dispose();m.dispose();sun.shadow.dispose();
   target.dispose();tex.dispose();gpu.dispose();return {results,warmStats,frames};
  });
  assert.equal(metrics.results.length,36);for(const r of metrics.results){assert(r.inside>300&&r.outside>300,JSON.stringify(r));assert.equal(r.holes,0,JSON.stringify(r));assert.equal(r.leaks,0,JSON.stringify(r));if(r.shape==='gate'){assert(r.corner[3]>245);assert(Math.abs(r.corner[0]-r.center[0])<50,'rectangular corner must not inherit elliptical whitening '+JSON.stringify(r));}}
  assert.deepEqual(errors,[]);console.log('PASS: '+metrics.results.length+' actual WebGL2 portal masks, no internal holes or exterior leaks, inclined and far-world precision, corner glow.');console.log('PASS: staged real WebGL2 GPU preparation in '+metrics.frames+' frames '+JSON.stringify(metrics.warmStats));
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
