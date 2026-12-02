const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
(async()=>{
 const root=path.resolve(__dirname,'..'),errors=[];
 const server=http.createServer((req,res)=>{if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><link rel="icon" href="data:,"></head><body></body></html>');return;}const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.statusCode=403;res.end();return;}try{res.setHeader('Content-Type',/\.m?js$/.test(f)?'text/javascript':f.endsWith('.jpg')?'image/jpeg':'application/octet-stream');res.end(fs.readFileSync(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  const executablePath=process.env.BRUME_CHROMIUM||execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim();
  browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  const page=await browser.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('http://127.0.0.1:'+server.address().port);
  const result=await page.evaluate(async()=>{
   const T=await import('/dist/vendor/three.module.min.js'),{createPackedVoxelLayer}=await import('/dist/voxel-sector-renderer.mjs'),{biomeTreeRecipe}=await import('/dist/biome-vegetation.mjs'),{BLOCKS}=await import('/dist/blocks.mjs'),{createSurfaceLibrary}=await import('/dist/surface-textures.mjs');
   const {applyVoxelFoliage,isVoxelFoliage,createVoxelFoliageShadows}=await import('/dist/voxel-foliage-texture.mjs');
   const gpu=new T.WebGLRenderer({antialias:false});gpu.setSize(128,128);const target=new T.WebGLRenderTarget(128,128),scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,3,-3,.1,50);
   camera.position.set(5,5,6);camera.lookAt(1,.5,.5);const sun=new T.DirectionalLight(0xffffff,2),ambient=new T.AmbientLight(0xffffff,.7),hemi=new T.HemisphereLight(0xffffff,0x26301f,.5);sun.position.set(4,8,3);scene.add(sun,ambient,hemi);
   const root=new T.Group(),reference=new T.Group();scene.add(root,reference);
   const blocks=[{x:0,y:0,z:0,height:1,material:'stone'},{x:1,y:0,z:0,height:1,material:'stone'},{x:1,y:1,z:0,height:.5,material:'treeleaves'}],map={};
   const layer=createPackedVoxelLayer(root,null,biomeTreeRecipe,{workerFactory:()=>null});
   if(!layer.prepare(map,'direct',[],blocks,true,false)||!layer.commit(map,'direct'))throw Error('Packed publication failed');
   for(const b of blocks){const mat=new T.MeshStandardMaterial({color:BLOCKS[b.material].side,roughness:1,shadowSide:T.DoubleSide}),m=new T.Mesh(new T.BoxGeometry(1,b.height,1),mat);m.position.set(b.x+.5,b.z+b.height/2,b.y+.5);m.castShadow=true;m.receiveShadow=true;if(isVoxelFoliage(b.material))applyVoxelFoliage(T,mat);reference.add(m);}
   const read=()=>{const data=new Uint8Array(128*128*4);gpu.setRenderTarget(target);gpu.render(scene,camera);gpu.readRenderTargetPixels(target,0,0,128,128,data);return data;};
   reference.visible=false;const packed=read(),triangles=gpu.info.render.triangles;reference.visible=true;root.visible=false;const normal=read();let changed=0,visible=0;
   for(let i=0;i<packed.length;i+=4){if(packed[i]+packed[i+1]+packed[i+2]>10)visible++;if(Math.max(...[0,1,2].map(c=>Math.abs(packed[i+c]-normal[i+c])))>6)changed++;}
   if(visible<100||changed>80)throw Error('Packed face pixel mismatch: '+changed+'/'+visible);
   if(triangles!==layer.stats().packedVoxelFaces*2)throw Error('Incorrect instanced triangle count '+triangles);
   reference.visible=false;root.visible=true;gpu.shadowMap.enabled=true;sun.castShadow=true;read();
   layer.dispose();for(const m of reference.children){m.geometry.dispose();m.material.dispose();}scene.remove(reference);
   // Exact far clusters, tested with the same quads at the same camera.
   gpu.shadowMap.enabled=false;sun.castShadow=false;
   const wide=[],wideRoot=new T.Group(),flatRoot=new T.Group();scene.add(wideRoot,flatRoot);
   for(const ox of [8,72])for(const oy of [8,72])for(let x=0;x<8;x++)for(let y=0;y<8;y++)wide.push({x:ox+x*2,y:oy+y*2,z:0,height:1,material:'stone'});
   const clustered=createPackedVoxelLayer(wideRoot,null,biomeTreeRecipe,{workerFactory:()=>null}),flat=createPackedVoxelLayer(flatRoot,null,biomeTreeRecipe,{workerFactory:()=>null,cluster:false});
   for(const l of [clustered,flat]){if(!l.prepare(map,'far',[],wide,true,true)||!l.commit(map,'far'))throw Error('Wide packed publication failed');}
   camera.left=camera.bottom=-12;camera.right=camera.top=12;camera.far=100;camera.position.set(15,35,20);camera.lookAt(15,0,15);camera.updateProjectionMatrix();
   wideRoot.visible=false;const wideFlat=read(),flatTriangles=gpu.info.render.triangles;
   flatRoot.visible=false;wideRoot.visible=true;const wideCluster=read(),clusterTriangles=gpu.info.render.triangles;
   let clusterDifferent=0,clusterLit=0;for(let i=0;i<wideFlat.length;i+=4){if(wideFlat[i]+wideFlat[i+1]+wideFlat[i+2]>10)clusterLit++;if(Math.max(...[0,1,2].map(c=>Math.abs(wideFlat[i+c]-wideCluster[i+c])))>1)clusterDifferent++;}
   if(clusterDifferent||clusterLit<100||clusterTriangles>=flatTriangles)throw Error('Far cluster parity/culling '+JSON.stringify({clusterDifferent,clusterLit,clusterTriangles,flatTriangles}));
   const farClusterMetrics={clusterDifferent,clusterLit,clusterTriangles,flatTriangles};clustered.dispose();flat.dispose();scene.remove(wideRoot,flatRoot);
   const surfaces=createSurfaceLibrary({createCanvas:()=>document.createElement('canvas')});
   const textured=createPackedVoxelLayer(root,(m,spec)=>surfaces.apply(m,spec),biomeTreeRecipe);
   const sites=[{x:4.5,y:4.5,z:0,kind:'deciduous',biome:'temperate_forest',size:1,angle:0}];
   const start=performance.now();while(!textured.prepare(map,'worker',sites,blocks,false,true)){if(performance.now()-start>15000)throw Error('Packed voxel worker did not finish');await new Promise(r=>setTimeout(r,25));}
   if(!textured.commit(map,'worker'))throw Error('Packed worker publication failed');
   camera.position.set(12,12,14);camera.lookAt(4,4,4);camera.left=camera.bottom=-12;camera.right=camera.top=12;camera.updateProjectionMatrix();read();
   const stats=textured.stats();textured.dispose();
   // Inspect a real cutout at full texel scale; the back plate must be visible
   // through holes, not blended with green. Exercise the packed shadow path.
   scene.remove(root);const cutoutRoot=new T.Group();scene.add(cutoutRoot);
   const cutout=createPackedVoxelLayer(cutoutRoot,(m,spec)=>surfaces.apply(m,spec),biomeTreeRecipe,{workerFactory:()=>null});
   cutout.prepare(map,'alpha',[],[{x:0,y:0,z:0,height:1,material:'treeleaves'}],true,false);cutout.commit(map,'alpha');
   camera.position.set(.5,.5,4);camera.lookAt(.5,.5,.5);camera.left=camera.bottom=-.5;camera.right=camera.top=.5;camera.updateProjectionMatrix();
   const plate=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:0xff0000}));plate.position.set(.5,.5,-.1);scene.add(plate);
   const image=read();let holes=0,leaves=0;for(let y=3;y<125;y++)for(let x=3;x<125;x++){const i=(y*128+x)*4;if(image[i]>180&&image[i+1]<25&&image[i+2]<25)holes++;else if(image[i+1]>image[i])leaves++;}
   if(holes<1500||leaves<3500)throw Error('Missing irregular foliage cutout: '+holes+'/'+leaves);
   // With a black ground hemisphere and no direct/ambient lamp, underside
   // light is solely the new transmitted sky term, not material emission.
   scene.remove(plate);sun.intensity=ambient.intensity=0;hemi.groundColor.set(0x000000);hemi.intensity=4;
   const leafMean=data=>{let sum=0,n=0;for(let y=4;y<124;y++)for(let x=4;x<124;x++){const i=(y*128+x)*4;if(data[i+1]>data[i]&&data[i+1]>data[i+2]){sum+=data[i+1];n++;}}return n?sum/n:0;};
   camera.up.set(0,0,1);camera.position.set(.5,4,.5);camera.lookAt(.5,.5,.5);const topGreen=leafMean(read());
   camera.position.set(.5,-4,.5);camera.lookAt(.5,.5,.5);const bottomGreen=leafMean(read());
   if(topGreen<10||bottomGreen/topGreen<.32||bottomGreen>topGreen)throw Error('Incorrect transmitted skylight: '+bottomGreen+'/'+topGreen);
   cutout.dispose();gpu.shadowMap.enabled=false;hemi.intensity=.7;ambient.intensity=1;sun.intensity=0;
   // Actual colour readback, not a string test: two greedily merged log
   // caps must still have contrasting rings centered in each voxel.
   const caps=createPackedVoxelLayer(cutoutRoot,(m,spec)=>surfaces.apply(m,spec),biomeTreeRecipe,{workerFactory:()=>null});
   const wood=[{x:0,y:0,z:0,height:1,material:'oak'},{x:1,y:0,z:0,height:1,material:'oak'}];
   caps.prepare(map,'caps',[],wood,true,false);caps.commit(map,'caps');
   camera.position.set(1,5,.5);camera.lookAt(1,.5,.5);camera.left=camera.bottom=-1;camera.right=camera.top=1;camera.updateProjectionMatrix();
   const capImage=read(),ranges=[];
   for(let block=0;block<2;block++){
    const values=[];for(let y=39;y<89;y++)for(let x=block*64+7;x<(block+1)*64-7;x++)values.push(capImage[(y*128+x)*4]);
    values.sort((a,b)=>a-b);ranges.push(values[Math.floor(values.length*.9)]-values[Math.floor(values.length*.1)]);
   }
   if(ranges.some(r=>r<18))throw Error('Missing wood ring contrast: '+ranges);
   // Leaves directly on the trunk, exactly the materialized-tree case:
   // alpha holes must reveal wood rather than black voids. The shared
   // interface contains only the opaque wood face, never two faces.
   caps.prepare(map,'leaf-on-wood',[],[wood[0],{x:0,y:0,z:1,height:1,material:'treeleaves'}],true,false);caps.commit(map,'leaf-on-wood');
   camera.position.set(.5,5,.5);camera.lookAt(.5,.5,.5);camera.left=camera.bottom=-.5;camera.right=camera.top=.5;camera.updateProjectionMatrix();
   const layered=read();let revealedWood=0,canopy=0,voids=0;
   for(let y=4;y<124;y++)for(let x=4;x<124;x++){
    const i=(y*128+x)*4,r=layered[i],g=layered[i+1],b=layered[i+2];
    if(r>g*1.08&&r>b*1.12)revealedWood++;else if(g>r*1.04)canopy++;if(r+g+b<10)voids++;
   }
   if(revealedWood<1000||canopy<2500||voids>10)throw Error('Incorrect foliage/wood interface: '+[revealedWood,canopy,voids]);
   const glError=gpu.getContext().getError();caps.dispose();plate.geometry.dispose();plate.material.dispose();surfaces.dispose();target.dispose();gpu.dispose();
   return {changed,visible,triangles,farClusterMetrics,stats,holes,leaves,topGreen,bottomGreen,woodRingContrast:ranges,revealedWood,canopy,voids,glError};
  });
  assert.equal(result.glError,0);assert.equal(result.stats.planFallbacks,0);assert(result.stats.packedVoxelFaces>0);assert.deepEqual(errors,[]);console.log('PASS: real WebGL2 packed voxel geometry, reference pixel parity, shadow pass, textured shader and dedicated worker',JSON.stringify(result));
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
