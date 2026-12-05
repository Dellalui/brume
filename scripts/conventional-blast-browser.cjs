const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
(async()=>{
 const root=path.resolve(__dirname,'..'),out=path.join(root,'blast-browser-results');fs.mkdirSync(out,{recursive:true});
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/'){res.setHeader('content-type','text/html');return res.end('<html><body></body></html>');}
  const file=path.resolve(root,'.'+pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader('content-type',/\.m?js$/.test(file)?'text/javascript':'application/octet-stream');fs.createReadStream(file).pipe(res);
 });
 let browser;
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await chromium.launch({executablePath:process.env.BRUME_CHROMIUM||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:640,height:480}}),errors=[];
  page.on('pageerror',err=>errors.push(String(err)));page.on('console',m=>{if(m.type()==='error'&&/shader|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
  await page.goto('http://127.0.0.1:'+server.address().port);
  const results=await page.evaluate(async()=>{
   const T=await import('/dist/vendor/three.module.min.js'),W=await import('/dist/world.mjs'),{createThrowQueue}=await import('/dist/throw-effects.mjs'),{createThrowVisuals}=await import('/dist/throw-visuals.mjs');
   const gpu=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true,alpha:true}),size=256;
   gpu.setSize(size,size);gpu.setClearColor(0,0);document.body.appendChild(gpu.domElement);
   const target=new T.WebGLRenderTarget(size,size),scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.1,80);
   camera.position.set(0,2.1,10);camera.lookAt(0,.65,0);
   const visual=createThrowVisuals({burst(){throw Error('legacy burst in conventional impact');}});scene.add(visual.group);
   const map=W.newMap('blast','Blast',32,32);W.prepareBlocks(map);const queue=createThrowQueue();
   const buffer=new Uint8Array(size*size*4),samples=[];
   const landscape=new T.Group(),tile=new T.BoxGeometry(1,1,1),grass=new T.MeshBasicMaterial({color:0x536331}),earth=new T.MeshBasicMaterial({color:0x665246});
   for(let z=-6;z<=6;z++)for(let x=-6;x<=6;x++){const h=Math.max(0,Math.floor((Math.sin(x*.73)+Math.cos(z*.65)-.5)*2)*.22),m=new T.Mesh(tile,Math.abs(x)+Math.abs(z)<3?earth:grass);m.scale.y=1+h;m.position.set(x,-.5+h*.5,z);landscape.add(m);}
   scene.add(landscape);landscape.visible=false;
   function measure(kind,variant,age,events){
    visual.update(events,age,camera,'balanced');const core=visual.group.getObjectByName('Noyau turbulent 3D');
    if(events.length&&!core)throw Error('production volume missing');
    gpu.setRenderTarget(target);gpu.render(scene,camera);gpu.readRenderTargetPixels(target,0,0,size,size,buffer);
    let minX=size,minY=size,maxX=-1,maxY=-1,visible=0,red=0,hot=0,opaque=0,hash=0,lum=[];
    for(let i=0;i<buffer.length;i+=4){const r=buffer[i],g=buffer[i+1],b=buffer[i+2];hash=Math.imul(hash^r,16777619)^g;if(r+g+b<18)continue;const x=(i/4)%size,y=Math.floor(i/4/size);visible++;if(buffer[i+3]>=210)opaque++;lum.push(.2126*r+.7152*g+.0722*b);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);if(r>g*1.35&&r>b*1.7)red++;if(r>130&&g>75)hot++;}
    // Count large opaque connected components without counting detached sparks.
    const seen=new Uint8Array(size*size),todo=new Int32Array(size*size),components=[];
    for(let i=0;i<seen.length;i++){if(seen[i]||buffer[i*4+3]<120)continue;let head=0,end=1;todo[0]=i;seen[i]=1;while(head<end){const k=todo[head++];for(const j of [k%size?k-1:-1,k%size<size-1?k+1:-1,k-size,k+size])if(j>=0&&j<seen.length&&!seen[j]&&buffer[j*4+3]>=120){seen[j]=1;todo[end++]=j;}}if(end>=32)components.push(end);}
    components.sort((a,b)=>b-a);
    const connectedFraction=(components[0]||0)/Math.max(1,components.reduce((s,n)=>s+n,0));
    lum.sort((a,b)=>a-b);const p10=lum[Math.floor(lum.length*.1)]||0,p90=lum[Math.floor(lum.length*.9)]||0;
    gpu.setRenderTarget(null);gpu.render(scene,camera);
    const png=gpu.domElement.toDataURL('image/png').split(',')[1];
    landscape.visible=true;gpu.setClearColor(0xa6b2b4,1);camera.position.set(6,7,10);camera.lookAt(0,.35,0);gpu.render(scene,camera);const terrainPng=gpu.domElement.toDataURL('image/png').split(',')[1];
    landscape.visible=false;gpu.setClearColor(0,0);camera.position.set(0,2.1,10);camera.lookAt(0,.65,0);
    const u=core?.material.uniforms,centers=u?.lobeCenter.value||[];
    const dustY=centers.slice(0,8).reduce((s,c)=>s+c.y,0)/8,smokeY=centers.slice(8).reduce((s,c)=>s+c.y,0)/4;
    samples.push({connectedFraction,components,dustY,smokeY,opaque,contrast:p90-p10,coverage:visible/Math.max(1,(maxX-minX+1)*(maxY-minY+1)),kind,variant,age,width:Math.max(0,maxX-minX+1),height:Math.max(0,maxY-minY+1),visible,red,hot,hash,png,terrainPng});
   }
   try{
    for(const kind of ['blast','fire']){
     for(let v=0;v<2;v++){
      const now=(samples.length+1)*10000;
      if(!queue.impact(map,{x:16,y:16,z:0},{preset:kind,power:2,visualScale:1,destroy:false},W,now))throw Error('impact rejected');
      const initial=queue.advance(map,true,now,()=>{throw Error('visual impact mutated world');});
      if(initial.length!==1)throw Error('unexpected layer count');
      const event={...initial[0],position:{x:0,y:0,z:0},tail:{x:0,y:0,z:0}};
      for(const age of [.04,.12,.38,.8,1.4,2.99])measure(kind,v,age,[{...event,age}]);
      visual.update([],3,camera,'balanced');
     }
    }
   }finally{visual.dispose();tile.dispose();grass.dispose();earth.dispose();target.dispose();gpu.dispose();}
   return samples;
  });
  for(const s of results){fs.writeFileSync(path.join(out,s.kind+'-'+s.variant+'-'+s.age+'.png'),Buffer.from(s.png,'base64'));delete s.png;fs.writeFileSync(path.join(out,s.kind+'-'+s.variant+'-'+s.age+'-terrain.png'),Buffer.from(s.terrainPng,'base64'));delete s.terrainPng;}
  fs.writeFileSync(path.join(out,'metrics.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results));
  assert.deepEqual(errors,[]);
  for(const kind of ['blast','fire']){
   const frames=results.filter(s=>s.kind===kind);
   for(const v of [0,1]){
    const a=frames.find(s=>s.variant===v&&s.age===.38),b=frames.find(s=>s.variant===v&&s.age===1.4),c=frames.find(s=>s.variant===v&&s.age===2.99);
    assert(a.visible>100&&a.width>a.height*1.15,'wide visible blast: '+JSON.stringify(a));
    assert(b.visible>50&&b.red>20&&b.hot<a.hot+10,'red cooling dust remains: '+JSON.stringify(b));
    const flash=frames.find(s=>s.variant===v&&s.age===.12);
    assert(flash.hot>20,'brief luminous core: '+JSON.stringify(flash));
    assert(b.smokeY>a.smokeY&&b.smokeY>b.dustY,'rising visible volume inputs: '+JSON.stringify(b));
    const middle=frames.find(s=>s.variant===v&&s.age===.8);
    assert(middle.connectedFraction>.60,'dominant continuous cloud silhouette: '+JSON.stringify(middle));
    assert(b.opaque>25,'dense dust must obscure its background: '+JSON.stringify(b));
    assert(b.contrast>8&&b.coverage<.93,'dust has contrast and does not fill its entire projected rectangle: '+JSON.stringify(b));
    assert(c.visible===0,'expired effect must disappear: '+JSON.stringify(c));
   }
   assert.notEqual(frames.find(s=>s.variant===0&&s.age===.38).hash,frames.find(s=>s.variant===1&&s.age===.38).hash,'two real impact IDs yield different pixels');
  }
  console.log('PASS: production queue, broad conventional fireball, red dust, distinct impact pixels and expiration.');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});
