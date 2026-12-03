import {activeCell} from './chunk-index.mjs';
import {hasGeneratedTerrain,generatedGroundValue} from './terrain-generator.mjs';
// Natural ground is implicit. Merge identical cells within each chunk, while
// preserving every excavation, floor paint, partial edge and inactive chunk.
export function indexGroundEdits(map){
 const index=new Map();
 for(const dict of [map.floor||{},map.ground||{}])for(const key of Object.keys(dict)){
  const [x,y]=key.split(',').map(Number);if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=map.width||y>=map.height)continue;
  const chunk=Math.floor(x/16)+','+Math.floor(y/16);if(!index.has(chunk))index.set(chunk,new Set());index.get(chunk).add(key);
 }
 return index;
}
// A verified excavation changes only these sparse height keys. The
// index also contains paint keys, so never erase an independently painted cell.
export function patchGroundEditIndex(map,index,columns){
 for(const k of columns){
  const [x,y]=k.split(',').map(Number),id=Math.floor(x/16)+','+Math.floor(y/16);
  let entries=index.get(id);
  if(Object.hasOwn(map.ground||{},k)||Object.hasOwn(map.floor||{},k)){
   if(!entries)index.set(id,entries=new Set());entries.add(k);
  }else if(entries){entries.delete(k);if(!entries.size)index.delete(id);}
 }
 return index;
}
// The portal's two scene cores share only immutable edit indexes. The
// epoch identifies actual content (including floor paint and undo), while
// object identity prevents reuse across player-filtered copies or worlds
// restored from snapshots. Retain at most two revisions/maps in the pool.
export function createGroundEditIndexCache(){
 const recent=new Map();let hits=0,builds=0,patches=0,copiedChunks=0;
 const context=(a,map)=>a?.map===map&&a.ground===map.ground&&a.floor===map.floor&&a.chunks===map.chunks&&a.width===map.width&&a.height===map.height;
 const matches=(a,map,epoch)=>Number.isFinite(epoch)&&context(a,map)&&a.epoch===epoch&&a.blockRevision===(map.blockRevision||0);
 const canPatch=(a,map,epoch,edit)=>{
  const c=edit?.changes;
  return !!(Number.isFinite(epoch)&&context(a,map)&&edit?.map===map&&(edit.impactOnly||edit.manualRemoval||edit.placementOnly)&&edit.from===a.epoch&&edit.to===epoch&&edit.previousBlockRevision===a.blockRevision&&edit.blockRevision===(map.blockRevision||0)&&Array.isArray(c?.groundColumns)&&c.groundColumns.length===c.ground&&c.groundColumns.every(k=>{
   if(typeof k!=='string')return false;
   const [x,y]=k.split(',').map(Number);return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<map.width&&y<map.height&&k===x+','+y;
  }));
 };
 function remember(snapshot){
  if(Number.isFinite(snapshot.epoch)){
   recent.delete(snapshot.map);recent.set(snapshot.map,snapshot);
   while(recent.size>2)recent.delete(recent.keys().next().value);
  }
  return snapshot;
 }
 function read(map,epoch,previous=null,edit=null){
  const cached=recent.get(map),exact=matches(previous,map,epoch)?previous:matches(cached,map,epoch)?cached:null;
  if(exact){hits++;return {snapshot:remember(exact),reused:true};}
  const prior=canPatch(previous,map,epoch,edit)?previous:canPatch(cached,map,epoch,edit)?cached:null;
  let index;
  if(prior){
   const columns=edit.changes.groundColumns;
   // Copy only the affected chunk sets; never mutate an index still
   // referenced by the other core or an in-flight preparation.
   index=columns.length?new Map(prior.index):prior.index;
   const copied=new Set();
   for(const k of columns){
    const [x,y]=k.split(',').map(Number),id=Math.floor(x/16)+','+Math.floor(y/16);
    if(!copied.has(id)){if(index.has(id))index.set(id,new Set(index.get(id)));copied.add(id);}
   }
   if(columns.length)patchGroundEditIndex(map,index,columns);
   patches++;copiedChunks+=copied.size;
  }else{index=indexGroundEdits(map);builds++;}
  const snapshot=remember({map,epoch,blockRevision:map.blockRevision||0,width:map.width,height:map.height,ground:map.ground,floor:map.floor,chunks:map.chunks,index});
  return {snapshot,reused:!!prior};
 }
 return {read,canPatch,matches,stats:()=>({groundIndexSharedHits:hits,groundIndexFullBuilds:builds,groundIndexJournalPatches:patches,groundIndexCopiedChunks:copiedChunks,groundIndexRetainedMaps:recent.size}),clear:()=>recent.clear()};
}
export function greedyGroundCells(values,w,d,x,y,same){
 function partition(transpose){
  const used=new Uint8Array(w*d),rects=[],width=transpose?d:w,depth=transpose?w:d;
  const at=(i,j)=>transpose?i*w+j:j*w+i;
  for(let j=0;j<depth;j++)for(let i=0;i<width;i++){
   const p=at(i,j);if(used[p])continue;
   const value=values[p];let rw=1,rd=1;
   while(i+rw<width&&!used[at(i+rw,j)]&&same(value,values[at(i+rw,j)]))rw++;
   outer:while(j+rd<depth){for(let k=0;k<rw;k++){const q=at(i+k,j+rd);if(used[q]||!same(value,values[q]))break outer;}rd++;}
   for(let v=j;v<j+rd;v++)for(let u=i;u<i+rw;u++)used[at(u,v)]=1;
   rects.push({...value,x:x+(transpose?j:i),y:y+(transpose?i:j),w:transpose?rd:rw,d:transpose?rw:rd});
  }
  return rects;
 }
 const a=partition(false);if(a.length<=1)return a;
 const b=partition(true);return b.length<a.length?b:a;
}
export function groundChunkDescriptor(map,cx,cy,index,previous){
 const x=cx*16,y=cy*16,w=Math.min(16,map.width-x),d=Math.min(16,map.height-y);
 if(w<=0||d<=0||!activeCell(map,x,y))return null;
 if(hasGeneratedTerrain(map)){
  const edits=[...(index.get(cx+','+cy)||[])].sort().map(k=>[k,map.ground?.[k]??null,map.floor?.[k]||'']);
  const winter=map.environment?.season==='winter',signature=JSON.stringify([x,y,w,d,map.terrainGenerator,winter,edits]);
  if(previous?.signature===signature)return previous;
  const values=Array.from({length:w*d},(_,i)=>generatedGroundValue(map,x+i%w,y+Math.floor(i/w),winter));
  const same=(a,b)=>a.height===b.height&&a.type===b.type&&a.paint===b.paint&&a.water===b.water&&a.tint===b.tint&&a.biome===b.biome;
  const rects=greedyGroundCells(values,w,d,x,y,same);
  return {signature,rects,cells:w*d};
 }
 const edits=[...(index.get(cx+','+cy)||[])].sort().map(key=>{const [x,y]=key.split(',').map(Number);return [x,y,Math.max(-16,Math.min(0,map.ground?.[key]??0)),map.floor?.[key]||'']}).filter(e=>e[2]!==0||!!e[3]);
 const winter=map.environment?.season==='winter',signature=JSON.stringify([x,y,w,d,map.environment?.season||'',edits]);
 if(previous?.signature===signature)return previous;
 const rects=[],base={height:0,paint:'',type:winter?3:0};
 if(!edits.length)rects.push({...base,x,y,w,d});
 else {
  const values=new Array(w*d).fill(base);
  for(const [px,py,height,paint]of edits)values[(py-y)*w+px-x]={height,paint,type:height<0?2:paint?1:winter?3:0};
  const used=new Uint8Array(w*d),same=(a,b)=>a.height===b.height&&a.type===b.type&&a.paint===b.paint;
  for(let j=0;j<d;j++)for(let i=0;i<w;i++){
   const at=j*w+i;if(used[at])continue;const value=values[at];let rw=1,rd=1;
   while(i+rw<w&&!used[at+rw]&&same(value,values[at+rw]))rw++;
   outer:while(j+rd<d){for(let k=0;k<rw;k++){const p=(j+rd)*w+i+k;if(used[p]||!same(value,values[p]))break outer}rd++}
   for(let yy=j;yy<j+rd;yy++)used.fill(1,yy*w+i,yy*w+i+rw);
   rects.push({...value,x:x+i,y:y+j,w:rw,d:rd});
  }
 }
 return {signature,rects,cells:w*d};
}
