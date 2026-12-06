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
   // Real WebGL2: local depth, remote spherical clip, and 3D parallax.
   {
    const {createRiftVolumeVisual}=await import('/dist/rift-volume-visual.mjs');
    const sourceWorld=new T.Scene(),remoteWorld=new T.Scene();remoteWorld.background=new T.Color(0x00aa00);
    const eye=new T.PerspectiveCamera(70,1,.05,60);eye.position.set(0,0,0);eye.lookAt(0,0,-1);eye.updateMatrixWorld(true);
    let time=0,available=true;
    const volume=createRiftVolumeVisual({clock:()=>time}),world={width:64,height:64},value={id:1,spherical:true,radius:5,center:{x:0,y:0,z:0},target:{fly:{x:20,y:0,z:0}}};
    sourceWorld.add(volume.group);volume.update(value,1);
    const block=(scene,x,y,z,color,w=1.6,h=1.6,d=1)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color,toneMapped:false}));b.position.set(x,y,z);scene.add(b);return b;};
    const near=block(sourceWorld,-.95,0,-3,0xff0000),far=block(sourceWorld,2.2,0,-8,0x0000ff),remoteInside=block(remoteWorld,20,0,-2,0xff00ff,2,2,1);
    const opt={map:world,mode:'mj',building:true,localVideo:{portalQuality:'low'}},req=()=>available?{map:world,scene:remoteWorld,ready:true,handoffReady:true,revision:1,epoch:1}:null;
    function capture(){time+=16;eye.updateMatrixWorld(true);if(!volume.capture(gpu,eye,opt,req))throw Error('Spherical spatial capture unavailable');}
    function inspect(){gpu.setRenderTarget(target);gpu.render(sourceWorld,eye);gpu.readRenderTargetPixels(target,0,0,n,n,pixels);let red=0,blue=0,green=0,magenta=0,yellow=0,rx=0,bx=0;for(let i=0;i<pixels.length;i+=4){const x=(i/4)%n,r=pixels[i],g=pixels[i+1],b=pixels[i+2];if(r>200&&g<30&&b<30){red++;rx+=x;}if(b>220&&r<30&&g<30){blue++;bx+=x;}if(g>80&&g>r*1.3&&g>b*1.3)green++;if(r>180&&b>180&&g<120)magenta++;if(r>180&&g>180&&b<120)yellow++;}return {red,blue,green,magenta,yellow,rx:rx/Math.max(1,red),bx:bx/Math.max(1,blue)};}
    capture();const inside=inspect();if(inside.red<300||inside.blue>5||inside.green<n*n*.3||inside.magenta>5)throw Error('Spherical local/remote depth '+JSON.stringify(inside));
    near.position.set(-.95,0,-7);const moved=inspect();if(moved.red>5)throw Error('Source block beyond boundary leaked '+JSON.stringify(moved));
    near.position.set(-.65,0,-4.3);eye.position.set(0,0,-3);capture();const close=inspect();if(close.red<100||close.blue>5)throw Error('Near boundary lost local block '+JSON.stringify(close));
    // With no matching capture, keep the seam opaque: source solids in
    // front remain visible, but the exterior cannot flash through it.
    available=false;near.position.set(-.95,0,-3);eye.position.set(0,0,0);eye.updateMatrixWorld(true);volume.capture(gpu,eye,opt,req);const pending=inspect();if(pending.blue>5||pending.red<100)throw Error('Pending capture leaked source exterior or hid interior '+JSON.stringify(pending));
    volume.update({...value,permanent:true,external:true,internal:true},1);eye.position.set(0,0,.1);eye.updateMatrixWorld(true);volume.capture(gpu,eye,opt,req);
    const openPending=inspect();if(openPending.blue<20)throw Error('Pending permanent sphere obscures local chart '+JSON.stringify(openPending));
    available=true;volume.update({...value,permanent:true,external:true,internal:true},1);eye.position.set(0,0,0);eye.lookAt(0,0,-1);capture();
    const proven=volume.group.getObjectByName('Vue intérieure sphérique').material.uniforms;
    available=false;time+=1500;volume.capture(gpu,eye,opt,req);
    if(proven.hasView.value!==1||volume.stats().riftVolumeCaptureStatus!=='held')throw Error('Stationary permanent sphere lost proven frame during streaming');
    volume.update({...value,permanent:true,targetHeading:Math.PI/2},1);volume.capture(gpu,eye,opt,req);
    if(proven.hasView.value!==0)throw Error('Changed orientation reuses stale destination frame');
    available=true;
    let rotatedEye;volume.capture(gpu,eye,opt,()=>({map:world,scene:remoteWorld,ready:true,handoffReady:true,revision:1,epoch:1}));
    volume.capture(gpu,eye,opt,arg=>{rotatedEye=arg.eye;return {map:world,scene:remoteWorld,ready:true,handoffReady:true,revision:1,epoch:1};});
    const direction=rotatedEye.getWorldDirection(new T.Vector3());
    if(direction.x<.99||Math.abs(direction.z)>.01||Math.abs(proven.sphereRotation.value.elements[2]-1)>.01)throw Error('Sphere camera and obstacle frame orientation diverge');
    volume.update(value,1);eye.position.set(0,0,0);
    // A black boundary must be opaque even if the remote capture is bright.
    const boundaryUniforms=volume.group.getObjectByName('Vue intérieure sphérique').material.uniforms;
    const blackMask=new T.DataTexture(new Uint8Array([255,255,255,255]),2,2,T.RedFormat,T.UnsignedByteType);blackMask.needsUpdate=true;boundaryUniforms.boundaryMap.value=blackMask;boundaryUniforms.hasBoundary.value=1;
    near.position.set(-3,0,-4.3);capture();inspect();const blackIndex=(Math.floor(n/2)*n+Math.floor(n/2))*4;if(pixels[blackIndex]>5||pixels[blackIndex+1]>5||pixels[blackIndex+2]>5)throw Error('Blocked boundary is not black');
    // Black solid sections must never inherit the distant sky or terrain
    // colour. Energy filaments are the only light on the opaque mask.
    volume.update({...value,shared:true,obstacles:'dark'},1);time+=100;capture();inspect();
    const darkA=pixels.slice(),darkCenter=Array.from(pixels.slice(blackIndex,blackIndex+4));
    let darkCount=0,energyCount=0;
    for(let i=0;i<darkA.length;i+=4){if(darkA[i]<8&&darkA[i+1]<8&&darkA[i+2]<8&&darkA[i+3]===255)darkCount++;if(darkA[i+2]>15&&darkA[i+2]>darkA[i]*1.5&&darkA[i+1]<20)energyCount++;}
    if(darkCount<n*n*.15||energyCount<50||darkCenter[3]!==255)throw Error('Opaque black energy mask missing '+JSON.stringify({darkCount,energyCount,darkCenter}));
    remoteWorld.background.set(0xffffff);time+=100;capture();inspect();
    if(darkA.some((v,i)=>Math.abs(v-pixels[i])>1))throw Error('Blocked membrane leaks distant background colour');
    remoteWorld.background.set(0x00aa00);
    volume.update(value,1);time+=100;
    // A real surface at the seam (including the collision safety skin)
    // is visible; a remote surface farther behind does not hide a solid exit.
    const seamFloor=block(remoteWorld,20,0,-5.08,0xff0000,2,2,.04);
    time+=100;capture();inspect();if(pixels[blackIndex]<150||pixels[blackIndex+1]>100)throw Error('Visible remote seam surface wrongly blackened');
    seamFloor.position.z=-6.5;time+=100;capture();inspect();if(pixels[blackIndex]>5||pixels[blackIndex+1]>5||pixels[blackIndex+2]>5)throw Error('Distant surface overrides solid boundary');
    // Keep source ground visible in front of the solid boundary, including
    // subpixel camera motion. The remote depth mask never wins over it.
    near.position.set(0,0,-3);
    for(const dx of [0,.001,-.001,.015]){
     eye.position.x=dx;eye.updateMatrixWorld(true);time+=100;capture();inspect();if(pixels[blackIndex]<180||pixels[blackIndex+1]>50)throw Error('Local geometry flickers in front of blocked boundary');
    }
    eye.position.x=0;eye.updateMatrixWorld(true);remoteWorld.remove(seamFloor);seamFloor.geometry.dispose();seamFloor.material.dispose();
    boundaryUniforms.hasBoundary.value=0;boundaryUniforms.boundaryMap.value=null;blackMask.dispose();
    // Two objects at different depths must move by different amounts on
    // screen when the eye translates. Their world transforms stay fixed.
    sourceWorld.remove(near,far);remoteWorld.remove(remoteInside);
    const r=block(remoteWorld,20,1.35,-7,0xff0000,1.25,1.25,.25),b=block(remoteWorld,20,-1.7,-14,0x0000ff,2,2,.25);
    function sample(x){eye.position.set(x,0,0);eye.lookAt(x,0,-1);capture();return inspect();}
    const a=sample(0),c=sample(.8),nearShift=Math.abs(a.rx-c.rx),farShift=Math.abs(a.bx-c.bx);
    if(Math.min(a.red,a.blue,c.red,c.blue)<20||nearShift<farShift*1.45||farShift<3||r.position.x!==20||b.position.x!==20)throw Error('Spherical destination parallax '+JSON.stringify({a,c,nearShift,farShift}));
    remoteWorld.remove(r,b);const spanning=block(remoteWorld,20,0,-4.8,0xffff00,8,2,.04);
    eye.position.set(0,0,0);eye.lookAt(0,0,-1);capture();const sliced=inspect(),mid=(Math.floor(n/2)*n+Math.floor(n/2))*4;
    if(sliced.yellow<100||pixels[mid]>150&&pixels[mid+1]>150)throw Error('Fragment clip must split a straddling object '+JSON.stringify(sliced));
    remoteWorld.remove(spanning);remoteWorld.add(remoteInside,r,b);
    eye.position.set(0,0,7);eye.lookAt(0,0,0);capture();const outside=inspect();if(outside.magenta<100||outside.red>5||outside.blue>5)throw Error('Outside should see destination interior only '+JSON.stringify(outside));
    // V6 exterior looks past the near boundary into the real distant scene.
    remoteWorld.remove(remoteInside);volume.update({...value,id:2,shared:true,obstacles:'dark'},1);capture();const through=inspect();
    if(through.red<20||through.blue<20)throw Error('Shared exterior lost distant geometry '+JSON.stringify(through));
    // Optical setting changes only colour sampling; both surfaces share
    // the same uniform, and the same pose/time makes the comparison deterministic.
    remoteWorld.remove(r,b);
    const pattern=new T.Mesh(new T.PlaneGeometry(40,40),new T.ShaderMaterial({toneMapped:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(.5+.5*sin(v.x*120.),.5+.5*cos(v.y*120.),.3,1.);}'}));
    pattern.position.set(20,0,-9);remoteWorld.add(pattern);
    const distortedValue={...value,id:2,shared:true,obstacles:'dark'};
    const outerUniforms=volume.group.getObjectByName('Surface dimensionnelle sphérique').material.uniforms;
    const lensCheck=()=>{
     volume.update({...distortedValue,distortion:0},1);time+=100;capture();inspect();const flat=pixels.slice();
     volume.update({...distortedValue,distortion:1.5},1);inspect();
     if(outerUniforms.distortion!==boundaryUniforms.distortion||outerUniforms.distortion.value!==1.5)throw Error('Sphere distortion not shared');
     let changed=0;for(let i=0;i<pixels.length;i+=4)if(Math.abs(flat[i]-pixels[i])+Math.abs(flat[i+1]-pixels[i+1])+Math.abs(flat[i+2]-pixels[i+2])>8)changed++;
     if(changed<20)throw Error('Sphere optical distortion has no visible effect '+changed);
    };
    lensCheck();eye.position.set(2,0,0);eye.lookAt(2,0,-1);lensCheck();
    volume.update({...distortedValue,distortion:0},1);
    remoteWorld.remove(pattern);pattern.geometry.dispose();pattern.material.dispose();
    remoteWorld.add(r,b);eye.position.set(0,0,7);eye.lookAt(0,0,0);time+=100;capture();inspect();
    // Exterior view: open near side, solid far side. A clear ray that
    // ends in the solid section must not show the sky through the ground.
    remoteWorld.remove(r,b);
    const maskW=128,maskH=64,backData=new Uint8Array(maskW*maskH);
    for(let y=0;y<maskH;y++)for(let x=0;x<maskW;x++)if(x<maskW/2)backData[y*maskW+x]=255;
    const backMask=new T.DataTexture(backData,maskW,maskH,T.RedFormat,T.UnsignedByteType);backMask.needsUpdate=true;
    boundaryUniforms.boundaryMap.value=backMask;boundaryUniforms.hasBoundary.value=1;
    volume.update({...value,id:2,shared:true,obstacles:'black'},1);
    time+=100;capture();inspect();
    if(pixels[mid]>5||pixels[mid+1]>5||pixels[mid+2]>5||pixels[mid+3]!==255)throw Error('Far terrain section leaks through the sphere');
    const beforeFar=block(remoteWorld,20,0,-1,0xff0000,2,2,.25);
    time+=100;capture();inspect();if(pixels[mid]<150||pixels[mid+1]>100)throw Error('Black far section masks visible terrain');
    remoteWorld.remove(beforeFar);beforeFar.geometry.dispose();beforeFar.material.dispose();
    boundaryUniforms.hasBoundary.value=0;boundaryUniforms.boundaryMap.value=null;backMask.dispose();
    remoteWorld.add(remoteInside,r,b);
    // Corona must add pixels outside the geometric aperture without changing
    // any opaque sphere pixels or requiring a second capture.
    eye.position.set(0,0,12);eye.lookAt(0,0,0);capture();inspect();
    const halo=volume.group.getObjectByName('Halo gravitationnel sphérique');
    if(!halo?.visible)throw Error('Exterior corona missing');
    const haloFrame=pixels.slice();halo.visible=false;inspect();
    let haloPixels=0;
    for(let i=0;i<pixels.length;i+=4)if(haloFrame[i+3]>pixels[i+3]+2)haloPixels++;
    if(haloPixels<100)throw Error('No visible corona outside sphere '+haloPixels);
    halo.visible=true;
    eye.position.set(0,0,7);eye.lookAt(0,0,0);capture();
    // At less than the near-plane distance, use the exact entry root,
    // not the clipped back face of a double-sided sphere.
    eye.position.set(0,0,5.025);eye.lookAt(0,0,0);capture();inspect();
    if(!volume.group.getObjectByName('Vue intérieure sphérique').visible||pixels[mid]<150||pixels[mid+2]<150)throw Error('Near exterior lost destination through clipped entry');
    eye.position.set(0,0,7);eye.lookAt(0,0,0);
    // A real distant object beyond the source far plane remains visible
    // through a large-map sphere, using the remote projection's depth.
    const distantMap={width:4096,height:4096},distantScene=new T.Scene();distantScene.background=new T.Color(0x003300);
    const distant=block(distantScene,20,0,-180,0xff0000,30,30,2);
    volume.update({...value,id:3,shared:true,obstacles:'dark'},1);time+=100;eye.updateMatrixWorld(true);
    let farEye=0;
    if(!volume.capture(gpu,eye,{...opt,map:distantMap},arg=>{farEye=arg.eye.far;return {map:distantMap,scene:distantScene,ready:true,handoffReady:true,revision:1,epoch:1};}))throw Error('Distant sphere capture failed');
    inspect();if(farEye<=180||pixels[mid]<150||pixels[mid+1]>100)throw Error('Distant chunk clipped by source camera '+farEye);
    distant.geometry.dispose();distant.material.dispose();
    volume.update({...value,id:2,shared:true,obstacles:'dark'},1);capture();
    // An observation sphere follows its moving anchor and forwards new
    // effect snapshots without reallocation or waiting for the idle cadence.
    const watchScene=new T.Scene();watchScene.background=new T.Color(0x000000);
    const watched=block(watchScene,20,0,0,0xffff00,1,1,1);
    const observation={actorId:'watch',level:0,cutaway:true},watchMap={width:64,height:64,objects:[{id:'watch'}]};
    let lastEye,seenEvents=0;
    const watchReq=arg=>{lastEye=arg.eye.position.clone();if(arg.observation!==observation)throw Error('Observation metadata lost');
     return {map:watchMap,scene:watchScene,ready:true,handoffReady:true,revision:1,epoch:1,observationKey:JSON.stringify(['watch',0,true]),renderPortalCapture(renderer,eye,events,quality,{spherical,renderScene}){if(!spherical)throw Error('Spherical VFX path not used');seenEvents=events.length;renderScene(renderer,watchScene,eye);return events.length;}};};
    const watchValue={...value,id:'watch',permanent:true,shared:true,observation,targetMap:watchMap,external:false,internal:false};
    eye.position.set(0,0,0);eye.lookAt(0,0,-1);eye.updateMatrixWorld(true);
    volume.update(watchValue,1);time+=100;
    if(!volume.capture(gpu,eye,opt,watchReq)||lastEye.distanceTo(new T.Vector3(20,0,0))<3.49)throw Error('Observation camera inside subject');
    const beforeEffect=volume.stats().riftVolumeCaptures;
    if(!volume.capture(gpu,eye,opt,watchReq,[{id:'new-impact',phase:'impact'}])||seenEvents!==1||volume.stats().riftVolumeCaptures!==beforeEffect+1||volume.stats().riftVolumeEffectEvents!==1)throw Error('New impact failed to refresh stationary observation');
    if(!volume.capture(gpu,eye,opt,watchReq,[])||seenEvents!==0||volume.stats().riftVolumeEffectEvents!==0)throw Error('Expired impact remained in observation capture');
    watched.position.x=21;volume.update({...watchValue,target:{fly:{x:21,y:0,z:0}}},1);
    if(!volume.capture(gpu,eye,opt,watchReq)||Math.abs(lastEye.x-21)>.001)throw Error('Moving observation anchor not followed');
    watched.geometry.dispose();watched.material.dispose();
    eye.position.set(0,0,7);eye.lookAt(0,0,0);eye.updateMatrixWorld(true);
    // An authorized guest uses the filtered grant map, never the source map.
    const projected={width:64,height:64,id:'filtered-view'},grant={map:projected},publicOpt={...opt,mode:'selected',building:false,portalViews:new Map([[2,grant]])};
    volume.update({...value,id:2,shared:true,obstacles:'dark',grant},1);time+=100;
    if(!volume.capture(gpu,eye,publicOpt,arg=>{if(arg.map!==projected)throw Error('Private chart requested by guest');return {map:projected,scene:remoteWorld,ready:true,handoffReady:true,revision:1,epoch:1};}))throw Error('Authorized guest capture refused');
    if(volume.capture(gpu,eye,{...publicOpt,portalViews:new Map()},()=>{throw Error('Revoked grant requested scene');})||volume.group.visible)throw Error('Revoked guest capture remains visible');
    // Normal scene rendering after a capture must restore disabled clipping.
    gpu.setRenderTarget(target);const remoteEye=new T.PerspectiveCamera(70,1,.05,60);remoteEye.position.set(20,0,0);remoteEye.lookAt(20,0,-1);remoteEye.updateMatrixWorld(true);gpu.render(remoteWorld,remoteEye);gpu.readRenderTargetPixels(target,0,0,n,n,pixels);
    if(pixels[mid]<180||pixels[mid+2]<180)throw Error('Spherical clip leaked into normal draw');
    sourceWorld.add(near,far);volume.update(null,2);near.position.set(-.95,0,-7);eye.position.set(0,0,0);eye.lookAt(0,0,-1);eye.updateMatrixWorld(true);const closed=inspect();if(closed.blue<100)throw Error('Closing did not restore original scene '+JSON.stringify(closed));
    for(const obj of [near,far,remoteInside,r,b,spanning]){obj.geometry.dispose();obj.material.dispose();}volume.dispose();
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
