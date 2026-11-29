const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
(async()=>{
 const root=path.resolve(__dirname,'..'),errors=[];
 const server=http.createServer((req,res)=>{if(req.url==='/favicon.ico'){res.statusCode=204;res.end();return}if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><link rel="icon" href="data:,"></head><body></body></html>');return}const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.statusCode=403;res.end();return}try{res.setHeader('Content-Type',/\.m?js$/.test(f)?'text/javascript':'application/octet-stream');res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  const executablePath=process.env.BRUME_CHROMIUM||execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim();
  browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  const page=await browser.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await page.goto('http://127.0.0.1:'+server.address().port);
  // Exercise the actual native settings UI in Chromium. Selecting a
  // distant option must commit once, not cycle through expensive values.
  await page.evaluate(async()=>{
   const {mountSettings}=await import('/dist/canvas-settings.mjs');
   const dialog=document.createElement('dialog');
   dialog.style.cssText='width:760px;height:600px;padding:0;overflow:hidden';
   dialog.innerHTML='<button type="button">Close</button><canvas tabindex="0" style="display:block;width:100%;height:100%"></canvas>';
   document.body.append(dialog);
   let value='extreme';globalThis.settingsChanges=[];
   const menu=mountSettings(dialog,{mj:()=>true,open(){},close(){},bind(){},rows(tab){
    return tab===3?[{id:'forestLOD',label:'LOD vegetation',type:'choice',value,options:[['extreme','Extreme'],['low','Low'],['normal','Normal'],['high','High'],['max','Maximum']],set(v){value=v;settingsChanges.push(v)}},...Array.from({length:20},(_,i)=>({id:'row'+i,type:'toggle',label:'Row '+i,value:true,set(){}}))]:[];
   }});
   globalThis.settingsTest={dialog,menu};menu.show();
  });
  await page.keyboard.press('PageDown');await page.keyboard.press('PageDown');
  const dropdown=page.locator('select[data-settings-choice="forestLOD"]');
  await dropdown.waitFor({state:'visible'});
  assert.equal(await dropdown.inputValue(),'extreme');
  assert.equal(await dropdown.locator('option').count(),5);
  await dropdown.focus();
  assert.deepEqual(await page.evaluate(()=>settingsChanges),[]);
  await dropdown.selectOption('max');
  assert.deepEqual(await page.evaluate(()=>settingsChanges),['max']);
  await page.evaluate(()=>settingsTest.menu.draw());
  assert.equal(await dropdown.inputValue(),'max');
  await dropdown.dispatchEvent('change');
  assert.deepEqual(await page.evaluate(()=>settingsChanges),['max']);
  await page.locator('dialog canvas').focus();
  for(let i=0;i<12;i++)await page.keyboard.press('ArrowDown');
  assert.equal(await dropdown.isVisible(),false);
  for(let i=0;i<12;i++)await page.keyboard.press('ArrowUp');
  assert.equal(await dropdown.isVisible(),true);
  await page.keyboard.press('PageDown');assert.equal(await dropdown.isVisible(),false);
  await page.keyboard.press('PageUp');assert.equal(await dropdown.inputValue(),'max');
  await page.locator('dialog button').click();assert.equal(await dropdown.isVisible(),false);
  await page.evaluate(()=>{settingsTest.menu.show();settingsTest.dialog.dispatchEvent(new Event('close'))});
  assert.equal(await dropdown.inputValue(),'max');assert.equal(await dropdown.isVisible(),true);
  await dropdown.selectOption('low');assert.deepEqual(await page.evaluate(()=>settingsChanges),['max','low']);
  await page.evaluate(()=>{settingsTest.dialog.close();settingsTest.dialog.remove()});
  console.log('PASS: native settings dropdown, single selection commit, scroll, tabs and persistence.');
  // A real dedicated worker must persist invocation-time snapshots in
  // the same IndexedDB database, including sparse edits and deletions.
  const storageMetrics=await page.evaluate(async()=>{
   const {createWorkerWorldStorage}=await import('/dist/world-save-client.mjs'),{createWorldStorage}=await import('/dist/world-storage.mjs');
   const storage=createWorkerWorldStorage(indexedDB);
   const empty=await storage.load();
   const world={active:'a',maps:[{id:'a',objects:[{id:'tree',type:'tree',treeGraph:[[0,0,0,1,-1],[0,0,2,.5,0]],name:'original'}],blocks:{'1,1':{'0':'stone'}}}]};
   const first=await storage.save(world),unchanged=await storage.save(world);
   const queued=storage.save(world);world.maps[0].objects[0].name='new';delete world.maps[0].blocks['1,1'];
   const expected=structuredClone(world),last=storage.save(world);
   world.maps[0].objects[0].name='unsaved';
   const [prior,changed]=await Promise.all([queued,last]);
   const loaded=await storage.load(),worker=storage.stats().worker;
   storage.dispose();
   const reopened=await createWorldStorage(indexedDB).load();
   return {empty,first,unchanged,prior,changed,worker,parity:JSON.stringify(loaded)===JSON.stringify(expected)&&JSON.stringify(reopened)===JSON.stringify(expected)};
  });
  assert.equal(storageMetrics.empty,null);assert(storageMetrics.worker&&storageMetrics.parity,JSON.stringify(storageMetrics));
  assert.equal(storageMetrics.unchanged.changed,0);assert.equal(storageMetrics.prior.changed,0);assert.equal(storageMetrics.changed.changed,1);assert.equal(storageMetrics.changed.removed,1);
  console.log('PASS: dedicated IndexedDB save worker, ordered snapshots, sparse writes and reopened data',JSON.stringify(storageMetrics));
  const metrics=await page.evaluate(async()=>{
   const T=await import('/dist/vendor/three.module.min.js'),{createSurfaceLibrary}=await import('/dist/surface-textures.mjs');
   const gpu=new T.WebGLRenderer({antialias:false});gpu.setSize(256,256);
   const target=new T.WebGLRenderTarget(256,256),scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2,-2,.1,20);
   camera.up.set(0,0,-1);scene.add(new T.AmbientLight(0xffffff,2));
   const image=globalThis.Image;globalThis.Image=undefined;
   const lib=createSurfaceLibrary({createCanvas:()=>null});const mat=new T.MeshStandardMaterial({roughness:1});lib.apply(mat,{kind:'grass',face:'ground',projection:'ground',terrain:true});globalThis.Image=image;
   // A fine procedural texture makes precision loss measurable independent
   // of JPEG compression or the artwork currently installed in Brume.
   const n=256,pixels=new Uint8Array(n*n*4);
   for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=(y*n+x)*4;pixels[i]=Math.round(128+100*Math.sin(x*.41+y*.12));pixels[i+1]=Math.round(128+90*Math.cos(y*.34-x*.16));pixels[i+2]=Math.round(128+100*Math.sin(x*.21-y*.33));pixels[i+3]=255;}
   const tex=new T.DataTexture(pixels,n,n,T.RGBAFormat);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;mat.map=tex;
   const compile=mat.onBeforeCompile;mat.onBeforeCompile=function(s,r){compile.call(this,s,r);for(const key of ['brumesGroundStone','brumesGroundDirt','brumesGroundSnow'])s.uniforms[key].value=tex;};
   const dummy=new T.Object3D(),render=(x,z,type,split=false)=>{
    const geo=new T.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
    geo.setAttribute('surfaceGroundType',new T.InstancedBufferAttribute(new Float32Array(split?[type,type]:[type]),1));
    const mesh=new T.InstancedMesh(geo,mat,split?2:1);
    for(let i=0;i<mesh.count;i++){dummy.position.set(x+(split?(i?1:-1):0),0,z);dummy.scale.set(split?2:4,1,4);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)}
    mesh.frustumCulled=false;scene.add(mesh);camera.position.set(x,8,z);camera.lookAt(x,0,z);camera.updateMatrixWorld(true);gpu.setRenderTarget(target);gpu.render(scene,camera);
    const data=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,data);
    scene.remove(mesh);mesh.dispose();geo.dispose();return data;
   };
   const compare=(a,b)=>{let sum=0,large=0,count=0;for(let y=3;y<253;y++)for(let x=3;x<253;x++){const i=(y*256+x)*4;for(let k=0;k<3;k++){const d=Math.abs(a[i+k]-b[i+k]);sum+=d;if(d>12)large++;count++;}}return {mean:sum/count,large:large/count}};
   // Render the actual procedural forest implementation. Every species
   // batch has instances in front of AND behind the camera. The fixed
   // spatial version must draw fewer triangles without altering pixels.
   const {createBiomeVegetation,biomeTreeRecipe}=await import('/dist/biome-vegetation.mjs');
   const forestScene=new T.Scene(),forestRoot=new T.Group(),forestCamera=new T.PerspectiveCamera(60,1,.1,2000);
   forestScene.add(forestRoot,new T.AmbientLight(0xffffff,2));
   forestCamera.position.set(0,8,0);forestCamera.lookAt(0,8,-1);
   const forestMap={terrainGenerator:{version:5,seed:'cluster-webgl',vegetation:100},objects:[],ground:{},floor:{},blocks:{}},forestOrigin={x:0,y:0},forestSites=[];
   const recipeKey=biomeTreeRecipe({x:0,y:0,size:1,kind:'deciduous',biome:'temperate_forest'}).key;
   for(const sign of [-1,1]){
    let count=0;
    for(let z=224;z<=288&&count<12;z+=4)for(let x=-40;x<=40&&count<12;x+=4){
     const s={x,y:z*sign,z:0,size:1,angle:.3,kind:'deciduous',biome:'temperate_forest'};
     if(biomeTreeRecipe(s).key===recipeKey){forestSites.push(s);count++;}
    }
    if(count!==12)throw Error('forest fixture incomplete');
   }
   const forest=createBiomeVegetation(forestRoot);
   const forestRender=mode=>{
    forest.rebuild(forestMap,[],forestOrigin,512,1000,'same-plan',false,forestSites,true,'max',mode);
    gpu.setRenderTarget(target);forest.beginFrame(forestCamera,256,true);gpu.render(forestScene,forestCamera);forest.endFrame();
    const data=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,data);
    const details=forest.details();
    return {data,resident:details.residentTriangles,submitted:details.cameraTriangles,draws:details.cameraCalls,gpu:gpu.info.render.triangles,batches:details.clusterBatches,count:details.count};
   };
   const classicForest=forestRender('off'),clusterForest=forestRender('64'),adaptiveForest=forestRender('adaptive');
   const {data:classicPixels,...classicMetrics}=classicForest,{data:clusterPixels,...clusterMetrics}=clusterForest,{data:adaptivePixels,...adaptiveMetrics}=adaptiveForest;
   let forestLit=0;for(let i=0;i<classicPixels.length;i+=4)if(classicPixels[i]+classicPixels[i+1]+classicPixels[i+2]>15)forestLit++;
   const forestClusterMetrics={classic:classicMetrics,clusters:clusterMetrics,adaptive:adaptiveMetrics,parity:compare(classicPixels,clusterPixels),lit:forestLit};
   forest.dispose();
   // Compare exact regular voxel faces and their greedy rectangles in
   // WebGL2 with the real projected texture shader, at a large world
   // coordinate spanning a texture anchor. Check both texture quality modes.
   const {reliefPlan}=await import('/dist/relief-batches.mjs');
   const blockScene=new T.Scene(),blockCamera=new T.OrthographicCamera(-7,7,7,-7,.1,60),blockBase=new T.BoxGeometry(1,1,1),blockFaces=[];
   blockScene.add(new T.AmbientLight(0xffffff,2));
   for(const group of blockBase.groups){const g=blockBase.clone();g.clearGroups();g.setIndex(Array.from(blockBase.index.array.slice(group.start,group.start+group.count)));blockFaces.push(g);}
   const blockMat=new T.MeshStandardMaterial({roughness:1});
   globalThis.Image=undefined;lib.apply(blockMat,{kind:'stone',face:'side',projection:'box'});globalThis.Image=image;blockMat.map=tex;
   const blockOrigin=131096,blockCells=[],blockUnits=new Set();
   for(let x=0;x<8;x++)for(let y=0;y<8;y++)for(let z=0;z<4;z++){
    const b={x:blockOrigin+x,y:blockOrigin+y,z,h:1};blockCells.push(b);blockUnits.add(b.x+','+b.y+','+b.z);
   }
   blockCamera.position.set(blockOrigin+17,15,blockOrigin+19);blockCamera.lookAt(blockOrigin+4,2,blockOrigin+4);
   function renderBlocks(greedy){
    const plans=reliefPlan(new Map([['stone',blockCells]]),blockUnits,false,()=>true,true,greedy),meshes=[];
    for(const p of plans){
     const m=new T.InstancedMesh(blockFaces[p.face],blockMat,p.cells.length);m.position.set(blockOrigin,0,blockOrigin);
     for(let i=0;i<p.cells.length;i++){const b=p.cells[i];dummy.position.set(b.x+.5-blockOrigin,b.z+b.h/2,b.y+.5-blockOrigin);dummy.scale.set(b.w||1,b.h,b.d||1);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);}
     blockScene.add(m);meshes.push(m);
    }
    gpu.setRenderTarget(target);gpu.render(blockScene,blockCamera);const triangles=gpu.info.render.triangles,calls=gpu.info.render.calls;
    const data=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,data);
    for(const m of meshes){blockScene.remove(m);m.dispose();}
    return {data,triangles,calls};
   }
   const blockMergeMetrics=[];
   for(const quality of ['fast','detail']){
    lib.setQuality(quality);const a=renderBlocks(false),b=renderBlocks(true);let lit=0;
    for(let i=0;i<a.data.length;i+=4)if(a.data[i]+a.data[i+1]+a.data[i+2]>15)lit++;
    blockMergeMetrics.push({quality,classic:a.triangles,greedy:b.triangles,classicCalls:a.calls,greedyCalls:b.calls,parity:compare(a.data,b.data),lit});
   }
   for(const g of blockFaces)g.dispose();blockBase.dispose();blockMat.dispose();
   lib.setQuality('fast');
   const repeated=[];
   for(const type of [0,1,2,3])repeated.push({type,...compare(render(100,100,type),render(131100,131100,type))});
   lib.setQuality('detail');
   const seams=[];
   // Different rectangle centers straddle a 100-unit anchor boundary.
   // Natural randomization must still address exactly the same global tiles.
   for(const type of [0,1,2,3])seams.push({type,...compare(render(131100,131100,type),render(131100,131100,type,true))});
   const {earthWallGeometry}=await import('/dist/local-surface-geometry.mjs');
   const wallMat=new T.MeshStandardMaterial({roughness:1});globalThis.Image=undefined;lib.apply(wallMat,{kind:'dirt',face:'side',projection:'box'});globalThis.Image=image;wallMat.map=tex;
   const walls=[];lib.setQuality('fast');
   function wall(x,z,dx,dy){
    const g=earthWallGeometry(dx,dy),m=new T.InstancedMesh(g,wallMat,1);m.position.set(x,0,z);dummy.position.set(0,0,0);dummy.scale.set(4,4,4);dummy.updateMatrix();m.setMatrixAt(0,dummy.matrix);m.frustumCulled=false;scene.add(m);camera.up.set(0,1,0);camera.position.set(x-dx*8,0,z-dy*8);camera.lookAt(x,0,z);camera.updateMatrixWorld(true);gpu.render(scene,camera);const pixels=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,pixels);scene.remove(m);m.dispose();g.dispose();return pixels;
   }
   for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){const near=wall(100,100,dx,dy),far=wall(131100,131100,dx,dy);let lit=0;for(let i=0;i<far.length;i+=4)if(far[i]+far[i+1]+far[i+2]>15)lit++;walls.push({dx,dy,lit,...compare(near,far)});}
   wallMat.dispose();
   // Exercise actual packed terrain sectors, including world textures and
   // vertical faces, with and without exact surface consolidation.
   const {horizonSurfaceSpecs,createSurfaceSectors,packHorizonSector}=await import('/dist/surface-sectors.mjs');
   const {createTerrainOcclusion}=await import('/dist/terrain-occlusion.mjs');
   const terrainScene=new T.Scene(),terrainRoot=new T.Group(),terrainCamera=new T.OrthographicCamera(-10,10,10,-10,.1,100),terrainWallGeo=earthWallGeometry(0,-1),terrainWallMat=new T.MeshStandardMaterial({roughness:1,side:T.DoubleSide});
   terrainScene.add(terrainRoot,new T.AmbientLight(0xffffff,2));
   globalThis.Image=undefined;lib.apply(terrainWallMat,{kind:'dirt',face:'side',projection:'box',farTexture:true});globalThis.Image=image;terrainWallMat.map=tex;
   const terrainOrigin=131088,terrainRects=[],terrainWalls=[];
   for(let y=0;y<12;y++)for(let x=0;x<12;x++)terrainRects.push({x:terrainOrigin+x,y:terrainOrigin+y,w:1,d:1,height:4,type:0,biome:'grassland',tint:'#ffffff',paint:'',water:null});
   for(let x=0;x<12;x++)for(let z=0;z<4;z++)terrainWalls.push({x:terrainOrigin+x+.5,y:terrainOrigin+12,z:z+.5,h:1,w:1,dx:0,dy:-1});
   const terrainMap={environment:{season:'summer'}},terrainLayer=createSurfaceSectors(terrainRoot,{floorMaterial:mat,wallMaterial:terrainWallMat,wallGeometries:new Map([['0,-1',terrainWallGeo]]),far:true});
   terrainCamera.position.set(terrainOrigin+17,18,terrainOrigin+23);terrainCamera.lookAt(terrainOrigin+6,2,terrainOrigin+6);
   function terrainImage(greedy,wire=false){
    const specs=horizonSurfaceSpecs({rects:terrainRects,walls:terrainWalls},'summer',256,greedy);
    const rendered=wire?specs.map(s=>{const p=packHorizonSector(s,'summer',true,true);p.signature+=':wire';return p}):specs;
    terrainLayer.sync(terrainMap,wire?'wire':greedy?'merged':'classic',rendered);
    gpu.setRenderTarget(target);gpu.render(terrainScene,terrainCamera);const triangles=gpu.info.render.triangles,calls=gpu.info.render.calls;
    const data=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,data);return {data,triangles,calls};
   }
   lib.setQuality('detail');const terrainClassic=terrainImage(false),terrainGreedy=terrainImage(true),terrainWire=terrainImage(true,true);
   const terrainMergeMetrics={classic:terrainClassic.triangles,greedy:terrainGreedy.triangles,classicCalls:terrainClassic.calls,greedyCalls:terrainGreedy.calls,parity:compare(terrainClassic.data,terrainGreedy.data),wireTriangles:terrainWire.triangles,wireParity:compare(terrainGreedy.data,terrainWire.data)};
   terrainLayer.dispose();terrainWallGeo.dispose();terrainWallMat.dispose();
   // Opaque wall hides a dense mesh behind it. Main-camera occlusion must
   // produce identical pixels and genuinely avoid its draw submission.
   const occScene=new T.Scene(),occRoot=new T.Group(),occCamera=new T.PerspectiveCamera(60,1,.1,100),occWallGeo=earthWallGeometry(0,-1),occWallMat=new T.MeshBasicMaterial({color:0x767676,side:T.DoubleSide}),occBlockMat=new T.MeshBasicMaterial({color:0xff0000});
   occScene.add(occRoot);occCamera.position.set(0,4,8);occCamera.lookAt(0,4,0);
   const occLayer=createSurfaceSectors(occRoot,{floorMaterial:occWallMat,wallMaterial:occWallMat,wallGeometries:new Map([['0,-1',occWallGeo]]),far:true});
   occLayer.sync(terrainMap,'wall',horizonSurfaceSpecs({rects:[],walls:[{x:0,y:0,z:4,h:16,w:16,dx:0,dy:-1}]},'summer',128,true));
   const occGeo=new T.BoxGeometry(1,1,1,16,16,16),occBlock=new T.Mesh(occGeo,occBlockMat),occFront=new T.Mesh(occGeo,occBlockMat);
   occGeo.computeBoundingSphere();occBlock.userData.reliefBatch='behind';occBlock.position.set(0,4,-8);occFront.userData.reliefBatch='front';occFront.position.set(1,4,4);occRoot.add(occBlock,occFront);
   const terrainCull=createTerrainOcclusion({clock:()=>0});
   function occludedImage(enabled){
    terrainCull.begin(occCamera,[occRoot],enabled,false);
    try{gpu.setRenderTarget(target);gpu.render(occScene,occCamera);const data=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,data);return {data,triangles:gpu.info.render.triangles,calls:gpu.info.render.calls,culled:terrainCull.stats().terrainOcclusionCulled};}
    finally{terrainCull.restore();}
   }
   const occClassic=occludedImage(false),occOptimized=occludedImage(true),terrainOcclusionMetrics={classic:occClassic.triangles,optimized:occOptimized.triangles,classicCalls:occClassic.calls,optimizedCalls:occOptimized.calls,culled:occOptimized.culled,parity:compare(occClassic.data,occOptimized.data)};
   occLayer.dispose();occWallGeo.dispose();occWallMat.dispose();occGeo.dispose();occBlockMat.dispose();
   const {createDistantSun,configureDistantSun,installSceneSunCascades}=await import('/dist/sun-cascades.mjs');
   // A real two-map shadow scene. The distant sun must not add light, and
   // an occluder outside the near map must still cast onto the ground.
   const shScene=new T.Scene(),sun=new T.DirectionalLight(0xffffff,2),farSun=createDistantSun();shScene.add(sun,sun.target,farSun,farSun.target,new T.AmbientLight(0xffffff,.25));
   sun.position.set(0,20,0);sun.castShadow=true;sun.shadow.mapSize.set(512,512);sun.shadow.bias=-.0002;sun.shadow.normalBias=.001;
   Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.1,far:50});sun.shadow.camera.updateProjectionMatrix();
   configureDistantSun(farSun,sun,35,1,1024);
   const planeGeo=new T.PlaneGeometry(60,20);planeGeo.rotateX(-Math.PI/2);
   const pm=new T.MeshStandardMaterial({color:0xaaaaaa,roughness:1}),ground=new T.Mesh(planeGeo,pm);ground.receiveShadow=true;shScene.add(ground);
   const boxGeo=new T.BoxGeometry(3,3,3),bm=new T.MeshStandardMaterial({color:0x555555}),box=new T.Mesh(boxGeo,bm);box.position.set(18,3,0);box.castShadow=true;box.visible=true;shScene.add(box);
   installSceneSunCascades(shScene);gpu.shadowMap.enabled=true;gpu.shadowMap.type=T.PCFShadowMap;
   const sc=new T.OrthographicCamera(-4,4,4,-4,.1,100);sc.position.set(18,16,6);sc.lookAt(18,0,0);
   function shadowImage(enabled){box.castShadow=enabled;gpu.shadowMap.needsUpdate=true;sun.shadow.needsUpdate=farSun.shadow.needsUpdate=true;gpu.render(shScene,sc);const data=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,data);return data}
   const without=shadowImage(false),withShadow=shadowImage(true);let darkened=0;
   for(let i=0;i<without.length;i+=4)if(without[i]-withShadow[i]>10)darkened++;
   farSun.visible=farSun.castShadow=false;const single=shadowImage(false);const energy=compare(without,single);
   planeGeo.dispose();boxGeo.dispose();pm.dispose();bm.dispose();sun.shadow.dispose();farSun.shadow.dispose();gpu.shadowMap.enabled=false;
   const cascades={darkened,energy};
   const {applyHorizonFoliageFade}=await import('/dist/horizon-foliage.mjs');
   const leafScene=new T.Scene(),leafGeo=new T.PlaneGeometry(3,3);
   const count=leafGeo.attributes.position.count,attr=(name,values,n)=>leafGeo.setAttribute(name,new T.Float32BufferAttribute(Array.from({length:count},()=>values).flat(),n));
   leafGeo.setAttribute('horizonLowPosition',leafGeo.attributes.position.clone());attr('horizonRank',[2],1);attr('horizonTreeCenter',[0,0,0],3);attr('horizonBands',[0,0,20,80],4);
   const fadeUniforms={horizonViewer:{value:new T.Vector3()},horizonFactor:{value:1}};
   const leafMat=new T.MeshStandardMaterial({color:0xffffff,map:tex,alphaTest:.26,side:T.DoubleSide}),leafDepth=new T.MeshDepthMaterial({map:tex,alphaTest:.26,side:T.DoubleSide,depthPacking:T.RGBADepthPacking});
   applyHorizonFoliageFade(leafMat,fadeUniforms);applyHorizonFoliageFade(leafDepth,fadeUniforms);
   const leaf=new T.Mesh(leafGeo,leafMat);leaf.customDepthMaterial=leafDepth;leaf.castShadow=true;leafScene.add(leaf,new T.AmbientLight(0xffffff,2));
   const lc=new T.OrthographicCamera(-2,2,2,-2,.1,20);lc.position.set(0,0,5);lc.lookAt(0,0,0);
   function leafPixels(distance){fadeUniforms.horizonViewer.value.set(distance,0,0);gpu.render(leafScene,lc);const pixels=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,pixels);let lit=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]+pixels[i+1]+pixels[i+2]>15)lit++;return lit;}
   const foliageFade={near:leafPixels(0),far:leafPixels(200)};
   leaf.material=leafDepth;gpu.render(leafScene,lc);
   leafGeo.dispose();leafMat.dispose();leafDepth.dispose();
   // Real WebGL2 test of whole-crown cutouts from several angles.
   const {canopyImpostorGeometry,canopyMaterial}=await import('/dist/canopy-impostor.mjs');
   const canopyMetrics=[];
   for(const species of ['oak','fir']){
    const config={key:species,foliageColor:'#567c44'},geo=canopyImpostorGeometry(T,[{x:0,y:0,z:2,rx:1.5,ry:1.4,rz:1.4}],config),material=canopyMaterial(T,config),cs=new T.Scene(),m=new T.Mesh(geo,material);
    cs.add(m,new T.AmbientLight(0xffffff,2));const cam=new T.OrthographicCamera(-2.5,2.5,2.5,-2.5,.1,30),angles=[];
    // Horizontal and elevated flight-camera views: no edge-on paper crown.
    for(const [angle,elevation] of [[0,0],[Math.PI/4,0],[Math.PI/2,0],[Math.PI/4,Math.PI/4],[0,Math.PI/2-.08]]){
     cam.position.set(Math.sin(angle)*8*Math.cos(elevation),2+8*Math.sin(elevation),Math.cos(angle)*8*Math.cos(elevation));cam.lookAt(0,2,0);gpu.render(cs,cam);
     const pixels=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,pixels);
     let visible=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]+pixels[i+1]+pixels[i+2]>15)visible++;
     angles.push(visible);
    }
    canopyMetrics.push({species,angles});geo.dispose();material.dispose();
   }
   // Test the actual photographic dirt at a grazing angle, using the
   // horizon's far clip and the same local instancing as the renderer.
   const dirt=await new T.TextureLoader().loadAsync('/dist/assets/materials/dirt.jpg');
   dirt.wrapS=dirt.wrapT=T.RepeatWrapping;dirt.colorSpace=T.SRGBColorSpace;dirt.minFilter=T.LinearMipmapLinearFilter;dirt.magFilter=T.LinearFilter;dirt.anisotropy=Math.max(1,Math.min(8,gpu.capabilities.getMaxAnisotropy()));dirt.needsUpdate=true;
   lib.setQuality('fast');const obliqueScene=new T.Scene();obliqueScene.add(new T.AmbientLight(0xffffff,2));
   const og=new T.PlaneGeometry(1,1);og.rotateX(-Math.PI/2);og.setAttribute('surfaceGroundType',new T.InstancedBufferAttribute(new Float32Array(16).fill(2),1));
   const om=new T.MeshStandardMaterial({roughness:1});globalThis.Image=undefined;lib.apply(om,{kind:'grass',face:'ground',projection:'ground',terrain:true});globalThis.Image=image;
   om.map=dirt;const hook=om.onBeforeCompile;om.onBeforeCompile=function(s,r){hook.call(this,s,r);s.uniforms.brumesGroundDirt.value=dirt};
   const terrain=new T.InstancedMesh(og,om,16);terrain.frustumCulled=false;obliqueScene.add(terrain);
   const oc=new T.PerspectiveCamera(75,1,.05,3000);
   function oblique(x,z,offset,anchorOffset=0){
    terrain.position.set(x+anchorOffset,0,z+anchorOffset);
    for(let i=0;i<16;i++){dummy.position.set((i%4-1.5)*16-anchorOffset,0,(Math.floor(i/4)-1.5)*16-anchorOffset);dummy.scale.set(16,1,16);dummy.updateMatrix();terrain.setMatrixAt(i,dummy.matrix);}
    terrain.instanceMatrix.needsUpdate=true;
    oc.position.set(x+.173+offset,1.15,z+.437);oc.lookAt(x+7.123+offset,0,z-9.719);oc.updateMatrixWorld(true);
    gpu.render(obliqueScene,oc);const data=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,data);return data;
   }
   const photoMetrics=[0,.003,.021].map(offset=>({offset,...compare(oblique(100,100,offset),oblique(131100,131100,offset))}));
   lib.setQuality('detail');
   const photoSeams=[0,.003,.021].map(offset=>({offset,...compare(oblique(131100,131100,offset),oblique(131100,131100,offset,16))}));
   og.dispose();om.dispose();terrain.dispose();dirt.dispose();
   // Render the real foliage atlas at progressively smaller pixel footprints.
   // Compare the custom mip chain against uncorrected hardware downsampling.
   const {foliageTexture,FOLIAGE_ALPHA_TEST}=await import('/dist/foliage-cards.mjs');
   const atlasScene=new T.Scene(),atlasGeo=new T.PlaneGeometry(1,1),atlasCamera=new T.OrthographicCamera(-1,1,1,-1,.1,10);
   atlasCamera.position.z=3;
   const atlasMetrics=[];
   for(const key of ['oak','birch','fir','willow']){
    const map=foliageTexture(T,{key}),raw=new T.DataTexture(map.image.data,map.image.width,map.image.height,T.RGBAFormat);
    raw.colorSpace=T.SRGBColorSpace;raw.magFilter=T.LinearFilter;raw.minFilter=T.LinearMipmapLinearFilter;raw.generateMipmaps=true;raw.needsUpdate=true;
    const mat=new T.MeshBasicMaterial({map,alphaTest:FOLIAGE_ALPHA_TEST,side:T.DoubleSide}),mesh=new T.Mesh(atlasGeo,mat);atlasScene.add(mesh);
    function coverage(texture,size){
     mat.map=texture;mesh.scale.setScalar(size/128);let count=0;
     // Average four subpixel offsets to avoid a lucky pixel alignment.
     for(const shift of [[0,0],[.25,0],[0,.25],[.5,.5]]){
      mesh.position.set(shift[0]/128,shift[1]/128,0);gpu.render(atlasScene,atlasCamera);
      const data=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,data);
      for(let i=0;i<data.length;i+=4)if(data[i]+data[i+1]+data[i+2]>15)count++;
     }return count/(4*size*size);
    }
    for(const size of [32,16,8,4])atlasMetrics.push({key,size,coverage:coverage(map,size),uncorrected:coverage(raw,size)});
    atlasScene.remove(mesh);mat.dispose();raw.dispose();
   }
   atlasGeo.dispose();
   const W=await import('/dist/world.mjs'),{createHorizonLayer}=await import('/dist/horizon-lod.mjs'),{indexGroundEdits}=await import('/dist/ground-rectangles.mjs'),{createRenderRegion}=await import('/dist/render-region.mjs');
   const craterMap=W.newInfiniteMap('browser-crater','Crater');W.prepareBlocks(craterMap);const spawn=W.mapSpawn(craterMap);
   const px=spawn.x+160,pz=spawn.y;
   for(let i=0;i<8;i++)for(let j=0;j<8;j++){W.digGround(craterMap,px+i,pz+j);W.digGround(craterMap,px+i,pz+j);}
   const hs=new T.Scene();hs.background=new T.Color(0xff00ff);hs.add(new T.AmbientLight(0xffffff,2));
   const hg=new T.MeshStandardMaterial({color:0x728046,roughness:1}),hw=new T.MeshStandardMaterial({color:0x795b37,roughness:1});
   const horizonLayer=createHorizonLayer(hs,hg,hw);
   const streamingCamera=new T.PerspectiveCamera();streamingCamera.position.set(spawn.x,8,spawn.y);
   const hr=createRenderRegion(streamingCamera,craterMap);
   horizonLayer.update({map:craterMap,mode:'mj',terrainEpoch:1},hr,512,indexGroundEdits(craterMap),streamingCamera);
   // Keep the full frame below the true horizon, so any sky pixel is a leak.
   const hc=new T.PerspectiveCamera(18,1,.05,3000);hc.position.set(px+4,2.8,pz-12);hc.lookAt(px+4,-.4,pz+4);
   function skyPixels(wallsVisible){
    for(const m of horizonLayer.group.children)if(m.userData.horizonWall)m.visible=wallsVisible;
    gpu.render(hs,hc);const data=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,data);
    let n=0;for(let y=8;y<248;y++)for(let x=8;x<248;x++){const i=(y*256+x)*4;if(data[i]>220&&data[i+1]<30&&data[i+2]>220)n++;}return n;
   }
   const craterPixels={open:skyPixels(false),closed:skyPixels(true)};
   horizonLayer.dispose();hg.dispose();hw.dispose();
   // Exercise the actual volumetric sky, not a substitute noise shader.
   const {createEnvironment}=await import('/dist/environment.mjs');
   const cloudScene=new T.Scene(),cloudEnv=createEnvironment(cloudScene);
   const cloudMap=W.newInfiniteMap('cloud-browser','Clouds');
   cloudMap.environment={enabled:true,hour:12,clouds:.68,cloudHeight:42,wind:.5,quality:'balanced',weather:'clear',stars:false,moons:[]};
   const cloudCam=new T.PerspectiveCamera(20,1,.05,3000);
   const cloudFrame=()=>{gpu.render(cloudScene,cloudCam);const data=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,data);return data};
   function cloudPose(y,dy,quality,angle=.245){
    cloudMap.environment.quality=quality;cloudCam.position.set(131072.125,y,131072.375);
    cloudCam.lookAt(131072.125+12*Math.cos(angle),y+dy*12,131072.375+12*Math.sin(angle));
    cloudEnv.update(cloudMap,cloudCam,120.25);
    return cloudFrame();
   }
   const clearSky=cloudPose(4,.28,'off'),lowCloud=cloudPose(4,.28,'low'),balancedCloud=cloudPose(4,.28,'balanced'),highCloud=cloudPose(4,.28,'high');
   const stationary=compare(highCloud,cloudFrame());
   const shift=new T.Vector3(3,-2,5);
   cloudEnv.uniforms.cloudOriginCell.value.add(shift);cloudEnv.uniforms.cloudOriginFraction.value.sub(shift);
   const reanchor=compare(highCloud,cloudFrame());
   // Sample several headings: separated clouds deliberately leave clear areas.
   const cloudMetrics={low:compare(clearSky,lowCloud),balanced:compare(clearSky,balancedCloud),high:compare(clearSky,highCloud),stationary,reanchor,above:{mean:0,large:0}};
   for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
    const clear=cloudPose(4,.55,'off',angle);
    for(const quality of ['low','balanced','high']){
     const m=compare(clear,cloudPose(4,.55,quality,angle));if(m.mean>cloudMetrics[quality].mean)cloudMetrics[quality]=m;
    }
    const aboveClear=cloudPose(110,-.55,'off',angle),aboveCloud=cloudPose(110,-.55,'balanced',angle),m=compare(aboveClear,aboveCloud);
    if(m.mean>cloudMetrics.above.mean)cloudMetrics.above=m;
   }
   const {applyWeatherPreset}=await import('/dist/weather-presets.mjs');
   applyWeatherPreset(cloudMap.environment,'sunny');cloudMap.environment.quality='balanced';cloudEnv.update(cloudMap,cloudCam,120.25);const sunnyFrame=cloudFrame();
   applyWeatherPreset(cloudMap.environment,'storm');cloudEnv.update(cloudMap,cloudCam,120.25);const stormFrame=cloudFrame();const stormVisible=cloudEnv.weather.visible;
   applyWeatherPreset(cloudMap.environment,'blizzard');cloudEnv.update(cloudMap,cloudCam,120.25);const snowVisible=cloudEnv.weather.visible&&cloudEnv.weather.material.uniforms.snow.value===1;
   applyWeatherPreset(cloudMap.environment,'fog');cloudEnv.update(cloudMap,cloudCam,120.25);const fogFrame=cloudFrame(),fogDensity=cloudScene.fog.density;
   const presetMetrics={storm:compare(sunnyFrame,stormFrame),fog:compare(sunnyFrame,fogFrame),stormVisible,snowVisible,fogDensity};
   applyWeatherPreset(cloudMap.environment,'sunny');cloudEnv.update(cloudMap,cloudCam,120.25);presetMetrics.fogCleared=cloudScene.fog===null&&!cloudEnv.weather.visible;
   cloudEnv.dispose();
   // Real generated LOD, including coast and sand shader, at large coords.
   let generationMetrics;
   {
    const {createTerrainGenerator}=await import('/dist/terrain-generator.mjs');
    const {createNaturalOceanMaterial}=await import('/dist/natural-water.mjs');
    const gm=W.newInfiniteMap('generated-gpu','Generated');W.prepareBlocks(gm);const s=W.mapSpawn(gm);
    gm.terrainGenerator=createTerrainGenerator({version:1,seed:'webgl-coast',preset:'archipelago',scale:96,ocean:72,relief:70},s.x,s.y);
    const gs=new T.Scene();gs.background=new T.Color(0xff00ff);gs.add(new T.AmbientLight(0xffffff,2));
    const fm=new T.MeshStandardMaterial({roughness:1}),wm=new T.MeshStandardMaterial({color:'#795b37'}),water=createNaturalOceanMaterial({value:4});
    globalThis.Image=undefined;lib.apply(fm,{kind:'grass',face:'ground',projection:'ground',terrain:true,farTexture:true});globalThis.Image=image;fm.map=tex;
    const genLayer=createHorizonLayer(gs,fm,wm,water);
    const gc=new T.PerspectiveCamera();gc.position.set(s.x,12,s.y);
    const gr=createRenderRegion(gc,gm);genLayer.update({map:gm,mode:'mj',terrainEpoch:1},gr,256,indexGroundEdits(gm),gc);
    const ground=genLayer.group.children.find(m=>m.userData.horizonGround),heights=new Set(),matrix=new T.Matrix4();
    for(let i=0;i<ground.count;i++){ground.getMatrixAt(i,matrix);heights.add(matrix.elements[13]);}
    const cam=new T.PerspectiveCamera(35,1,.05,2000);cam.position.set(s.x+140,75,s.y+80);cam.lookAt(s.x+140,0,s.y+120);
    gpu.render(gs,cam);const pixels=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,pixels);
    let colored=0;for(let i=0;i<pixels.length;i+=4)if(!(pixels[i]>220&&pixels[i+1]<30&&pixels[i+2]>220))colored++;
    generationMetrics={oceanDepth:genLayer.group.children.find(m=>m.userData.naturalWater)?.geometry.attributes.oceanDepth?.count||0,heights:heights.size,smooth:genLayer.stats().horizonSmoothTriangles,seams:genLayer.stats().horizonSeamTriangles,water:genLayer.group.children.some(m=>m.userData.naturalWater),walls:genLayer.stats().horizonWalls,colored};
    genLayer.dispose();fm.dispose();wm.dispose();water.dispose();
   }
   // A fixed, isolated water scene verifies that the live uniform actually
   // changes reflected pixels, without compiling a new program per setting.
   const reflectionMetrics=await (async()=>{
    const {createNaturalOceanMaterial,naturalWaterMesh}=await import('/dist/natural-water.mjs');
    const {waterReflectionStrength}=await import('/dist/render-detail.mjs');
    const water=createNaturalOceanMaterial({value:4}),ws=new T.Scene();
    ws.background=new T.Color(0x000000);ws.add(new T.AmbientLight(0xffffff,.1));
    const u=water.userData.oceanUniforms;u.oceanZenith.value.set(0xffffff);u.oceanHorizon.value.set(0xffffff);
    const mesh=naturalWaterMesh([{x:-32,y:-32,w:64,d:64,height:-4,water:0}],0,0,water);ws.add(mesh);
    const wc=new T.PerspectiveCamera(40,1,.1,100);wc.position.set(0,3,12);wc.lookAt(0,0,0);
    const levels=['0','25','50','75','100','150','200'],brightness=[],programs=[];
    gpu.setRenderTarget(target);
    for(const level of levels){
     u.oceanReflection.value=waterReflectionStrength(level);gpu.render(ws,wc);
     const px=new Uint8Array(8*8*4);gpu.readRenderTargetPixels(target,124,124,8,8,px);
     let sum=0;for(let i=0;i<px.length;i+=4)sum+=px[i]+px[i+1]+px[i+2];
     brightness.push(sum);programs.push(gpu.info.programs.length);
    }
    mesh.geometry.dispose();water.dispose();return {levels,brightness,programs};
   })();
   const ssrMetrics=await (async()=>{
    const {createNaturalOceanMaterial,naturalWaterMesh}=await import('/dist/natural-water.mjs');
    const {createScreenWaterPass}=await import('/dist/water-screen-reflection.mjs');
    const water=createNaturalOceanMaterial({value:4}),pass=createScreenWaterPass(water),world=new T.Scene(),group=new T.Group();
    world.background=new T.Color(0x38556b);world.add(group,new T.AmbientLight(0xffffff,.8));
    const surface=naturalWaterMesh([{x:-5,y:-6,w:10,d:12,height:-3,water:0}],0,0,water);group.add(surface);
    const geo=new T.BoxGeometry(3,3,1),redMat=new T.MeshBasicMaterial({color:0xff1111}),red=new T.Mesh(geo,redMat);red.position.set(0,1.5,-3);world.add(red);
    const wc=new T.PerspectiveCamera(45,1,.1,100);wc.position.set(0,4,10);wc.lookAt(0,1,0);
    let geometryRenders=0;red.onBeforeRender=()=>geometryRenders++;
    gpu.setRenderTarget(target);water.userData.oceanUniforms.oceanReflection.value=2;
    const opts={mode:'extreme',method:'ssr-ray',sharpness:'crisp',waterGroups:[group]};
    pass.render(gpu,world,wc,{...opts,mode:'off'});
    const plain=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,plain);
    geometryRenders=0;
    const enabled=pass.render(gpu,world,wc,opts),stats=pass.stats();
    const reflected=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,reflected);
    let newRed=0,oldRed=0;
    for(let i=0;i<plain.length;i+=4){const was=plain[i]>plain[i+1]*1.8&&plain[i]>80,now=reflected[i]>reflected[i+1]*1.8&&reflected[i]>80;if(now&&!was)newRed++;if(now&&was)oldRed++;}
    const restored=gpu.getRenderTarget()===target&&water.userData.oceanUniforms.oceanSSRMask.value===0;
    const drawCount=geometryRenders;
    // Distinctive visible geometry must reappear in water without a
    // second submission. A hidden or off-screen object must not appear.
    geometryRenders=0;
    const hiddenGeo=new T.BoxGeometry(2,2,2),greenMat=new T.MeshBasicMaterial({color:0x00ff00}),hidden=new T.Mesh(hiddenGeo,greenMat);hidden.position.set(100,1.5,0);world.add(hidden);
    const ssprEnabled=pass.render(gpu,world,wc,{...opts,method:'sspr'}),ssprStats=pass.stats(),ssprDraws=geometryRenders;
    const projected=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(target,0,0,256,256,projected);
    let projectedRed=0,projectedGreen=0,retainedRed=0;
    for(let i=0;i<plain.length;i+=4){const was=plain[i]>plain[i+1]*1.8&&plain[i]>80,now=projected[i]>projected[i+1]*1.8&&projected[i]>80;if(now&&!was)projectedRed++;if(now&&was)retainedRed++;if(projected[i+1]>projected[i]*1.8&&projected[i+1]>projected[i+2]*1.8&&projected[i+1]>100)projectedGreen++;}
    const balanced=pass.render(gpu,world,wc,{...opts,mode:'balanced',method:'sspr'}),balancedStats=pass.stats();
    const restoredSSPR=gpu.getRenderTarget()===target&&water.userData.oceanUniforms.oceanSSRMask.value===0;
    pass.dispose();water.dispose();surface.geometry.dispose();geo.dispose();redMat.dispose();hiddenGeo.dispose();greenMat.dispose();
    return {enabled,stats,newRed,oldRed,restored,drawCount,difference:compare(plain,reflected),ssprEnabled,ssprStats,ssprDraws,projectedRed,projectedGreen,retainedRed,balanced,balancedStats,restoredSSPR};
   })();
   // Match the real game renderer: alpha:false constructor option (Three
   // can still request an alpha channel internally), default framebuffer, requested
   // MSAA, ACES, large streamed-world origin, short near and long far plane.
   // A small .1/100 offscreen fixture alone cannot cover this configuration.
   // Verify actual framebuffer alpha coverage on an editable water source.
   const sourceCoverage=await (async()=>{
    const {createNaturalOceanMaterial,registerWaterSurfaces,configureNaturalWaterRendering}=await import('/dist/natural-water.mjs');
    const {liquidMeshData}=await import('/dist/liquid-flow.mjs');
    const water=createNaturalOceanMaterial(),world=new T.Scene();
    world.background=new T.Color('#202020');world.add(new T.AmbientLight(0xffffff,1));
    const batch=liquidMeshData({cells:[{x:0,y:0,z:0,h:1,renderH:.88,kind:'water',source:true}],irregular:[]})[0];
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(batch.positions,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(batch.normals,3));
    geo.setAttribute('oceanDepth',new T.Float32BufferAttribute(batch.oceanDepth,1));
    world.add(registerWaterSurfaces(new T.Mesh(geo,water)));
    configureNaturalWaterRendering(water,'capture');
    water.userData.oceanUniforms.oceanSSRMask.value=1;
    water.userData.oceanUniforms.oceanSSRPlanes.value.set(.88,-100);
    const cam=new T.PerspectiveCamera(45,1,.1,30),coverageTarget=new T.WebGLRenderTarget(256,256,{type:T.UnsignedByteType,format:T.RGBAFormat,samples:0});
    const count=(height)=>{
     cam.position.set(2.2,height,2.2);cam.lookAt(.5,.44,.5);
     gpu.setRenderTarget(coverageTarget);gpu.render(world,cam);
     const data=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(coverageTarget,0,0,256,256,data);
     let top=0,nonreflect=0;
     for(let i=3;i<data.length;i+=4){if(Math.abs(data[i]-16)<=2)top++;if(Math.abs(data[i]-112)<=2)nonreflect++;}
     return {top,nonreflect};
    };
    const above=count(2.4),below=count(-1.6);
    gpu.setRenderTarget(target);coverageTarget.dispose();geo.dispose();water.dispose();return {above,below};
   })();
   // A flush solid top must never be painted by the natural reservoir.
   const waterlineCoverage=await (async()=>{
    const {createNaturalOceanMaterial,naturalWaterMesh,configureNaturalWaterRendering}=await import('/dist/natural-water.mjs');
    const {clipNaturalWaterRects}=await import('/dist/natural-water-occupancy.mjs');
    const {createScreenWaterPass}=await import('/dist/water-screen-reflection.mjs');
    const water=createNaturalOceanMaterial(),pass=createScreenWaterPass(water),world=new T.Scene(),group=new T.Group();
    world.background=new T.Color(0x303030);world.add(group,new T.AmbientLight(0xffffff,1));
    const rects=[{x:-4,y:-4,w:8,d:8,height:-2,water:0}];
    const holes=new Map([[-1,[{x:-1,level:0},{x:0,level:0}]],[0,[{x:-1,level:0},{x:0,level:0}]]]);
    const open=naturalWaterMesh(rects,0,0,water),cut=naturalWaterMesh(clipNaturalWaterRects(rects,{rows:holes}),0,0,water);
    const geo=new T.BoxGeometry(2,1,2),mat=new T.MeshBasicMaterial({color:0xff0000}),solid=new T.Mesh(geo,mat);
    solid.position.set(0,-.5,0);world.add(solid);group.add(open);
    const cam=new T.PerspectiveCamera(45,1,.05,3000);cam.position.set(0,5,6);cam.lookAt(0,0,0);cam.updateMatrixWorld(true);
    const rt=new T.WebGLRenderTarget(256,256,{type:T.UnsignedByteType,format:T.RGBAFormat,samples:0});
    const pixels=()=>{const px=new Uint8Array(16*16*4);gpu.readRenderTargetPixels(rt,120,120,16,16,px);return px;};
    configureNaturalWaterRendering(water,'capture');water.userData.oceanUniforms.oceanSSRMask.value=1;water.userData.oceanUniforms.oceanSSRPlanes.value.set(.002,-100);
    gpu.setRenderTarget(rt);gpu.render(world,cam);
    const before=pixels().filter((v,i)=>i%4===3&&Math.abs(v-16)<=2).length;
    water.userData.oceanUniforms.oceanSSRMask.value=0;group.remove(open);group.add(cut);
    const render=method=>{gpu.setRenderTarget(rt);pass.render(gpu,world,cam,{mode:method==='off'?'off':'extreme',method,waterGroups:[group]});const px=pixels();let red=0;for(let i=0;i<px.length;i+=4)if(px[i]>100&&px[i]>px[i+1]*1.8&&px[i]>px[i+2]*1.8)red++;return red;};
    const modes=['off','ssr-ray','sspr','planar'].map(method=>({method,red:render(method)}));
    gpu.setRenderTarget(target);rt.dispose();open.geometry.dispose();cut.geometry.dispose();geo.dispose();mat.dispose();pass.dispose();water.dispose();return {before,modes};
   })();
   // Effects disabled: the same source shell must look identical when
   // submitted before or after a lower water surface. Old alpha blending
   // was dependent on mesh order, even with no reflection passes.
   const plainWaterOrder=await (async()=>{
    const {createNaturalOceanMaterial,naturalWaterMesh,registerWaterSurfaces,configureNaturalWaterRendering}=await import('/dist/natural-water.mjs');
    const {liquidMeshData}=await import('/dist/liquid-flow.mjs');
    const {createScreenWaterPass}=await import('/dist/water-screen-reflection.mjs');
    const water=createNaturalOceanMaterial(),pass=createScreenWaterPass(water),world=new T.Scene(),group=new T.Group();
    world.background=new T.Color('#436027');world.add(group,new T.AmbientLight(0xffffff,1.3));
    const batch=liquidMeshData({cells:[{x:0,y:0,z:0,h:1,renderH:.88,kind:'water',source:true}],irregular:[]})[0];
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(batch.positions,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(batch.normals,3));
    geometry.setAttribute('oceanDepth',new T.Float32BufferAttribute(batch.oceanDepth,1));
    const source=registerWaterSurfaces(new T.Mesh(geometry,water));
    const lower=naturalWaterMesh([{x:-3,y:-3,w:7,d:7,height:-2,water:-.5}],0,0,water);group.add(source,lower);
    const groundGeo=new T.PlaneGeometry(20,20),groundMat=new T.MeshBasicMaterial({color:0x65833c}),ground=new T.Mesh(groundGeo,groundMat);
    ground.rotation.x=-Math.PI/2;ground.position.y=-2;world.add(ground);
    const cam=new T.PerspectiveCamera(45,1,.05,100);cam.position.set(2,4,3);cam.lookAt(.5,0,.5);
    const rt=new T.WebGLRenderTarget(256,256,{type:T.UnsignedByteType,format:T.RGBAFormat,samples:0});
    let draws=0;ground.onBeforeRender=()=>draws++;
    function render(reverse,legacy=false,zeroIntensity=false){
     source.renderOrder=reverse?41:40;lower.renderOrder=reverse?40:41;
     gpu.setRenderTarget(rt);draws=0;
     if(legacy){configureNaturalWaterRendering(water,'blend');gpu.render(world,cam);}
     else{water.userData.oceanUniforms.oceanReflection.value=zeroIntensity?0:1;pass.render(gpu,world,cam,{mode:zeroIntensity?'extreme':'off',method:'planar',waterGroups:[group]});}
     const px=new Uint8Array(256*256*4);gpu.readRenderTargetPixels(rt,0,0,256,256,px);
     return {px,stats:pass.stats(),draws};
    }
    const diff=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(Math.max(...[0,1,2].map(j=>Math.abs(a[i+j]-b[i+j])))>2)n++;return n;};
    const oldA=render(false,true),oldB=render(true,true),a=render(false),b=render(true),zero=render(false,false,true);
    const result={legacyDifferent:diff(oldA.px,oldB.px),different:diff(a.px,b.px),stats:a.stats,draws:a.draws,zeroStats:zero.stats,zeroDraws:zero.draws,error:gpu.getContext().getError()};
    gpu.setRenderTarget(target);rt.dispose();geometry.dispose();lower.geometry.dispose();groundGeo.dispose();groundMat.dispose();pass.dispose();water.dispose();return result;
   })();
   // Foreground translucent VFX must survive the late water capture, while
   // water and opaque terrain continue to occlude fragments behind them.
   const throwWater=await (async()=>{
    const {createNaturalOceanMaterial,naturalWaterMesh}=await import('/dist/natural-water.mjs');
    const {createScreenWaterPass}=await import('/dist/water-screen-reflection.mjs');
    const water=createNaturalOceanMaterial(),pass=createScreenWaterPass(water),world=new T.Scene(),waterGroup=new T.Group(),effects=new T.Group(),nested=new T.Group();
    world.background=new T.Color(0x224466);world.add(waterGroup,effects,new T.AmbientLight(0xffffff,1));effects.add(nested);
    const surface=naturalWaterMesh([{x:-3,y:-3,w:6,d:6,height:-3,water:0}],0,0,water);waterGroup.add(surface);
    const geo=new T.PlaneGeometry(1,1),mat=new T.MeshBasicMaterial({color:0xff2200,transparent:true,opacity:.85,depthTest:true,depthWrite:false}),wallMat=new T.MeshBasicMaterial({color:0x2266dd});
    const plane=(material,x,y)=>{const m=new T.Mesh(geo,material);m.rotation.x=-Math.PI/2;m.position.set(x,y,0);return m;};
    const front=plane(mat,-1,1),back=plane(mat,1,-1),wall=plane(wallMat,-1,2);nested.add(front,back);world.add(wall);wall.visible=false;
    const cam=new T.OrthographicCamera(-3,3,3,-3,.1,20);cam.position.set(0,8,0);cam.up.set(0,0,-1);cam.lookAt(0,0,0);cam.updateMatrixWorld();
    const order=[];surface.onBeforeRender=()=>order.push('water');front.onBeforeRender=()=>order.push('front');back.onBeforeRender=()=>order.push('back');
    const sample=x=>{const p=new T.Vector3(x,0,0).project(cam),px=new Uint8Array(4);gpu.readRenderTargetPixels(target,Math.floor((p.x*.5+.5)*256),Math.floor((p.y*.5+.5)*256),1,1,px);return Array.from(px);};
    const draw=()=>{order.length=0;gpu.setRenderTarget(target);pass.render(gpu,world,cam,{mode:'off',waterGroups:[waterGroup],foregroundEffects:[effects]});return {front:sample(-1),back:sample(1),order:[...order],copies:pass.stats().waterTransmissionCopies};};
    const delta=(a,b)=>a.slice(0,3).reduce((n,v,i)=>n+Math.abs(v-b[i]),0);
    front.visible=back.visible=false;const baseline=draw();
    front.visible=back.visible=true;const visible=draw();
    wall.visible=true;front.visible=false;const wallBefore=draw();front.visible=true;const wallAfter=draw();
    const result={foreground:delta(visible.front,baseline.front),submerged:delta(visible.back,baseline.back),occluded:delta(wallAfter.front,wallBefore.front),order:visible.order,copies:visible.copies,restored:effects.renderOrder===0&&nested.renderOrder===0};
    pass.dispose();water.dispose();surface.geometry.dispose();geo.dispose();mat.dispose();wallMat.dispose();
    if(result.copies!==1||result.foreground<30||result.submerged>3||result.occluded>3||result.order.indexOf('water')<0||result.order.indexOf('front')<=result.order.indexOf('water')||result.order.indexOf('back')<=result.order.indexOf('water')||!result.restored)throw Error('Water/impact depth regression: '+JSON.stringify(result));
    return result;
   })();
   const productionWater=await (async()=>{
    const {createNaturalOceanMaterial,naturalWaterMesh}=await import('/dist/natural-water.mjs');
    const {createScreenWaterPass}=await import('/dist/water-screen-reflection.mjs');
    const production=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
    production.setSize(640,320);production.outputColorSpace=T.SRGBColorSpace;production.toneMapping=T.ACESFilmicToneMapping;
    const origin=131072,world=new T.Scene(),group=new T.Group(),water=createNaturalOceanMaterial({value:4}),pass=createScreenWaterPass(water);
    world.background=new T.Color('#a4bac7');world.add(group,new T.HemisphereLight('#ffffff','#777777',1.2));
    const surface=naturalWaterMesh([{x:origin-120,y:origin-180,w:240,d:300,height:-5,water:0}],origin,origin,water);
    group.add(surface);const geo=new T.BoxGeometry(45,45,8),mat=new T.MeshBasicMaterial({color:0xff0808}),landmark=new T.Mesh(geo,mat);landmark.position.set(origin,22.5,origin-60);world.add(landmark);
    const wc=new T.PerspectiveCamera(75,2,.05,3000);wc.position.set(origin,24,origin+90);wc.lookAt(origin,6,origin-60);wc.updateMatrixWorld(true);
    const gl=production.getContext(),read=()=>{const data=new Uint8Array(640*320*4);gl.readPixels(0,0,640,320,gl.RGBA,gl.UNSIGNED_BYTE,data);return data};
    water.userData.oceanUniforms.oceanReflection.value=2;
    const opts={mode:'mirror',method:'sspr',sharpness:'crisp',waterGroups:[group]};
    pass.render(production,world,wc,{...opts,mode:'off'});const plain=read();
    let draws=0;landmark.onBeforeRender=()=>draws++;
    const active=pass.render(production,world,wc,opts),stats=pass.stats(),reflected=read();
    let newRed=0,oldRed=0;for(let i=0;i<plain.length;i+=4){const a=plain[i]>plain[i+1]*1.6&&plain[i]>80,b=reflected[i]>reflected[i+1]*1.6&&reflected[i]>80;if(b&&!a)newRed++;if(a&&b)oldRed++;}
    const result={active,stats,newRed,oldRed,draws,error:gl.getError(),alpha:gl.getContextAttributes().alpha};
    // V5 rivers and lakes are generated at +6, not sea level. Recreate
    // the exact same view translated vertically to make the regression
    // quantitative. Both screen-space methods must still show the landmark.
    const raised=naturalWaterMesh([{x:origin-120,y:origin-180,w:240,d:300,height:1,water:6}],origin,origin,water);
    group.remove(surface);group.add(raised);landmark.position.y+=6;wc.position.y+=6;wc.updateMatrixWorld(true);
    pass.render(production,world,wc,{...opts,mode:'off'});const raisedPlain=read();
    const countRed=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(!(a[i]>a[i+1]*1.6&&a[i]>80)&&b[i]>b[i+1]*1.6&&b[i]>80)n++;return n};
    draws=0;const riverActive=pass.render(production,world,wc,opts),riverStats=pass.stats(),riverDraws=draws,riverRed=countRed(raisedPlain,read());
    draws=0;const riverSSR=pass.render(production,world,wc,{...opts,method:'ssr-ray'}),riverSSRStats=pass.stats(),riverSSRDraws=draws,riverSSRRed=countRed(raisedPlain,read());
    // Adjacent sea and inland surfaces in one streamed mesh share one
    // bounded pixel budget. Neither can be replaced by the other's image.
    group.remove(raised);
    const mixed=naturalWaterMesh([{x:origin-120,y:origin-180,w:120,d:300,height:-5,water:0},{x:origin,y:origin-180,w:120,d:300,height:1,water:6}],origin,origin,water);group.add(mixed);
    pass.render(production,world,wc,{...opts,mode:'off'});const mixedPlain=read();
    draws=0;const mixedActive=pass.render(production,world,wc,opts),mixedStats=pass.stats(),mixedDraws=draws,mixedPixels=read();
    let mixedLeft=0,mixedRight=0;for(let i=0;i<mixedPlain.length;i+=4)if(!(mixedPlain[i]>mixedPlain[i+1]*1.6&&mixedPlain[i]>80)&&mixedPixels[i]>mixedPixels[i+1]*1.6&&mixedPixels[i]>80){if(i/4%640<320)mixedLeft++;else mixedRight++;}
    // A player-built reservoir is not constrained to either generator level.
    group.remove(mixed);const elevated=naturalWaterMesh([{x:origin-120,y:origin-180,w:240,d:300,height:7,water:12}],origin,origin,water);group.add(elevated);
    landmark.position.y+=6;wc.position.y+=6;wc.updateMatrixWorld(true);
    pass.render(production,world,wc,{...opts,mode:'off'});const elevatedPlain=read();
    draws=0;const elevatedActive=pass.render(production,world,wc,opts),elevatedStats=pass.stats(),elevatedDraws=draws,elevatedRed=countRed(elevatedPlain,read());
    group.remove(elevated);
    const distant=naturalWaterMesh([{x:origin-960,y:origin-1440,w:1920,d:2400,height:-5,water:0}],origin,origin,water);
    group.add(distant);landmark.scale.setScalar(8);landmark.position.set(origin,180,origin-480);
    wc.position.set(origin,192,origin+720);wc.lookAt(origin,48,origin-480);wc.updateMatrixWorld(true);
    pass.render(production,world,wc,{...opts,mode:'off'});const farPlain=read();
    draws=0;const farActive=pass.render(production,world,wc,opts),farDraws=draws,farRed=countRed(farPlain,read());
    const farStats=pass.stats();
    // Immersion and surface transmission use the main image even with
    // reflections switched off. A visible object behind water must retain
    // color contrast and the landscape must still be submitted only once.
    group.remove(distant);
    const shallow=naturalWaterMesh([{x:origin-20,y:origin-20,w:40,d:40,height:-2,water:0}],origin,origin,water,[],[],()=>1.5);group.add(shallow);
    landmark.scale.setScalar(.04);landmark.position.set(origin,-1,origin-3);
    wc.position.set(origin,4,origin+3);wc.lookAt(origin,-1,origin-3);wc.updateMatrixWorld(true);
    water.userData.oceanUniforms.oceanReflection.value=.25;
    draws=0;const transmitted=pass.render(production,world,wc,{...opts,mode:'balanced',method:'ssr-ray'}),transmissionStats=pass.stats(),transmissionDraws=draws;
    const through=read();let throughRed=0;for(let i=0;i<through.length;i+=4)if(through[i]>through[i+1]*1.3&&through[i]>through[i+2]*1.1&&through[i]>45)throughRed++;
    wc.position.set(origin,-.4,origin+3);wc.lookAt(origin,-1,origin-3);wc.updateMatrixWorld(true);
    draws=0;const immersed=pass.render(production,world,wc,{...opts,mode:'off',medium:{kind:'water',density:.17,color:'#3e7582',surface:.002,bottom:-5,bounds:[-80,-80,80,80]}}),immersionStats=pass.stats(),immersionDraws=draws;
    Object.assign(result,{riverActive,riverStats,riverDraws,riverRed,riverSSR,riverSSRStats,riverSSRDraws,riverSSRRed,mixedActive,mixedStats,mixedDraws,mixedLeft,mixedRight,elevatedActive,elevatedStats,elevatedDraws,elevatedRed,farActive,farDraws,farRed,farStats,transmitted,transmissionStats,transmissionDraws,throughRed,immersed,immersionStats,immersionDraws,finalError:gl.getError()});
    // Both objects are completely outside the main camera at steep
    // downward pitch. Screen-space techniques cannot see them; planar
    // reflection must capture them at two different azimuths.
    group.remove(shallow);group.add(surface);
    water.userData.oceanUniforms.oceanReflection.value=2;
    const offscreen=[];
    for(const yaw of [0,Math.PI/2]){
     const dx=Math.sin(yaw),dz=-Math.cos(yaw);
     wc.position.set(origin,8,origin);wc.lookAt(origin+dx*4,0,origin+dz*4);wc.updateMatrixWorld(true);
     landmark.scale.set(.12,.12,.55);landmark.position.set(origin+dx*10,12,origin+dz*10);
     draws=0;pass.render(production,world,wc,{...opts,mode:'off'});const noMirror=read(),directDraws=draws;
     let directRed=0;for(let i=0;i<noMirror.length;i+=4)if(noMirror[i]>noMirror[i+1]*1.6&&noMirror[i]>80)directRed++;
     pass.render(production,world,wc,{...opts,method:'ssr-ray'});const ssrRed=countRed(noMirror,read());
     draws=0;const mirrorActive=pass.render(production,world,wc,{...opts,method:'planar'}),mirrorStats=pass.stats(),mirrorRed=countRed(noMirror,read()),mirrorDraws=draws;
     offscreen.push({yaw,directDraws,directRed,ssrRed,mirrorActive,mirrorStats,mirrorRed,mirrorDraws,error:gl.getError()});
    }
    result.offscreen=offscreen;
    shallow.geometry.dispose();distant.geometry.dispose();
    elevated.geometry.dispose();
    pass.dispose();surface.geometry.dispose();raised.geometry.dispose();mixed.geometry.dispose();water.dispose();geo.dispose();mat.dispose();production.dispose();
    return result;
   })();
   const workerPlan=await new Promise((resolve,reject)=>{
    const w=new Worker('/dist/horizon-worker.mjs',{type:'module'}),map=W.newInfiniteMap('worker-plan','Worker');W.prepareBlocks(map);
    const {x,y}=W.mapSpawn(map);map.terrainGenerator={version:1,preset:'continents',seed:'worker',scale:96,ocean:45,relief:65,roughness:45,lakes:30,originX:x,originY:y,offsetX:0,offsetY:0};
    w.onmessage=({data})=>{w.terminate();if(data.error)reject(Error(data.error));else resolve(Array.isArray(data.plan.rects)&&data.plan.rects.length>0&&data.plan.walls.length>0&&!data.plan.smooth)};
    w.onerror=e=>{w.terminate();reject(Error(e.message))};w.postMessage({id:1,map,region:{origin:{x,y},chunks:[Math.floor(x/16)+','+Math.floor(y/16)]},radius:128,quality:'1'});
   });
   const glError=gpu.getContext().getError();gpu.setRenderTarget(null);target.dispose();mat.dispose();tex.dispose();lib.dispose();gpu.dispose();
   return {repeated,seams,walls,cascades,foliageFade,canopyMetrics,forestClusterMetrics,blockMergeMetrics,terrainMergeMetrics,terrainOcclusionMetrics,photoMetrics,photoSeams,atlasMetrics,craterPixels,cloudMetrics,presetMetrics,generationMetrics,reflectionMetrics,ssrMetrics,sourceCoverage,waterlineCoverage,plainWaterOrder,throwWater,productionWater,workerPlan,glError};
  });
  assert.equal(metrics.glError,0,JSON.stringify(errors));assert.equal(metrics.workerPlan,true);
  for(const a of [...metrics.repeated,...metrics.seams]){assert(a.mean<2.5&&a.large<.025,JSON.stringify(a));}
  for(const w of metrics.walls)assert(w.lit>60000&&w.mean<2.5&&w.large<.025,JSON.stringify(w));
  assert(metrics.cascades.darkened>50,JSON.stringify(metrics.cascades));assert(metrics.cascades.energy.mean<1,JSON.stringify(metrics.cascades));
  assert(metrics.foliageFade.near>10000&&metrics.foliageFade.far===0,JSON.stringify(metrics.foliageFade));
  for(const b of metrics.blockMergeMetrics){
   assert.equal(b.classic,512);assert.equal(b.greedy,12);assert.equal(b.classicCalls,b.greedyCalls);
   assert(b.lit>10000&&b.parity.mean<.5&&b.parity.large<.005,JSON.stringify(b));
  }
  console.log('PASS: real WebGL2 greedy voxel faces and world texture parity',JSON.stringify(metrics.blockMergeMetrics));
  const tm=metrics.terrainMergeMetrics,to=metrics.terrainOcclusionMetrics;
  assert.equal(tm.classic,384);assert.equal(tm.greedy,4);assert.equal(tm.classicCalls,tm.greedyCalls);
  assert(tm.parity.mean<.5&&tm.parity.large<.005,JSON.stringify(tm));
  assert.equal(tm.wireTriangles,tm.greedy);assert.equal(tm.wireParity.mean,0);assert.equal(tm.wireParity.large,0);
  assert.equal(to.culled,1);assert(to.optimized<to.classic&&to.optimizedCalls===to.classicCalls-1);assert.equal(to.parity.mean,0);assert.equal(to.parity.large,0);
  console.log('PASS: real WebGL2 terrain merge and conservative occlusion pixel parity',JSON.stringify({merge:tm,occlusion:to}));
  const fc=metrics.forestClusterMetrics;
  assert.equal(fc.classic.count,24);assert.equal(fc.clusters.count,24);assert.equal(fc.adaptive.count,24);
  assert.equal(fc.classic.resident,fc.clusters.resident);
  assert(fc.lit>50&&fc.parity.mean<.25&&fc.parity.large<.002,JSON.stringify(fc));
  assert(fc.clusters.submitted<fc.classic.submitted*.65,JSON.stringify(fc));
  assert(fc.adaptive.submitted>0&&fc.adaptive.submitted<fc.clusters.submitted,JSON.stringify(fc));
  for(const m of [fc.classic,fc.clusters,fc.adaptive])assert.equal(m.submitted,m.gpu,JSON.stringify(fc));
  console.log('PASS: real WebGL2 forest cluster pixel parity and fewer actual submitted triangles',JSON.stringify(fc));
  for(const c of metrics.canopyMetrics){const horizontal=c.angles.slice(0,3);assert(Math.min(...horizontal)>3000&&Math.max(...horizontal)<35000&&Math.min(...horizontal)/Math.max(...horizontal)>.55,JSON.stringify(c));assert(c.angles.slice(3).every(n=>n>1500),JSON.stringify(c));}
  for(const m of [...metrics.photoMetrics,...metrics.photoSeams])assert(m.mean<2.5&&m.large<.025,JSON.stringify(m));
  for(const m of metrics.atlasMetrics){assert(m.coverage>0,JSON.stringify(m));assert(m.coverage+.05>=m.uncorrected,JSON.stringify(m));}
  assert(metrics.craterPixels.open>100&&metrics.craterPixels.closed<metrics.craterPixels.open*.05,JSON.stringify(metrics.craterPixels));
  for(const m of [metrics.cloudMetrics.low,metrics.cloudMetrics.balanced,metrics.cloudMetrics.high,metrics.cloudMetrics.above])assert(m.mean>1&&m.large>.01,JSON.stringify(m));
  assert.equal(metrics.cloudMetrics.stationary.mean,0,'fixed camera and time must not shimmer');
  assert(metrics.cloudMetrics.reanchor.mean<.1&&metrics.cloudMetrics.reanchor.large<.001,JSON.stringify(metrics.cloudMetrics.reanchor));
  assert(metrics.presetMetrics.storm.mean>1&&metrics.presetMetrics.fog.mean>1&&metrics.presetMetrics.stormVisible&&metrics.presetMetrics.snowVisible&&metrics.presetMetrics.fogDensity>0&&metrics.presetMetrics.fogCleared,JSON.stringify(metrics.presetMetrics));
  assert(metrics.generationMetrics.oceanDepth>0&&metrics.generationMetrics.heights>2&&metrics.generationMetrics.smooth===0&&metrics.generationMetrics.walls>0&&metrics.generationMetrics.water&&metrics.generationMetrics.colored>1000,JSON.stringify(metrics.generationMetrics));
  const reflection=metrics.reflectionMetrics;assert(reflection.brightness.every((v,i,a)=>i===0||v>a[i-1]),JSON.stringify(reflection));assert.equal(new Set(reflection.programs).size,1,JSON.stringify(reflection));
  const cov=metrics.sourceCoverage;assert(cov.above.top>100&&cov.above.nonreflect>100&&cov.below.top===0&&cov.below.nonreflect>100,JSON.stringify(cov));console.log('PASS: real WebGL2 source reflection coverage '+JSON.stringify(cov));
   const line=metrics.waterlineCoverage;assert(line.before>100&&line.modes.every(m=>m.red>=250),JSON.stringify(line));console.log('PASS: real WebGL2 solid waterline tops stay dry '+JSON.stringify(line));
   console.log('PASS: water/impact foreground and occlusion '+JSON.stringify(metrics.throwWater));
   const plainOrder=metrics.plainWaterOrder;
   assert(plainOrder.legacyDifferent>100&&plainOrder.different<=2&&plainOrder.draws===1&&plainOrder.zeroDraws===1&&plainOrder.error===0,JSON.stringify(plainOrder));
   for(const stats of [plainOrder.stats,plainOrder.zeroStats])assert(stats.waterTransmissionCopies===1&&stats.waterSSRWorldRenders===1&&stats.waterSSRSteps===0&&stats.waterMirrorPasses===0&&stats.waterSSPRPasses===0&&stats.waterTransmissionComposite===1,JSON.stringify(stats));
   console.log('PASS: no-effect water is depth-correct and independent of shell draw order '+JSON.stringify(plainOrder));
   const prod=metrics.productionWater;assert(prod.active&&prod.stats.waterSSRStatus===1&&prod.stats.waterSSRWorldRenders===1&&prod.draws===1&&prod.newRed>100&&prod.oldRed>100&&prod.error===0,JSON.stringify(prod));console.log('PASS: production-context SSPR '+JSON.stringify(prod));
  assert(prod.riverActive&&prod.riverStats.waterSSRPlaneMask===2&&prod.riverStats.waterSSPRPasses===1&&prod.riverDraws===1&&prod.riverRed>prod.newRed*.8&&prod.riverSSR&&prod.riverSSRStats.waterSSRPlaneMask===2&&prod.riverSSRDraws===1&&prod.riverSSRRed>100,JSON.stringify(prod));
  assert(prod.elevatedActive&&prod.elevatedStats.waterSSRLevel0===12.002&&prod.elevatedDraws===1&&prod.elevatedRed>prod.newRed*.8,JSON.stringify(prod));
  assert(prod.farActive&&prod.farDraws===1&&prod.farRed<prod.newRed*.3,JSON.stringify(prod));
  assert(prod.transmitted&&prod.transmissionStats.waterTransmissionCopies===1&&prod.transmissionDraws===1&&prod.throughRed>10,JSON.stringify(prod));
  assert(prod.immersed&&prod.immersionStats.waterMedium===1&&prod.immersionStats.waterSSRStatus===8&&prod.immersionStats.waterSSRSteps===0&&prod.immersionDraws===1&&prod.finalError===0,JSON.stringify(prod));
  for(const angle of prod.offscreen)assert(angle.mirrorActive&&angle.directRed<10&&angle.ssrRed<10&&angle.mirrorRed>100&&angle.mirrorDraws===angle.directDraws+1&&angle.mirrorStats.waterMirrorPasses===1&&angle.mirrorStats.waterSSRWorldRenders===1&&angle.error===0,JSON.stringify(angle));
  console.log('PASS: off-screen mirror at steep pitch and side yaw '+JSON.stringify(prod.offscreen));
  assert(prod.mixedActive&&prod.mixedStats.waterSSRPlaneMask===3&&prod.mixedStats.waterSSPRPasses===2&&prod.mixedStats.waterSSPRSamples<=prod.stats.waterSSPRSamples&&prod.mixedDraws===1&&prod.mixedLeft>100&&prod.mixedRight>100&&prod.finalError===0,JSON.stringify(prod));
  const ssr=metrics.ssrMetrics;assert(ssr.enabled&&ssr.stats.waterSSRWorldRenders===1&&ssr.stats.waterSSRComposites===1&&ssr.drawCount===1&&ssr.restored&&ssr.newRed>1000&&ssr.oldRed>100,JSON.stringify(ssr));console.log('PASS: screen-space reflection '+JSON.stringify(ssr));
  assert(ssr.ssprEnabled&&ssr.ssprStats.waterSSRWorldRenders===1&&ssr.ssprStats.waterSSPRPasses===1&&ssr.ssprStats.waterSSRSteps===0&&ssr.ssprDraws===1&&ssr.projectedRed>1000&&ssr.projectedGreen===0&&ssr.retainedRed>100&&ssr.balanced&&ssr.balancedStats.waterSSPRSamples===16384&&ssr.restoredSSPR,JSON.stringify(ssr));
  // Real Canvas2D hit testing, using the same controls as the editor.
  await page.setViewportSize({width:1280,height:800});
  await page.evaluate(async()=>{
   const {mountCanvasHUD}=await import('/dist/canvas-hud.mjs'),{weatherHudLayout}=await import('/dist/weather-hud.mjs'),{weatherAction}=await import('/dist/world-clock.mjs'),{environmentSettings}=await import('/dist/environment.mjs');
   document.body.style.margin='0';const vp=document.createElement('div');vp.id='viewport';vp.style.cssText='position:absolute;inset:0';const world=document.createElement('canvas');world.id='map';world.style.cssText='position:absolute;inset:0;width:100%;height:100%';vp.append(world);document.body.append(vp);
   let mj=true,advanced=0;const e=environmentSettings({});const api={state:()=>({open:false,building:false,player:null,weather:mj?e:null}),weatherAction:(id,v)=>weatherAction(e,id,v),weatherAdvanced:()=>advanced++};
   const hud=mountCanvasHUD(document,api),layer=document.getElementById('canvasInterface');layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
   window.weatherFixture={e,layout:()=>weatherHudLayout(innerWidth,innerHeight,true,false),hide:()=>{mj=false;hud.schedule()},advanced:()=>advanced,dispose:()=>{hud.dispose();vp.remove()}};
  });
  const clickWeather=async key=>{const r=await page.evaluate(k=>window.weatherFixture.layout()[k],key);await page.mouse.click(r.x+r.w/2,r.y+r.h/2);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))};
  await clickWeather('toggle');assert.equal(await page.evaluate(()=>window.weatherFixture.e.clockRunning),true);
  await clickWeather('expand');
  const presetRect=await page.evaluate(()=>window.weatherFixture.layout().presets.blizzard);await page.mouse.click(presetRect.x+presetRect.w/2,presetRect.y+presetRect.h/2);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await page.evaluate(()=>window.weatherFixture.e.weather),'snow');assert.equal(await page.evaluate(()=>window.weatherFixture.e.wind),2);assert.equal(await page.evaluate(()=>window.weatherFixture.e.hour),14);assert.equal(await page.evaluate(()=>window.weatherFixture.e.clockRunning),true);
  await clickWeather('manualTab');await clickWeather('rain');assert.equal(await page.evaluate(()=>window.weatherFixture.e.weather),'rain');
  await clickWeather('rate');assert.equal(await page.evaluate(()=>window.weatherFixture.e.clockRate),300);
  await clickWeather('forward');assert.equal(await page.evaluate(()=>window.weatherFixture.e.hour),15);
  await clickWeather('windSlider');assert.equal(await page.evaluate(()=>window.weatherFixture.e.wind),1);
  await clickWeather('advanced');assert.equal(await page.evaluate(()=>window.weatherFixture.advanced()),1);
  await clickWeather('toggle');assert.equal(await page.evaluate(()=>window.weatherFixture.e.clockRunning),false);
  await page.evaluate(()=>{window.weatherFixture.hide()});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await clickWeather('toggle');assert.equal(await page.evaluate(()=>window.weatherFixture.e.clockRunning),false);
  await page.evaluate(()=>window.weatherFixture.dispose());
  // Mount the actual new-world dialog from the shipped HTML without
  // running the full editor bootstrap in this isolated WebGL fixture.
  const creation=await page.evaluate(async()=>{
   const {mountWorldCreator}=await import('/dist/world-creator.mjs'),W=await import('/dist/world.mjs');
   const html=await (await fetch('/dist/index.html')).text();
   const dialog=new DOMParser().parseFromString(html,'text/html').getElementById('newWorldDialog');
   document.body.append(document.importNode(dialog,true));const get=id=>document.getElementById(id),creator=mountWorldCreator(document);
   creator.reset();get('newWorldType').value='infinite';get('newWorldTerrain').value='generated';get('newWorldTerrain').dispatchEvent(new Event('change'));
   get('newWorldPreset').value='mountains';get('newWorldPreset').dispatchEvent(new Event('change'));
   get('newWorldRelief').value='82';get('newWorldRelief').dispatchEvent(new Event('input'));
   get('newWorldLandmass').value='24';get('newWorldLandmass').dispatchEvent(new Event('input'));
   get('newWorldZenith').value='#123456';get('newWorldZenith').dispatchEvent(new Event('input'));
   get('newWorldWeather').value='rain';get('newWorldSeed').value='browser-seed';creator.refresh();
   const m=creator.apply(W.newInfiniteMap('preview','Preview'));
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const result={version:m.terrainGenerator.version,landmass:m.terrainGenerator.landmass,preset:m.terrainGenerator.preset,relief:m.terrainGenerator.relief,seed:m.terrainGenerator.seed,sky:m.environment.zenith,weather:m.environment.weather,preview:get('newWorldPreviewInfo').textContent,skyCustom:get('newWorldSkyPreset').value};
   get('newWorldDialog').remove();return result;
  });
  assert.equal(creation.version,5);assert.equal(creation.landmass,24);assert.equal(creation.preset,'custom');assert.equal(creation.relief,82);assert.equal(creation.seed,'browser-seed');assert.equal(creation.sky,'#123456');assert.equal(creation.weather,'rain');assert.equal(creation.skyCustom,'custom');assert(creation.preview.includes('Aperçu'));
  const profilerPage=await browser.newPage({acceptDownloads:true,viewport:{width:1280,height:800}});
  profilerPage.on('pageerror',e=>errors.push(String(e)));
  await profilerPage.goto('http://127.0.0.1:'+server.address().port);
  await profilerPage.evaluate(async()=>{
   const html=await (await fetch('/dist/index.html')).text(),parsed=new DOMParser().parseFromString(html,'text/html');
   const style=document.createElement('style');style.textContent=await (await fetch('/dist/editor.css')).text();document.head.append(style);
   const workspace=document.createElement('style');workspace.textContent=await (await fetch('/dist/workspace.css')).text();document.head.append(workspace);
   document.body.className='workspace-ui native-canvas-ui';
   const viewport=document.createElement('main');viewport.id='viewport';viewport.style.cssText='position:fixed;inset:0';document.body.append(viewport);
   for(const id of ['performanceDock','performanceProfiler'])viewport.append(document.importNode(parsed.getElementById(id),true));
   const {createPerformanceTrace}=await import('/dist/performance-trace.mjs'),{mountPerformancePanel}=await import('/dist/performance-panel.mjs');
   const trace=createPerformanceTrace({observe:null});let video={profiler:false,profilerHistory:'30',profilerSpike:'33.3',profilerGPU:false};
   const ui=mountPerformancePanel(document,trace,{settings:()=>video,metadata:()=>({fixture:true}),onChange(){},setCapture:on=>{video={...video,profiler:on};ui.configure(video)}});
   ui.configure(video);document.getElementById('performanceHud').hidden=true;
   globalThis.profilerFixture={trace,ui};
  });
  assert(await profilerPage.locator('#profilerCapture').isVisible());
  assert(!(await profilerPage.locator('#performanceProfiler').isVisible()));
  await profilerPage.locator('#profilerCapture').click();
  assert(await profilerPage.locator('#performanceProfiler').isVisible());
  await profilerPage.evaluate(()=>{const {trace,ui}=profilerFixture;trace.record(16,3,{profileFrame:1});trace.record(80,45,{profileFrame:2,phaseMs:{relief:40}});ui.draw(true)});
  await profilerPage.locator('#profilerToggle').click();
  assert(!(await profilerPage.locator('#performanceProfiler').isVisible()));
  await profilerPage.locator('#profilerCapture').click();
  assert.equal(await profilerPage.evaluate(()=>profilerFixture.trace.count()),2);
  const [download]=await Promise.all([profilerPage.waitForEvent('download'),profilerPage.locator('#profilerExport').click()]);
  const report=JSON.parse(fs.readFileSync(await download.path(),'utf8'));assert.equal(report.frames.length,2);assert.equal(report.frames[1].cpu,45);assert.equal(report.spikes.length,1);
  await profilerPage.close();
  console.log('PASS: visible profiler dock, real browser controls and JSON export after capture is stopped');
  assert.deepEqual(errors,[]);console.log('PASS: real Canvas2D MJ weather controls and player isolation');
  console.log('PASS: real WebGL2 texture projection at large coordinates and across merged chunk boundaries',JSON.stringify(metrics));
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
