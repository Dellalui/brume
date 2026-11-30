// A conservative, CPU-side analogue of cluster-based rendering. Spatial
// instance batches use Three's per-camera frustum tests (including shadow
// cameras); no main-camera visibility flag can accidentally hide shadows.
export function forestClusterSize(mode,level='max'){
 // Coarse templates have few triangles: larger world-aligned groups
 // trade a little frustum precision for many fewer material draws.
 if(mode==='hierarchical')return ({max:128,high:128,low:256,far:256,distant:512,silhouette:512,horizon:1024,extreme:1024})[level]||256;
 return mode==='adaptive'?128:['64','128','256'].includes(mode)?Number(mode):0;
}
export function forestClusterAddress(x,y,size){
 if(!size)return {key:'global',x:0,y:0};
 const i=Math.floor(x/size),j=Math.floor(y/size);
 return {key:i+','+j,x:i*size,y:j*size};
}
// Project the largest tree in a batch using the nearest possible point of
// its bounding sphere. This intentionally overestimates detail at edges.
export function projectedForestHeight(height,depth,radius,projectionY,viewportHeight,perspective=true){
 const scale=Math.abs(projectionY)*Math.max(1,viewportHeight)*.5;
 if(!perspective)return height*scale;
 return height*scale/Math.max(.01,depth-radius);
}
// Four levels retain the same real growth graph and leaf-card family.
// Hysteresis avoids toggling when the projected size fluctuates by a pixel.
export const FOREST_CLUSTER_LEVELS=['max','low','far','distant'];
const thresholds=[110,45,18];
export function forestClusterLOD(pixels,previous=null){
 let level=FOREST_CLUSTER_LEVELS.indexOf(previous);
 if(level<0){level=thresholds.findIndex(t=>pixels>=t);return FOREST_CLUSTER_LEVELS[level<0?3:level];}
 while(level>0&&pixels>=thresholds[level-1]*1.15)level--;
 while(level<3&&pixels<thresholds[level]*.85)level++;
 return FOREST_CLUSTER_LEVELS[level];
}
// Count what a camera draw actually submits, not the number of instances
// stored in a buffer. Material groups may produce several draws per mesh.
export function forestDrawTriangles(mesh,geometry,group=null){
 const n=geometry.index?.count??geometry.attributes.position.count;
 const start=Math.max(0,geometry.drawRange.start,group?.start??0);
 const end=Math.min(n,geometry.drawRange.start+geometry.drawRange.count,group?group.start+group.count:Infinity);
 return Math.max(0,Math.floor((end-start)/3))*(mesh.isInstancedMesh?mesh.count:geometry.isInstancedBufferGeometry?geometry.instanceCount:1);
}

// Keep the same buffer slot for every surviving world instance whenever its
// previous index is inside the new active prefix. Order changes, insertion
// and deletion must not cause a full rewrite of a dense GPU buffer.
// Keys must be unique within a batch; duplicate keys fall back to the
// original order, preserving all instances even for malformed input.
export function retainInstanceSlots(previous,desired,keyOf){
 if(!previous.length||!desired.length)return desired;
 const n=desired.length,limit=Math.min(previous.length,n);
 let aligned=true;
 for(let i=0;i<limit;i++)if(keyOf(previous[i])!==keyOf(desired[i])){aligned=false;break;}
 if(aligned)return desired;
 const remaining=new Map();
 for(const item of desired)remaining.set(keyOf(item),item);
 if(remaining.size!==n)return desired;
 const next=new Array(n);
 for(let i=0;i<limit;i++){
  const k=keyOf(previous[i]),item=remaining.get(k);
  if(item!==undefined){next[i]=item;remaining.delete(k);}
 }
 const iter=remaining.values();
 for(let i=0;i<n;i++)if(next[i]===undefined)next[i]=iter.next().value;
 return next;
}

// A fixed-geometry forest cannot use a triangle LOD. Budget complete tree
// templates instead: reserve nearby sites, distribute the remaining cost
// across world patches without changing tree shape or the world seed.
export function blockForestTriangleBudget(quality,near=false){
 const far={extreme:240000,low:420000,normal:720000,high:1200000,max:Infinity}[quality]??720000;
 return near?Math.min(600000,far):far;
}
export function selectBlockForestEntries(entries,origin,budget,nearRadius=96){
 if(!Number.isFinite(budget))return entries;
 let remaining=Math.max(0,budget);const selected=[],patches=new Map();
 const choose=e=>{const cost=e.template.triangles;if(cost>remaining)return false;remaining-=cost;selected.push(e);return true;};
 const ordered=entries.slice().sort((a,b)=>a.dist-b.dist||a.s.x-b.s.x||a.s.y-b.s.y);
 for(const e of ordered){
  if(e.dist<=nearRadius){choose(e);continue;}
  const x=Math.floor(e.s.x/96),y=Math.floor(e.s.y/96),key=x+','+y;
  let p=patches.get(key);if(!p){p={entries:[],cursor:0,dist:Math.hypot((x+.5)*96-origin.x,(y+.5)*96-origin.y)};patches.set(key,p);}p.entries.push(e);
 }
 const bins=[...patches.values()].sort((a,b)=>a.dist-b.dist);
 for(const p of bins)p.entries.sort((a,b)=>{
  const rank=s=>((Math.imul(Math.floor(s.x),73856093)^Math.imul(Math.floor(s.y),19349663))>>>0);
  return rank(a.s)-rank(b.s)||a.dist-b.dist;
 });
 let live=bins;
 while(live.length&&remaining>0){
  const next=[];
  for(const p of live){if(p.cursor<p.entries.length)choose(p.entries[p.cursor++]);if(p.cursor<p.entries.length)next.push(p);}
  live=next;
 }
 return selected;
}
