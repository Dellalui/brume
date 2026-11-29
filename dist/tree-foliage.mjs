// Deterministic crown volumes for placement and damage; cutout cards for rendering.
// The scene casts alpha-cutout shadows directly from the visible LOD.
import {foliageCardGeometry,foliageMaterial as makeFoliageMaterial} from './foliage-cards.mjs';
export {installFoliagePicking} from './foliage-cards.mjs';
export function foliageMaterial(T,input={}){return makeFoliageMaterial(T,{...input,...foliageConfig(input)})}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),num=(v,d,a,b)=>v!==''&&v!=null&&Number.isFinite(+v)?clamp(+v,a,b):d;
const styles=['auto','none','dense','light','conifer','drooping'];
export function foliageConfig(input={}){
 const key=input.key||'',arch=input.architecture||'broadleaf';
 const dead=['dead','cut','log'].includes(arch)||['small','tall','stump','crown','lean'].includes(key);
 const auto=dead?'none':key==='willow'?'drooping':arch==='conifer'||key==='cypress'?'conifer':['birch','fork','poplar','olive','young'].includes(key)?'light':'dense';
 const style=styles.includes(input.foliageStyle)?input.foliageStyle:'auto';
 const resolved=style==='auto'?auto:style;
 const palette={oak:'#496b32',beech:'#65833d',birch:'#779b42',maple:'#668a38',olive:'#718364',willow:'#748e42',fir:'#315b3e',spruce:'#365d45',larch:'#597e40',cedar:'#466b51',cypress:'#36583a',pine:'#416b43','scots-pine':'#496f40'};
 return {foliageStyle:style,resolved,foliageDensity:num(input.foliageDensity,resolved==='light'?.48:.78,0,1),foliageSize:num(input.foliageSize,1,.35,1.6),foliageIrregularity:num(input.foliageIrregularity,.65,0,1),foliageStart:num(input.foliageStart,input.foliageLayout===2&&resolved==='conifer'&&key!=='cypress'?.18:.32,0,.85),foliageColor:/^#[0-9a-f]{6}$/i.test(input.foliageColor||'')?input.foliageColor:palette[key]||(resolved==='conifer'?'#365b40':'#52763a'),foliageDetail:['auto','low','high'].includes(input.foliageDetail)?input.foliageDetail:'auto',foliageShadow:['simple','off'].includes(input.foliageShadow)?input.foliageShadow:'simple'};
}
function rng(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function hash(n){let h=2166136261;for(const v of n.slice(0,3)){h=Math.imul(h^Math.round(v*1000),16777619)}return h>>>0}
function legacyFoliageClusters(graph,input={},seed=0){
 if(!Array.isArray(graph)||graph.length<2)return [];
 const c=foliageConfig(input);if(c.resolved==='none'||c.foliageDensity<=0||graph[0][5]==='broken')return [];
 const maxZ=Math.max(...graph.filter(n=>n[6]!=='root').map(n=>n[2])),children=new Map();
 for(let i=1;i<graph.length;i++){const n=graph[i];if(!children.has(n[4]))children.set(n[4],[]);children.get(n[4]).push(i)}
 const roots=new Set(),eligible=[];
 for(let i=1;i<graph.length;i++){const n=graph[i],p=graph[n[4]];if(n[6]==='root'||roots.has(n[4])||n[4]===0&&Math.abs(n[2]-p[2])<=.22&&Math.hypot(n[0]-p[0],n[1]-p[1])>.2){roots.add(i);continue}
 if(n[5]==='broken'||n[2]<Math.max(.6,maxZ*c.foliageStart))continue;
 const terminal=!(children.get(i)||[]).some(j=>!roots.has(j));
 const r=rng(hash(n)^seed);if(!terminal&&r()>c.foliageDensity*(c.resolved==='conifer'?.72:.35))continue;
 if(terminal&&r()>Math.min(1,c.foliageDensity+.25))continue;
 const d=Math.hypot(n[0]-p[0],n[1]-p[1],n[2]-p[2]),scale=clamp((.48+d*.36+maxZ*.045)*c.foliageSize,.25,1.9),conifer=c.resolved==='conifer',droop=c.resolved==='drooping',light=c.resolved==='light';
 const size=scale*(light?.78:1),a=Math.atan2(n[1]-p[1],n[0]-p[0]),offset=terminal?.12:0;
 eligible.push({node:i,x:n[0]+Math.cos(a)*offset,y:n[1]+Math.sin(a)*offset,z:n[2]+(droop?-.27:.10),rx:size*(conifer?1.05:1.15),ry:size*(conifer?1.05:.94),rz:size*(droop?1.3:conifer?.67:.8),angle:a,seed:hash(n)^seed,kind:conifer?'cone':'oval',priority:terminal?2:1,shade:.84+r()*.32});
 }
 // Stable priority order, with a hard cap on crown complexity.
 return eligible.sort((a,b)=>b.priority-a.priority||a.seed-b.seed).slice(0,Math.max(1,Math.round(12+c.foliageDensity*36)));
}
// V2 envelopes follow branch sections instead of isolated terminal balls.
// Legacy planted masks keep V1 positions and dimensions.
const crownShapes={
 oak:[1.16,1.10,.91],beech:[1.10,1.02,1.05],maple:[1.16,1.08,.86],
 birch:[.82,.69,1.05],poplar:[.73,.62,1.18],olive:[1.13,.91,.67],
 willow:[1.05,.91,1.45],fir:[1.38,.91,.63],spruce:[1.34,.78,.75],
 pine:[1.22,.84,.68],'scots-pine':[1.30,1.04,.62],larch:[1.08,.83,.70],
 cedar:[1.52,1.05,.45],cypress:[.85,.72,1.16]
};
function branchCrowns(graph,input,seed,all=false){
 if(!Array.isArray(graph)||graph.length<2)return [];
 const c=foliageConfig(input);
 if(c.resolved==='none'||c.foliageDensity<=0||graph[0][5]==='broken')return [];
 // Recipe height is invariant after cuts; surviving fitted volumes must
 // never move or grow just because the top of the tree was destroyed.
 const height=Math.max(2,Number(input.height)||10),roots=new Set(),children=new Map(),eligible=[];
 for(let i=1;i<graph.length;i++){
  const n=graph[i],p=graph[n[4]];if(!p)continue;
  if(n[6]==='root'||roots.has(n[4])||n[4]===0&&Math.abs(n[2]-p[2])<=.22&&Math.hypot(n[0]-p[0],n[1]-p[1])>.2){roots.add(i);continue}
  children.set(n[4],(children.get(n[4])||0)+1);
 }
 const needle=c.resolved==='conifer',droop=c.resolved==='drooping',light=c.resolved==='light';
 const shape=crownShapes[input.key]||[1.06,.93,.86];
 for(let i=1;i<graph.length;i++){
  const n=graph[i],p=graph[n[4]];if(!p||roots.has(i)||n[5]==='broken')continue;
  const dx=n[0]-p[0],dy=n[1]-p[1],dz=n[2]-p[2],horizontal=Math.hypot(dx,dy),d=Math.hypot(dx,dy,dz),h=clamp(n[2]/height,0,1.2);
  if(n[2]<Math.max(.6,height*c.foliageStart))continue;
  const terminal=!children.get(i),slender=n[3]<=Math.max(.065,graph[0][3]*.42);
  if(!terminal&&!slender&&horizontal<d*.32&&!(needle&&h>.78))continue;
  const id=hash(n)^seed,r=rng(id),roll=r();
  const probability=terminal?Math.min(1,c.foliageDensity*1.6):Math.min(1,c.foliageDensity*(needle?1.26:light?.92:1.17));
  if(roll>probability)continue;
  const narrowing=needle&&input.key!=='cypress'&&input.key!=='cedar'?(1.13-.47*clamp(h,0,1)):1;
  const size=clamp((.60+d*.40+height*.048)*c.foliageSize*(light?.83:1)*narrowing,.25,2.15);
  const angle=horizontal>.05?Math.atan2(dy,dx):Math.hypot(n[0],n[1])>.1?Math.atan2(n[1],n[0]):r()*Math.PI*2;
  const t=needle?.78:.90;
  eligible.push({node:i,x:p[0]+dx*t,y:p[1]+dy*t,z:p[2]+dz*t+(droop?-.20:.06),rx:Math.min(2.6,size*shape[0]),ry:Math.min(2.6,size*shape[1]),rz:Math.min(2.6,size*shape[2]),angle,seed:id,kind:'oval',priority:terminal?3:2,shade:.90+r()*.20});
 }
 eligible.sort((a,b)=>b.priority-a.priority||a.seed-b.seed);
 if(all)return eligible;
 const cap=Math.min(48,Math.max(1,Math.round(12+c.foliageDensity*36))),selected=[],gaps=new Float64Array(eligible.length).fill(2.5),used=new Uint8Array(eligible.length);
 // Incremental farthest-first selection, O(cap * candidates).
 // Avoid spending the whole budget on a single branch.
 while(selected.length<Math.min(cap,eligible.length)){
  let best=-1,score=-Infinity;
  for(let i=0;i<eligible.length;i++){
   if(used[i])continue;
   const s=eligible[i].priority*.55+gaps[i];
   if(s>score){score=s;best=i;}
  }
  const b=eligible[best];used[best]=1;selected.push(b);
  for(let i=0;i<eligible.length;i++)if(!used[i]){
   const a=eligible[i],gap=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)/Math.max(.3,(a.rx+b.rx)*.5);
   gaps[i]=Math.min(gaps[i],gap);
  }
 }
 return selected;
}
export function foliageClusters(graph,input={},seed=0){
 return input.foliageLayout===2?branchCrowns(graph,input,seed):legacyFoliageClusters(graph,input,seed);
}
export function fitFoliage(clusters,blocked){
 const out=[];
 for(const c of clusters){for(const scale of [1,.8,.58,.38]){const q={...c,rx:c.rx*scale,ry:c.ry*scale,rz:c.rz*scale};if(!blocked(q)){out.push(q);break}}}
 return out;
}
export function treeFoliage(o){
 // Old planted trees are intentionally left bare. Recipes acquire the
 // defaults when equipped again. Stored masks only shrink foliage.
 if(!o.treeConfig?.foliageStyle)return [];
 const seed=o.treeVariantSeed??o.treeConfig.seed??0,mask=o.foliageMask;
 const clusters=o.treeConfig.foliageLayout===2&&Array.isArray(mask)?branchCrowns(o.treeGraph,o.treeConfig,seed,true):foliageClusters(o.treeGraph,o.treeConfig,seed);
 if(!Array.isArray(mask))return clusters;
 const fitted=new Map(mask);
 return clusters.flatMap(c=>{const scale=fitted.get(c.seed);return Number.isFinite(scale)&&scale>0?[{...c,rx:c.rx*Math.min(1,scale),ry:c.ry*Math.min(1,scale),rz:c.rz*Math.min(1,scale)}]:[]});
}
export function foliageShadowClusters(clusters){
 if(!clusters.length)return [];
 // Legacy proxy helper retained for compatibility; not used for scene shadows.
 const lo=Math.min(...clusters.map(c=>c.z-c.rz)),hi=Math.max(...clusters.map(c=>c.z+c.rz)),bands=new Map();
 for(const c of clusters){const k=Math.min(3,Math.floor(4*(c.z-lo)/Math.max(.001,hi-lo)));if(!bands.has(k))bands.set(k,[]);bands.get(k).push(c)}
 return [...bands.values()].map(cs=>{
 const x0=Math.min(...cs.map(c=>c.x-Math.max(c.rx,c.ry))),x1=Math.max(...cs.map(c=>c.x+Math.max(c.rx,c.ry))),y0=Math.min(...cs.map(c=>c.y-Math.max(c.rx,c.ry))),y1=Math.max(...cs.map(c=>c.y+Math.max(c.rx,c.ry))),z0=Math.min(...cs.map(c=>c.z-c.rz)),z1=Math.max(...cs.map(c=>c.z+c.rz));
 return {x:(x0+x1)/2,y:(y0+y1)/2,z:(z0+z1)/2,rx:(x1-x0)*.43,ry:(y1-y0)*.43,rz:(z1-z0)*.43,angle:0,kind:'oval',seed:0,shade:1};
 });
}
// Very remote crowns: at most four vertical envelopes, with three crossed
// textured planes per envelope. Alpha-cutout only, not solid green shapes.
export function coarseCanopyGeometry(T,clusters,input={},horizon=false){
 const pos=[],normal=[],color=[],uv=[],index=[],config=foliageConfig(input),base=new T.Color(config.foliageColor).lerp(new T.Color('#a2b67a'),.13);
 for(const c of foliageShadowClusters(clusters)){
  for(let k=0;k<3;k++){
   const a=k*Math.PI/3,dx=Math.cos(a)*Math.max(.1,c.rx),dz=Math.sin(a)*Math.max(.1,c.ry),h=Math.max(.1,c.rz),n=pos.length/3;
   pos.push(c.x-dx,c.z-h,c.y-dz,c.x+dx,c.z-h,c.y+dz,c.x+dx,c.z+h,c.y+dz,c.x-dx,c.z+h,c.y-dz);
   for(let j=0;j<4;j++){normal.push(-Math.sin(a)*.6,.8,Math.cos(a)*.6);color.push(base.r,base.g,base.b)}
   uv.push(0,0,1,0,1,1,0,1);index.push(n,n+1,n+2,n,n+2,n+3);
  }
 }
 const g=new T.BufferGeometry();for(const [key,values,n]of [['position',pos,3],['normal',normal,3],['color',color,3],['uv',uv,2]])g.setAttribute(key,new T.Float32BufferAttribute(values,n));
 g.setIndex(index);
 if(horizon){g.setAttribute('horizonRank',new T.Float32BufferAttribute(new Float32Array(pos.length/3),1));g.setAttribute('horizonLowPosition',new T.Float32BufferAttribute(pos,3));}
 g.computeBoundingBox();g.computeBoundingSphere();return g;
}
export function foliageGeometry(T,clusters,input={},quality='high'){
 if(quality!=='shadow')return foliageCardGeometry(T,clusters,{...input,...foliageConfig(input)},quality);
 const c=foliageConfig(input),pos=[],col=[],indices=[],base=new T.Color(c.foliageColor);
 for(const cluster of clusters){
  const random=rng(cluster.seed),co=Math.cos(cluster.angle),si=Math.sin(cluster.angle);
  const geo=cluster.kind==='cone'?new T.CylinderGeometry(.12,1,2,quality==='high'?8:6,1):new T.IcosahedronGeometry(1,quality==='high'?1:0);
  const p=geo.attributes.position,idx=geo.index,offset=pos.length/3,noise=new Map();
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),key=[x,y,z].map(v=>Math.round(v*10000)).join(',');
   if(!noise.has(key))noise.set(key,random());
   const v=noise.get(key),rough=quality==='shadow'?1:1+(v-.5)*.24*c.foliageIrregularity;
   const a=x*cluster.rx*rough,b=z*cluster.ry*rough;
   pos.push(cluster.x+a*co-b*si,cluster.z+y*cluster.rz*rough,cluster.y+a*si+b*co);
   const tint=cluster.shade*(.87+.17*(y+1)/2+.12*v);
   col.push(base.r*tint,base.g*tint,base.b*tint);
  }
  if(idx)for(let i=0;i<idx.count;i++)indices.push(offset+idx.getX(i));else for(let i=0;i<p.count;i++)indices.push(offset+i);
  geo.dispose();
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
}
export function foliageLOD(distance,detail='auto',previous='high'){
 if(detail==='low')return 'low';if(detail==='high')return 'high';
 return distance>(previous==='high'?35:29)?'low':'high';
}
