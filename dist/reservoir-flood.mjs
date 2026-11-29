// Natural reservoirs are implicit columns, not millions of source voxels.
// Re-open their hydraulic frontier wherever an edited column meets water.
// Fill connected free intervals below the reservoir head, respecting solid
// geometry and half-block openings. The generated reservoir itself is fixed.
const EPS=1e-6,DIRS=[[1,0],[-1,0],[0,1],[0,-1]],key=(x,y)=>x+','+y;
export const MAX_RESERVOIR_RUNS=12000;
export function deriveReservoirFlood({edits,active,naturalAt,blockedAt,limit=MAX_RESERVOIR_RUNS,touch=()=>{},canSeed=()=>true}){
 const samples=new Map(),runCache=new Map(),blockedCache=new Map(),byHead=new Map(),filled=new Map(),cells=[];
 const spansAt=(x,y)=>{const k=key(x,y);if(!blockedCache.has(k))blockedCache.set(k,blockedAt(x,y));return blockedCache.get(k);};
 let visits=0,limited=false;
 const sample=(x,y)=>{
  const k=key(x,y);if(!samples.has(k))samples.set(k,active(x,y)?naturalAt(x,y):null);
  return samples.get(k);
 };
 const wet=p=>p&&Number.isFinite(p.water)&&p.height<p.water-EPS;
 function runs(x,y,head){
  const k=key(x,y)+'|'+head;if(runCache.has(k))return runCache.get(k);
  const p=sample(x,y);if(!p||p.height>=head-EPS){const none=[];runCache.set(k,none);return none;}
  const lo=Math.ceil((p.height-EPS)*2)/2,hi=Math.floor((head+EPS)*2)/2,spans=[];
  let at=lo;
  for(const [a,b]of spansAt(x,y).map(([a,b])=>[Math.floor((a+EPS)*2)/2,Math.ceil((b-EPS)*2)/2]).filter(([a,b])=>a<hi-EPS&&b>lo+EPS).sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
   if(a>at+EPS)spans.push({x,y,lo:at,hi:Math.min(a,hi),head});
   at=Math.max(at,b);if(at>=hi-EPS)break;
  }
  if(at<hi-EPS)spans.push({x,y,lo:at,hi,head});
  runCache.set(k,spans);return spans;
 }
 const intersects=(a,b)=>Math.min(a.hi,b.hi)-Math.max(a.lo,b.lo)>EPS;
 function seed(wx,wy,dx,dy){
  const w=sample(wx,wy),d=sample(dx,dy);
  if(!wet(w)||!d||wet(d)||d.height>=w.water-EPS||!canSeed(wx,wy,dx,dy))return;
  touch(wx,wy);touch(dx,dy);
  const source=runs(wx,wy,w.water);if(!source.length)return;
  for(const r of runs(dx,dy,w.water)){
   if(!source.some(s=>intersects(s,r)))continue;
   if(!byHead.has(w.water))byHead.set(w.water,new Set());
   byHead.get(w.water).add(r);
  }
 }
 // Only edited edges can open a previously dry basin; a virgin world
 // retains exactly its procedural water, without scanning its coastline.
 for(const k of [...new Set(edits)].sort()){
  const [x,y]=k.split(',').map(Number);
  if(!Number.isInteger(x)||!Number.isInteger(y)||!sample(x,y))continue;
  for(const [dx,dy]of DIRS){seed(x,y,x+dx,y+dy);seed(x+dx,y+dy,x,y);}
 }
 // Higher reservoirs take precedence where two opened basins overlap.
 // Each accepted interval is a newly connected source for its neighbours.
 outer:for(const [head,starts]of [...byHead].sort((a,b)=>b[0]-a[0])){
  const queue=[...starts],seen=new Set(queue);
  for(let i=0;i<queue.length;i++){
   const r=queue[i],k=key(r.x,r.y);visits++;
   if((filled.get(k)||[]).some(a=>a.lo<=r.lo+EPS&&a.hi>=r.hi-EPS))continue;
   if(cells.length>=limit){limited=true;break outer;}
   if(!filled.has(k))filled.set(k,[]);filled.get(k).push(r);
   // Water under a roof at the reservoir head has no exposed interface.
   const exposed=Math.abs(r.hi-head)<EPS&&!spansAt(r.x,r.y).some(([lo,hi])=>lo<=head+EPS&&hi>head+EPS);
   cells.push({x:r.x,y:r.y,z:r.lo,h:r.hi-r.lo,renderH:r.hi-r.lo,kind:'water',source:false,naturalSpill:true,spillTop:exposed,reservoirHead:head});
   for(const [dx,dy]of DIRS){
    const x=r.x+dx,y=r.y+dy;touch(x,y);const p=sample(x,y);
    // Existing natural water already has its own implicit surface. Never
    // duplicate its volume or raise an entire lower ocean to a lake level.
    if(!p||wet(p)||p.height>=head-EPS)continue;
    for(const n of runs(x,y,head))if(!seen.has(n)&&intersects(r,n)){seen.add(n);queue.push(n);}
   }
  }
 }
 return {cells,columns:filled.size,runs:cells.length,visits,limited};
}
