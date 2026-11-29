// Destruction of procedural scenery, never of its whole bounding box.
// All tests use the same sampled curved paths as the rendered mesh.
import {validTreeGraph,treeExtent,treeDamageSpans} from './unified-trees.mjs';
import {sealedNaturalGraph} from './history.mjs';
const EPS=1e-8,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,s)=>a.map(x=>x*s),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),len=a=>Math.hypot(...a),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),round=x=>Math.round(x*10000)/10000;
const xyz=p=>[p.x,p.y,p.z];
const sealedValidity=new WeakMap();
export function damageableTree(o){
 if(o?.type!=='tree')return false;const graph=o.treeGraph;
 if(!sealedNaturalGraph(graph))return validTreeGraph(graph);
 if(!sealedValidity.has(graph))sealedValidity.set(graph,validTreeGraph(graph));
 return sealedValidity.get(graph);
}
function localPoint(o,z,p){
 const a=o.facing||0,c=Math.cos(a),s=Math.sin(a),x=p.x-o.x-o.w/2,y=p.y-o.y-o.d/2;
 return [x*c+y*s,-x*s+y*c,p.z-z];
}
function worldPoint(o,z,p){
 const a=o.facing||0,c=Math.cos(a),s=Math.sin(a);
 return [o.x+o.w/2+p[0]*c-p[1]*s,o.y+o.d/2+p[0]*s+p[1]*c,z+p[2]];
}
function projection(p,a,b){const d=sub(b,a);return clamp(dot(sub(p,a),d)/Math.max(EPS,dot(d,d)),0,1)}
// Exact ray entry into a constant-radius capsule around each mesh chord.
// Radius uses the larger of the two adjacent sampled rings (conservative).
function capsuleEntry(p,d,a,b,r,max){
 const ba=sub(b,a),oa=sub(p,a),baba=dot(ba,ba),dd=dot(d,d);
 if(dd<EPS)return Infinity;
 if(len(sub(p,mix(a,b,projection(p,a,b))))<=r)return 0;
 let best=Infinity;
 for(const center of [a,b]){
  const q=sub(p,center),v=dot(q,d),h=v*v-dd*(dot(q,q)-r*r);
  if(h>=0){const t=(-v-Math.sqrt(h))/dd;if(t>=0&&t<=max)best=Math.min(best,t)}
 }
 if(baba>EPS){
  const bard=dot(ba,d),baoa=dot(ba,oa),A=baba*dd-bard*bard,B=baba*dot(oa,d)-baoa*bard,C=baba*dot(oa,oa)-baoa*baoa-r*r*baba,H=B*B-A*C;
  if(A>EPS&&H>=0){const t=(-B-Math.sqrt(H))/A,y=baoa+t*bard;if(t>=0&&t<=max&&y>=0&&y<=baba)best=Math.min(best,t)}
 }
 return best;
}
// Bounds use the same curved chords and conservative capsule radii as the
// narrow phase. They only reject disjoint segments, never approximate hits.
const rayBounds=new WeakMap();
function capsuleBounds(spans){
 let cached=rayBounds.get(spans);if(cached)return cached;
 const boxes=new Float64Array(spans.length*6),whole=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
 for(let i=0;i<spans.length;i++){
  const s=spans[i],r=Math.max(s.r0,s.r1),k=i*6;
  for(let j=0;j<3;j++){const lo=Math.min(s.a[j],s.b[j])-r-EPS,hi=Math.max(s.a[j],s.b[j])+r+EPS;boxes[k+j]=lo;boxes[k+3+j]=hi;whole[j]=Math.min(whole[j],lo);whole[3+j]=Math.max(whole[3+j],hi);}
 }
 cached={boxes,whole};rayBounds.set(spans,cached);return cached;
}
function disjoint(a,k,b){return a[k]>b[3]||a[k+1]>b[4]||a[k+2]>b[5]||a[k+3]<b[0]||a[k+4]<b[1]||a[k+5]<b[2];}
export function treeRayEntry(o,z,from,d,max=1){
 if(!damageableTree(o))return Infinity;
 const p=localPoint(o,z,from),q=localPoint(o,z,{x:from.x+d.x,y:from.y+d.y,z:from.z+d.z}),v=sub(q,p),spans=treeDamageSpans(o.treeGraph);
 let best=Infinity;
 // Keep the authoritative path for unusual caller limits, and pad the
 // broad phase so tangent contacts/roots/rotated crowns remain exact.
 if(!Number.isFinite(max)||max<0){
  for(const s of spans)best=Math.min(best,capsuleEntry(p,v,s.a,s.b,Math.max(s.r0,s.r1),Math.min(max,best)));
  return best;
 }
 const end=[p[0]+v[0]*max,p[1]+v[1]*max,p[2]+v[2]*max];
 const query=[Math.min(p[0],end[0])-EPS,Math.min(p[1],end[1])-EPS,Math.min(p[2],end[2])-EPS,Math.max(p[0],end[0])+EPS,Math.max(p[1],end[1])+EPS,Math.max(p[2],end[2])+EPS];
 const {boxes,whole}=capsuleBounds(spans);
 if(disjoint(whole,0,query))return Infinity;
 for(let i=0;i<spans.length;i++){
  if(disjoint(boxes,i*6,query))continue;
  const s=spans[i];best=Math.min(best,capsuleEntry(p,v,s.a,s.b,Math.max(s.r0,s.r1),Math.min(max,best)));
 }
 return best;
}
// One candidate per original edge and vital-base status, not per vertex.
// Sample along the actual rendered curve, including natural terminal tips.
export function treeImpactHits(o,z,point,shape,r,volumeDistance,directContact=false){
 const p=localPoint(o,z,point),hits=new Map();let direct=null,bestContact=Infinity;
 for(const s of treeDamageSpans(o.treeGraph)){
  const count=Math.max(1,Math.ceil(len(sub(s.b,s.a))/.12)),nearest=projection(p,s.a,s.b);
  const samples=[nearest,...Array.from({length:count+1},(_,i)=>i/count)];
  for(const t of samples){
   const q=mix(s.a,s.b,t),radius=s.r0+(s.r1-s.r0)*t,world=worldPoint(o,z,q),surface=len(sub(p,q))-radius;
   const dist=shape==='sphere'?Math.max(0,surface):volumeDistance(point,shape,r,world[0]-radius,world[1]-radius,world[2]-radius,2*radius,2*radius,2*radius);
   const vital=s.root||s.base&&q[2]<=o.treeGraph[0][2]+.15;
   const hit={edge:s.edge,t:s.t0+(s.t1-s.t0)*t,vital,distance:dist,radius,tx:world[0],ty:world[1],tz:world[2]};
   const key=s.edge+':'+vital,previous=hits.get(key);
   if(dist<=r&&(!previous||dist<previous.distance-EPS||Math.abs(dist-previous.distance)<=EPS&&hit.t<previous.t))hits.set(key,hit);
   // Only the actual contacted segment receives the direct-hit exception.
   const contactScore=len(sub(p,q))/Math.max(.013,radius);
   if(directContact&&surface<=.045&&contactScore<bestContact){bestContact=contactScore;direct=hit}
  }
 }
 if(direct)hits.set(direct.edge+':'+direct.vital,{...direct,distance:0,direct:true});
 return [...hits.values()];
}
// Retain the component attached to the original root. A cut interpolates
// within the original edge and substitutes one capped node for it.
export function cutTreeGraph(graph,hits){
 if(!validTreeGraph(graph)||!hits.length)return graph;
 if(hits.some(h=>h.vital))return null;
 const cuts=new Map();
 for(const h of hits)if(h.edge>0&&h.edge<graph.length)cuts.set(h.edge,Math.min(cuts.get(h.edge)??1,clamp(h.t,0,1)));
 if(!cuts.size)return graph;
 const result=[graph[0].slice()],retained=new Map([[0,0]]),lostParents=new Set();
 for(let i=1;i<graph.length;i++){
  const n=graph[i],pi=retained.get(n[4]);if(pi===undefined)continue;
  if(!cuts.has(i)){const next=n.slice();next[4]=pi;retained.set(i,result.length);result.push(next);continue}
  const p=graph[n[4]],t=cuts.get(i),q=mix(p.slice(0,4),n.slice(0,4),t).map(round);
  if(len(sub(q.slice(0,3),p.slice(0,3)))>.101){result.push([...q,pi,'broken',...n.slice(6)])}
  else lostParents.add(pi);
 }
 const parents=new Set(result.slice(1).map(n=>n[4]));
 for(const i of lostParents)if(i>0&&!parents.has(i))result[i][5]='broken';
 if(graph[0][5]!=='broken'&&!result.slice(1).some(n=>n[4]===0&&n[6]!=='root'&&n[2]>result[0][2]+.12))return null;
 return validTreeGraph(result)?result:null;
}
export function resizeDamagedTree(o,graph){
 const x=o.x+o.w/2,y=o.y+o.d/2,extent=treeExtent(graph);
 Object.assign(o,extent,{x:x-extent.w/2,y:y-extent.d/2,treeGraph:graph});
 return o;
}
