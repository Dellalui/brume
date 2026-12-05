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
    if(shape==='circle'&&pitch===.65&&origin===0){
     u.loading.value=0;u.hasView.value=1;u.highlight.value=1;u.bodyOverlap.value=1;surface.material.depthWrite=false;
     gpu.render(scene,camera);gpu.readRenderTargetPixels(target,0,0,n,n,pixels);
     const center=at(0,0),rim=at(.96,0);
     if(center[3]>60||rim[3]<130||rim[0]<=rim[2])throw Error('Tactical portal membrane and golden rim '+JSON.stringify({center,rim}));
     u.bodyOverlap.value=0;surface.material.depthWrite=true;
     gpu.render(scene,camera);gpu.readRenderTargetPixels(target,0,0,n,n,pixels);
     if(at(0,0)[3]<245)throw Error('Ordinary highlighted portal must retain its live view opacity');
    }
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
   // Observation now uses exactly the spatial window shader. Render two
   // real depth layers through a moving observation plane, not a local-UV
   // video quad, and verify that the near layer shifts more than the far.
   const {observationPlane,portalViewMatrix,clipPortalProjection}=await import('/dist/portal-visuals.mjs');
   const obsScene=new T.Scene();obsScene.background=new T.Color(0);
   const plane=observationPlane({x:0,y:0,z:0,eyeHeight:1.3,heading:0}),source=new T.Matrix4(),flip=new T.Matrix4().makeRotationY(Math.PI);
   const layer=(depth,y,color)=>{const mesh=new T.Mesh(new T.PlaneGeometry(.32,.24),new T.MeshBasicMaterial({color,side:T.DoubleSide}));const basis=new T.Matrix4().copy(plane).multiply(flip);mesh.position.set(0,y,-depth).applyMatrix4(basis);mesh.quaternion.setFromRotationMatrix(basis);obsScene.add(mesh);return mesh;};
   const nearLayer=layer(2,.55,0xff0000),farLayer=layer(5,-.55,0x00ff00),sourceEye=new T.PerspectiveCamera(60,1,.05,60);
   function depthSamples(x){
    sourceEye.position.set(x,0,5);sourceEye.lookAt(x,0,0);sourceEye.updateMatrixWorld(true);
    const eye=sourceEye.clone();portalViewMatrix(source,plane,sourceEye.matrixWorld).decompose(eye.position,eye.quaternion,eye.scale);eye.updateMatrixWorld(true);
    if(!clipPortalProjection(eye,plane))throw Error('Observation plane failed clipping');
    gpu.setRenderTarget(target);gpu.render(obsScene,eye);gpu.readRenderTargetPixels(target,0,0,n,n,pixels);
    let r=0,g=0,rc=0,gc=0;for(let iy=0;iy<n;iy++)for(let ix=0;ix<n;ix++){const i=(iy*n+ix)*4;if(pixels[i]>200&&pixels[i+1]<30){r+=ix;rc++;}if(pixels[i+1]>200&&pixels[i]<30){g+=ix;gc++;}}
    if(!rc||!gc)throw Error('Observation depth layers not visible');return [r/rc,g/gc];
   }
   const p0=depthSamples(0),p1=depthSamples(.8),nearShift=Math.abs(p0[0]-p1[0]),farShift=Math.abs(p0[1]-p1[1]);
   if(nearShift<farShift*1.2||farShift<4)throw Error('Real observation depth parallax '+JSON.stringify({p0,p1,nearShift,farShift}));
   for(const mesh of [nearLayer,farLayer]){mesh.geometry.dispose();mesh.material.dispose();}
   scene.remove(model);surf.geometry.dispose();surf.material.dispose();pattern.dispose();
   // Actual WebGL2 spherical depth: source geometry inside the membrane
   // remains visible; geometry beyond it loses to the destination image.
   {
    const {createRiftVolumeVisual}=await import('/dist/rift-volume-visual.mjs');
    const sourceWorld=new T.Scene(),remoteWorld=new T.Scene();remoteWorld.background=new T.Color(0x00aa00);
    const eye=new T.PerspectiveCamera(70,1,.05,60);eye.position.set(0,0,0);eye.lookAt(0,0,-1);eye.updateMatrixWorld(true);
    const volume=createRiftVolumeVisual({clock:()=>0}),world={width:64,height:64},value={id:1,spherical:true,radius:5,center:{x:0,y:0,z:0},target:{fly:{x:20,y:0,z:0}}};
    sourceWorld.add(volume.group);volume.update(value,1);
    const block=(x,z,color)=>{const b=new T.Mesh(new T.BoxGeometry(1.6,1.6,1),new T.MeshBasicMaterial({color,toneMapped:false}));b.position.set(x,0,z);sourceWorld.add(b);return b;};
    const near=block(-.95,-3,0xff0000),far=block(2.2,-8,0x0000ff),opt={map:world,mode:'mj',building:true,localVideo:{portalQuality:'low'}};
    const req=()=>({map:world,scene:remoteWorld,ready:true,handoffReady:true,revision:1,epoch:1});
    for(let i=0;i<6;i++)if(volume.capture(gpu,eye,opt,req)!==(i===5))throw Error('Progressive spherical readiness '+i);
    function inspect(){gpu.setRenderTarget(target);gpu.render(sourceWorld,eye);gpu.readRenderTargetPixels(target,0,0,n,n,pixels);let red=0,blue=0,green=0;for(let i=0;i<pixels.length;i+=4){if(pixels[i]>200&&pixels[i+1]<30&&pixels[i+2]<30)red++;if(pixels[i+2]>220&&pixels[i]<30&&pixels[i+1]<30)blue++;if(pixels[i+1]>80&&pixels[i+1]>pixels[i]*1.3&&pixels[i+1]>pixels[i+2]*1.3)green++;}return {red,blue,green};}
    const inside=inspect();if(inside.red<300||inside.blue>5||inside.green<n*n*.3)throw Error('Spherical interior must preserve local depth '+JSON.stringify(inside));
    near.position.set(-.95,0,-7);const moved=inspect();if(moved.red>5)throw Error('Source block beyond boundary leaked '+JSON.stringify(moved));
    // The local block must also win at the boundary when the eye moves.
    near.position.set(-.65,0,-4.3);eye.position.set(0,0,-3);eye.updateMatrixWorld(true);volume.capture(gpu,eye,opt,req);const close=inspect();if(close.red<100||close.blue>5)throw Error('Near boundary lost local block '+JSON.stringify(close));
    // An unready face leaves the local world visible rather than an opaque void.
    const u=volume.group.getObjectByName('Vue intérieure sphérique').material.uniforms;
    u.faceMask.value=0;const uncovered=inspect();if(uncovered.blue<100||uncovered.red<100)throw Error('Pending panorama hides source scene '+JSON.stringify(uncovered));u.faceMask.value=63;
    // Distinct colors in all six fixed directions, and a non-axis-aligned marker.
    sourceWorld.remove(near,far);const markers=[],axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],colors=[0xff0000,0x0000ff,0xffff00,0x00ffff,0xff00ff,0xffffff];
    for(let i=0;i<6;i++){const m=new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial({color:colors[i],toneMapped:false}));m.position.set(20+axes[i][0]*8,axes[i][1]*8,axes[i][2]*8);remoteWorld.add(m);markers.push(m);}
    const offAxis=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({color:0xff00ff,toneMapped:false}));offAxis.position.set(21.9,1.4,-8);remoteWorld.add(offAxis);markers.push(offAxis);
    volume.update({...value,id:2},1);eye.position.set(0,0,0);eye.lookAt(0,0,-1);eye.updateMatrixWorld(true);
    for(let i=0;i<6;i++)volume.capture(gpu,eye,opt,req);
    const centerPixel=()=>{inspect();const i=(Math.floor(n/2)*n+Math.floor(n/2))*4;return [...pixels.slice(i,i+3)];};
    function checkColor(actual,hex){const c=[(hex>>16)&255,(hex>>8)&255,hex&255];return c.every((v,i)=>v===255?actual[i]>150:actual[i]<120);}
    for(let i=0;i<6;i++){eye.position.set(0,0,0);eye.up.set(0,1,0);if(axes[i][1])eye.up.set(0,0,1);eye.lookAt(...axes[i]);eye.updateMatrixWorld(true);if(!volume.capture(gpu,eye,opt,req))throw Error('Lost fixed face '+i);const c=centerPixel();if(!checkColor(c,colors[i]))throw Error('Wrong cube face orientation '+JSON.stringify({i,c}));}
    const radial=new T.Vector3(1.9,1.4,-8).normalize().multiplyScalar(5);
    function markerAt(x){eye.position.set(x,0,0);eye.up.set(0,1,0);eye.lookAt(radial);eye.updateMatrixWorld(true);volume.capture(gpu,eye,opt,req);return centerPixel();}
    const original=markerAt(0),movedEye=markerAt(2);if(!checkColor(original,0xff00ff)||!checkColor(movedEye,0xff00ff))throw Error('Destination marker moved or mirrored '+JSON.stringify({original,movedEye}));
    for(const m of markers){remoteWorld.remove(m);m.geometry.dispose();m.material.dispose();}sourceWorld.add(near,far);
    volume.update(null,2);near.position.set(-.95,0,-7);eye.position.set(0,0,0);eye.up.set(0,1,0);eye.lookAt(0,0,-1);eye.updateMatrixWorld(true);const closed=inspect();if(closed.blue<100)throw Error('Closing did not restore original scene '+JSON.stringify(closed));
    for(const b of [near,far]){b.geometry.dispose();b.material.dispose();}volume.dispose();
   }
   // Water is not an opaque occluder for the aura, but a stone wall is.
   // Test both the actual depth blit and the fragment-level solid test.
   const {createWaterAuraDepth,copyWaterOpaqueDepth,drawWaterAuraOverlay}=await import('/dist/water-render-order.mjs');
   const auraWorld=new T.Scene(),auraEye=new T.OrthographicCamera(-1,1,1,-1,.1,20);auraEye.position.set(0,0,5);auraEye.lookAt(0,0,0);auraEye.updateMatrixWorld(true);
   const mainDepth=new T.DepthTexture(n,n,T.UnsignedIntType),auraTarget=new T.WebGLRenderTarget(n,n,{depthTexture:mainDepth,depthBuffer:true}),solidDepth=createWaterAuraDepth(n,n);
   gpu.initRenderTarget(solidDepth);
   const makePlane=(w,h,x,y,z,color)=>{const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color,toneMapped:false}));mesh.position.set(x,y,z);return mesh;};
   const wall=makePlane(.8,2,-.6,0,1.5,0x222222),waterPlane=makePlane(2,1,0,-.5,1,0x0000ff),auraRoot=new T.Group();
   const auraMesh=makePlane(2,2,0,0,.2,0xff0000);auraMesh.material.transparent=true;auraMesh.material.depthWrite=false;auraMesh.material.blending=T.AdditiveBlending;auraRoot.add(auraMesh);auraWorld.add(wall,auraRoot);
   auraRoot.visible=false;gpu.setRenderTarget(auraTarget);gpu.render(auraWorld,auraEye);copyWaterOpaqueDepth(gpu,auraTarget,solidDepth);
   auraWorld.add(waterPlane);gpu.render(auraWorld,auraEye);auraRoot.visible=true;
   const oldMask=auraEye.layers.mask;drawWaterAuraOverlay(gpu,auraWorld,auraEye,[auraRoot],solidDepth.depthTexture,n,n);
   gpu.readRenderTargetPixels(auraTarget,0,0,n,n,pixels);
   const pixel=(x,y)=>[...pixels.slice((Math.floor(y*n)*n+Math.floor(x*n))*4,(Math.floor(y*n)*n+Math.floor(x*n))*4+4)];
   const dry=pixel(.75,.75),wet=pixel(.75,.25),occluded=pixel(.15,.25);
   if(dry[0]<230||wet[0]<230||occluded[0]>50||auraEye.layers.mask!==oldMask||!auraMesh.material.depthTest||auraMesh.material.depthWrite||auraMesh.layers.mask!==1)throw Error('Water aura solid depth '+JSON.stringify({dry,wet,occluded}));
   for(const o of [wall,waterPlane,auraMesh]){o.geometry.dispose();o.material.dispose();}auraTarget.dispose();solidDepth.dispose();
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
