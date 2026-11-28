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
   const glError=gpu.getContext().getError();gpu.setRenderTarget(null);target.dispose();mat.dispose();tex.dispose();lib.dispose();gpu.dispose();
   return {repeated,seams,walls,glError};
  });
  assert.equal(metrics.glError,0);
  for(const a of [...metrics.repeated,...metrics.seams]){assert(a.mean<2.5&&a.large<.025,JSON.stringify(a));}
  for(const w of metrics.walls)assert(w.lit>60000&&w.mean<2.5&&w.large<.025,JSON.stringify(w));
  assert.deepEqual(errors,[]);console.log('PASS: real WebGL2 texture projection at large coordinates and across merged chunk boundaries',JSON.stringify(metrics));
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
