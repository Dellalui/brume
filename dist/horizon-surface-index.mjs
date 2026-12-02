// Exact, revision-aware surface edit index. Parse coordinates and sort
// each sparse 16-cell bin once, not once for every camera chunk crossing.
// Tokens represent full serialized content, never a probabilistic hash.
const sources=new WeakMap();
let serial=0,builds=0,patches=0,hits=0,entriesRead=0,queryBins=0,queryCells=0;
const id=(x,y)=>Math.floor(x/16)+','+Math.floor(y/16);
const compare=(a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:a[1]<b[1]?-1:a[1]>b[1]?1:0;
const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
function coords(k){const [x,y]=k.split(',').map(Number);return [x,y];}
function exactToken(bin,items){
 const key=JSON.stringify(items.map(r=>r.slice(0,3))),old=bin.tokens.get(key);
 if(old!==undefined){bin.tokens.delete(key);bin.tokens.set(key,old);return old;}
 const token=++serial;bin.tokens.set(key,token);
 // Forgetting a signature can only trigger an extra rebuild.
 while(bin.tokens.size>8)bin.tokens.delete(bin.tokens.keys().next().value);
 return token;
}
function makeBin(key,items,previous){
 items.sort(compare);const [cx,cy]=key.split(',').map(Number),bin={key,cx,cy,items,tokens:previous?.tokens||new Map()};
 bin.full=exactToken(bin,items);return bin;
}
function snapshot(opts,structural,block){
 const m=opts.map,epoch=opts.terrainEpoch,old=sources.get(m),same=old&&old.ground===m.ground&&old.floor===m.floor;
 if(same&&Number.isFinite(epoch)&&old.epoch===epoch&&old.block===block&&old.structural===structural){hits++;return old;}
 const edit=opts.impactEdit;
 const canPatch=same&&edit?.impactOnly&&edit.map===m&&edit.from===old.epoch&&edit.to===epoch&&edit.previousBlockRevision===old.block&&edit.previousStructuralBuildRevision===old.structural&&edit.blockRevision===block&&edit.buildRevision===(m.buildRevision||0)&&Array.isArray(edit.changes.groundColumns)&&edit.changes.groundColumns.length===edit.changes.ground&&edit.changes.groundColumns.every(k=>coords(k).every(Number.isInteger));
 let bins;
 if(canPatch){
  bins=new Map(old.bins);const dirty=new Map();
  for(const k of edit.changes.groundColumns){const [x,y]=coords(k),b=id(x,y);let set=dirty.get(b);if(!set)dirty.set(b,set=new Set());set.add(k);}
  for(const [key,keys]of dirty){
   const previous=bins.get(key),items=(previous?.items||[]).filter(r=>r[0]!=='height'||!keys.has(r[1]));
   for(const k of keys)if(Object.hasOwn(m.ground||{},k)){const [x,y]=coords(k);items.push(['height',k,m.ground[k],x,y]);}
   if(items.length)bins.set(key,makeBin(key,items,previous));else bins.delete(key);
  }
  patches++;
 }else{
  const raw=new Map();builds++;
  for(const [label,dict]of [['height',m.ground],['paint',m.floor]])for(const [k,value]of Object.entries(dict||{})){
   entriesRead++;const [x,y]=coords(k);if(!Number.isFinite(x)||!Number.isFinite(y))continue;
   const b=id(x,y);let items=raw.get(b);if(!items)raw.set(b,items=[]);items.push([label,k,value,x,y]);
  }
  bins=new Map();for(const [key,items]of raw)bins.set(key,makeBin(key,items,old?.bins.get(key)));
 }
 const ordered=[...bins.values()].sort((a,b)=>a.cx-b.cx||a.cy-b.cy);
 const next={epoch,block,structural,ground:m.ground,floor:m.floor,bins,ordered};sources.set(m,next);return next;
}
export function horizonSurfaceEditTokens(opts,v,radius,structural,block){
 const {ordered}=snapshot(opts,structural,block),limit=radius+16,x0=v.origin.x-limit,x1=v.origin.x+limit,y0=v.origin.y-limit,y1=v.origin.y+limit,out=[];
 const aligned=v.chunkAligned===true&&v.chunks instanceof Set;
 for(const bin of ordered){
  const x=bin.cx*16,y=bin.cy*16;
  if(x>x1||x+16<=x0||y>y1||y+16<=y0)continue;
  queryBins++;
  if(aligned){
   const resident=v.chunks.has(bin.key);
   if(resident&&dirs.every(([dx,dy])=>v.chunks.has((bin.cx+dx)+','+(bin.cy+dy))))continue;
   if(!resident&&x>=x0&&x+16<=x1&&y>=y0&&y+16<=y1){out.push([bin.key,bin.full]);continue;}
  }
  // Seam bins and clipped outer bins still use exactly the old predicate.
  const relevant=bin.items.filter(r=>{
   queryCells++;const x=r[3],y=r[4];
   return x>=x0&&x<=x1&&y>=y0&&y<=y1&&(!v.cell(x,y)||r[0]==='height'&&dirs.some(([dx,dy])=>!v.cell(x+dx,y+dy)));
  });
  if(relevant.length)out.push([bin.key,relevant.length===bin.items.length?bin.full:exactToken(bin,relevant)]);
 }
 return out;
}
// Keep the index synchronized even when the horizon's current key is
// retained by a verified local journal.
export function retainHorizonSurfaceIndex(opts,structural,block){if(sources.has(opts.map))snapshot(opts,structural,block);}
export const horizonSurfaceIndexStats=()=>({horizonSurfaceIndexBuilds:builds,horizonSurfaceIndexPatches:patches,horizonSurfaceIndexHits:hits,horizonSurfaceIndexEntriesRead:entriesRead,horizonSurfaceIndexQueryBins:queryBins,horizonSurfaceIndexQueryCells:queryCells});
