// Repeatable CPU-only microbenchmarks using actual runtime modules.
import {cpus,platform,arch} from 'node:os';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const root=pathToFileURL(resolve(process.argv[2]||'.')+'/'),mod=n=>import(new URL('dist/'+n,root));
const W=await mod('world.mjs'),{blockObject}=await mod('construction.mjs'),{deriveLiquids}=await mod('liquid-flow.mjs'),{createPortalRenderer}=await mod('portal-visuals.mjs'),T=await mod('vendor/three.module.min.js');
function measure(fn,{warmup=5,runs=30}={}){
 for(let i=0;i<warmup;i++)fn();
 const samples=[];
 for(let i=0;i<runs;i++){const t=performance.now();fn();samples.push(performance.now()-t);}
 samples.sort((a,b)=>a-b);
 const at=p=>+samples[Math.ceil(p*samples.length)-1].toFixed(3);
 return {runs,p50Ms:at(.5),p95Ms:at(.95),p99Ms:at(.99),maxMs:at(1)};
}
const map=W.newMap('bench-critical','Critical benchmark',128,128);W.prepareBlocks(map);
for(let i=0;i<8000;i++)map.objects.push(blockObject('stone',i%80,Math.floor(i/80),0,1,1,1,0,'b'+i));
const dry=measure(()=>deriveLiquids(map,W));
W.setBlock(map,110,110,0,'water');
const wet=measure(()=>deriveLiquids(map,W));
const world=new T.Scene(),camera=new T.PerspectiveCamera(60,4/3,.1,100),cache=new Map();
for(let i=0;i<8000;i++)cache.set(i,{root:{userData:{}}});
const gpu={getDrawingBufferSize:v=>v.set(1280,720)},opts={map,mode:'mj',localVideo:{portalQuality:'high',portalAdaptive:false}},renderer=createPortalRenderer();
const portalScan=measure(()=>renderer.prepare(gpu,world,camera,opts,cache,null,W),{warmup:20,runs:100});
const portalScanVisits=renderer.stats().portalRootVisits??null;
const portalIndexed=measure(()=>renderer.prepare(gpu,world,camera,opts,cache,null,W,{portalEntries:[]}),{warmup:20,runs:100});
const portalIndexedVisits=renderer.stats().portalRootVisits??null;
renderer.dispose();
console.log(JSON.stringify({schema:1,environment:{node:process.version,platform:platform(),arch:arch(),cpu:cpus()[0]?.model},fixture:{placedBlocks:8000,width:128,height:128,explicitWaterSources:1,portalCacheEntries:8000},dry,wet,portalScan,portalIndexed,portalScanVisits,portalIndexedVisits,limitations:'CPU-only, no WebGL capture, no GPU timings; compare on the same machine and commit.'},null,2));
