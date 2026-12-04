// Natural terrain stress routes. Pure planning uses the real, uncached
// generator; no artificial chunk priming or mesh publication is performed.
import {sampleGeneratedTerrain,BIOMES} from './terrain-generator.mjs';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const chunk=p=>Math.floor(p.x/16)+','+Math.floor(p.y/16);
const aborted=signal=>{if(signal?.aborted)throw Error('Stress test arrêté');};
const require=(ok,msg)=>{if(!ok)throw Error(msg);};
const finitePoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
export function stressGeneratedPlan(map,profile='standard'){
 const g=map.terrainGenerator;require(g?.version===5,'Terrain V5 requis');
 const o={x:g.originX,y:g.originY},forest=g.preset==='plains',samples=[];
 for(let dy=-8192;dy<=8192;dy+=1024)for(let dx=-8192;dx<=8192;dx+=1024){
  const x=o.x+dx,y=o.y+dy;if(x<2048||y<2048||x>=map.width-2048||y>=map.height-2048)continue;
  const s=sampleGeneratedTerrain(g,x,y);samples.push({x,y,height:s.height,water:s.water,waterKind:s.waterKind,biome:s.biome,density:BIOMES[s.biome]?.density||0});
 }
 const dry=samples.filter(p=>p.water===null&&p.height>=2&&p.height<245);
 require(dry.length>0,'Aucune région sèche déterministe');
 const densest=(a,b)=>b.density-a.density||dist(a,o)-dist(b,o);
 const start=(forest?dry.slice().sort(densest)[0]:dry.slice().sort((a,b)=>dist(a,o)-dist(b,o))[0]);
 const farDry=dry.filter(p=>dist(p,start)>=4096).sort(forest?densest:(a,b)=>b.height-a.height)[0];
 require(farDry,'Région sèche distante absente');
 const other=samples.filter(p=>dist(p,start)>=4096&&dist(p,farDry)>=4096&&(forest?p.water===null&&p.height>=2:p.water!==null));
 const farOther=other.sort(forest?densest:(a,b)=>a.height-b.height)[0];
 require(farOther,'Région distante '+(forest?'sèche':'aquatique')+' absente');
 const length=profile==='quick'?128:1024,turn=length/2;
 const route=[{x:start.x,y:start.y},{x:start.x+length,y:start.y},{x:start.x+length,y:start.y+turn}];
 require(route.every(p=>p.x>=0&&p.y>=0&&p.x<map.width&&p.y<map.height),'Route hors monde');
 return {map:map.id,seed:g.seed,preset:g.preset,treeMode:g.treeMode,start,farDry,farOther,route,speed:profile==='quick'?128:128,returnSpeed:profile==='quick'?192:192,jumpDwellMs:profile==='quick'?100:350};
}
export function stressRoutePoints(route,maxStep=8){
 require(Array.isArray(route)&&route.length>=2&&route.every(finitePoint)&&Number.isFinite(maxStep)&&maxStep>0,'Route invalide');
 const points=[{...route[0]}];
 for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i],n=Math.ceil(dist(a,b)/maxStep);for(let j=1;j<=n;j++)points.push({x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n});}
 return points;
}
export function poseGenerated(api,p,look={x:p.x+40,y:p.y},clearance=24){
 const sample=api.sampleTerrain(Math.floor(p.x),Math.floor(p.y)),ground=api.ground(Math.floor(p.x),Math.floor(p.y)),surface=Math.max(ground,sample.water??-Infinity);
 require(Number.isFinite(surface),'Altitude générée invalide');
 const dx=look.x-p.x,dy=look.y-p.y,n=Math.hypot(dx,dy)||1;
 api.pose({x:p.x+.5,y:surface+clearance,z:p.y+.5},{x:p.x+.5+40*dx/n,y:surface+2,z:p.y+.5+40*dy/n});
 return {ground,water:sample.water,biome:sample.biome};
}
async function dwell(api,until,signal){while(api.now()<until){aborted(signal);await api.frame(signal);}}
export async function runGeneratedFlight(api,route,{speed=128,signal,maxStep=8}={}){
 require(Number.isFinite(speed)&&speed>0,'Vitesse invalide');
 const points=stressRoutePoints(route,maxStep),requested=new Set(),rendered=new Set(),biomes=new Set(),start=api.now();
 let distance=0,unpublished=0,peakPending=0,low=Infinity,high=-Infinity,wetSamples=0,lastProbe=null,next=start;
 for(let i=0;i<points.length;i++){
  aborted(signal);await dwell(api,next,signal);const p=points[i],prev=points[i-1],ahead=points[i+1]||{x:p.x+(p.x-prev.x),y:p.y+(p.y-prev.y)};
  const at=api.now(),sample=poseGenerated(api,p,ahead);biomes.add(sample.biome);low=Math.min(low,sample.ground);high=Math.max(high,sample.ground);if(sample.water!==null)wetSamples++;
  requested.add(chunk(p));await api.frame(signal);const probe=api.streamProbe(p);lastProbe=probe;
  if(probe.cameraChunk)rendered.add(probe.cameraChunk);if(!probe.centerPublished)unpublished++;peakPending=Math.max(peakPending,probe.pendingChunks||0);
  if(prev)distance+=dist(prev,p);
  // No catch-up burst, and no skipped logical poses when rendering stalls.
  if(i+1<points.length)next=at+dist(p,points[i+1])/speed*1000;
 }
 const durationMs=api.now()-start;
 require(distance>0&&rendered.size>=2,'La caméra rendue ne traverse pas les chunks demandés');
 return {start:route[0],end:route.at(-1),distanceCells:distance,targetSpeed:speed,actualSpeed:durationMs?distance*1000/durationMs:0,durationMs,requestedChunks:requested.size,renderedCameraChunks:rendered.size,samples:points.length,unpublishedCenterSamples:unpublished,peakPendingChunks:peakPending,biomes:[...biomes],heightRange:[low,high],wetSamples,lastProbe};
}
export async function runGeneratedJumps(api,start,destinations,{dwellMs=350,signal}={}){
 let from=start;const jumps=[];
 for(const p of destinations){aborted(signal);const at=api.now(),sample=poseGenerated(api,p);await api.frame(signal);const first=api.streamProbe(p);
  await dwell(api,at+dwellMs,signal);const after=api.streamProbe(p);
  jumps.push({from:{x:from.x,y:from.y},to:{x:p.x,y:p.y},distanceCells:dist(from,p),durationMs:api.now()-at,biome:sample.biome,water:sample.water,first,after});from=p;
 }
 return {dwellMs,jumps,totalDistanceCells:jumps.reduce((n,j)=>n+j.distanceCells,0)};
}
export async function settleGenerated(api,p,signal){
 const at=api.now();await api.waitFor(()=>api.streamProbe(p).nearReady,60000,signal,'Chunk central non publié après 60 s : '+chunk(p));
 const probe=api.streamProbe(p);
 return {...probe,waitMs:api.now()-at};
}

export function findStressConstructionSite(api,origin,material='stone',{excavate=false,radius=12}={}){
 const x0=Math.floor(origin.x),y0=Math.floor(origin.y),candidates=[];
 for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++)if(dx*dx+dy*dy<=radius*radius)candidates.push({x:x0+dx,y:y0+dy,d:dx*dx+dy*dy});
 candidates.sort((a,b)=>a.d-b.d||a.y-b.y||a.x-b.x);
 for(const {x,y} of candidates){
  const sample=api.sampleTerrain(x,y),ground=api.ground(x,y);
  if(!Number.isFinite(ground)||sample.water!==null)continue;
  const target={x,y,z:Math.ceil(ground)+(excavate?0:1)};
  if(api.block(target)!==null||api.placementError(target,material))continue;
  return {x,y,ground,target};
 }
 throw Error('Aucun emplacement généré libre dans le rayon de test');
}
