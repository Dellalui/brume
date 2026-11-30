import * as W from './world.mjs';
const states=new WeakMap(),MAX_BYTES=8*1024*1024;
function stateFor(map,create=false){
 let s=states.get(map);
 if(s&&(s.generator!==map.terrainGenerator||s.blocks!==map.blocks)){states.delete(map);s=null;}
 if(!s&&create){s={generator:map.terrainGenerator,blocks:map.blocks,records:new Map(),bytes:0,released:0,pinned:0};states.set(map,s);}
 return s;
}
const id=(x,y)=>x+','+y;
function forget(s,k,pin=false){const r=s.records.get(k);if(!r)return;s.records.delete(k);s.bytes-=r.bytes;if(pin)s.pinned++;}
function unpack(record){
 const {x,y,data,palette}=record,columns=new Map();
 for(let i=0;i<data.length;i+=5){const a=x+data[i],b=y+data[i+1],z=data[i+2]/2,k=id(a,b),cell={x:a,y:b,z,height:data[i+3]/2,material:palette[data[i+4]]};let list=columns.get(k);if(!list)columns.set(k,list=[]);list.push(cell);}
 return columns;
}
function pristine(map,record,columns){
 for(let i=0;i<record.footprint.length;i+=2){
  const x=record.x+record.footprint[i],y=record.y+record.footprint[i+1],k=id(x,y),live=map.blocks?.[k]||{},expected=columns.get(k)||[];
  if(!W.activeCell(map,x,y)||map.ground?.[k]!==undefined||map.floor?.[k]!==undefined||Object.keys(live).length!==expected.length)return false;
  for(const b of expected)if(b.z<W.minBlockHeight(map)||b.z+b.height>W.maxBlockHeight(map)||live[b.z]!==b.material||W.blockSize(map,x,y,b.z)!==b.height||map.blockGroups?.[k+','+b.z]!=null||map.blockActivations?.[k+','+b.z]!==undefined)return false;
 }
 // Do not release supports beneath objects, actors or constructions, even
 // if none of the original voxels was explicitly edited.
 for(const o of map.objects||[]){const a=W.bounds(o);if(a.x>=record.maxX||a.y>=record.maxY||a.x+a.w<=record.minX||a.y+a.h<=record.minY)continue;
  for(const k of columns.keys()){const [x,y]=k.split(',').map(Number);if(a.x<x+1&&a.x+a.w>x&&a.y<y+1&&a.y+a.h>y)return false;}
 }
 return true;
}
export function rememberNaturalBlockTree(map,site,layout,placed){
 if(!layout?.blocks?.length||!placed?.length||placed.length!==layout.safe.length)return false;
 const accepted=new Set(placed.map(b=>[b.x,b.y,b.z].join(',')));
 // Missing underground cells are deterministic. Any other obstruction
 // might encode a user edit, so pin the entire tree instead.
 if(layout.blocks.some(b=>!accepted.has([b.x,b.y,b.z].join(','))&&!(b.z<W.groundAt(map,b.x,b.y))))return false;
 const x=Math.floor(site.x),y=Math.floor(site.y),palette=[],data=new Int32Array(placed.length*5),keys=new Set(),foot=[];
 for(const b of layout.blocks){const k=id(b.x,b.y);if(!keys.has(k)){keys.add(k);foot.push(b.x-x,b.y-y);}}
 for(let i=0;i<placed.length;i++){const b=placed[i];let m=palette.indexOf(b.material);if(m<0){m=palette.length;palette.push(b.material);}data.set([b.x-x,b.y-y,b.z*2,b.height*2,m],i*5);}
 const footprint=Int32Array.from(foot),xs=foot.filter((_,i)=>i%2===0),ys=foot.filter((_,i)=>i%2===1),record={site:{...site},x,y,palette,data,footprint,minX:x+Math.min(...xs),maxX:x+Math.max(...xs)+1,minY:y+Math.min(...ys),maxY:y+Math.max(...ys)+1,bytes:data.byteLength+footprint.byteLength};
 if(!pristine(map,record,unpack(record)))return false;
 const s=stateFor(map,true),k=id(x,y);forget(s,k);
 while(s.records.size&&s.bytes+record.bytes>MAX_BYTES)forget(s,s.records.keys().next().value,true);
 if(record.bytes>MAX_BYTES)return false;s.records.set(k,record);s.bytes+=record.bytes;return true;
}
export function releaseNaturalBlockTrees(map,centers,{radius=64,maxTrees=1,maxChecks=16,canRelease=()=>true,allowRelease=()=>true,unclaim=()=>{}}={}){
 const s=stateFor(map),removedVoxels=[],changedChunks=new Set();let removed=0;
 if(!s||!centers.length)return {removed,removedVoxels,changedChunks:[]};
 const checks=Math.min(maxChecks,s.records.size);
 for(let n=0;n<checks&&removed<maxTrees;n++){
  const [k,r]=s.records.entries().next().value;s.records.delete(k);s.records.set(k,r);
  if(centers.some(p=>Math.hypot(Math.max(r.minX-p.x,0,p.x-r.maxX),Math.max(r.minY-p.y,0,p.y-r.maxY))<=radius))continue;
  let outside=true;for(let i=0;i<r.footprint.length;i+=2)if(!canRelease(r.x+r.footprint[i]+.5,r.y+r.footprint[i+1]+.5)){outside=false;break;}if(!outside)continue;
  const columns=unpack(r);
  if(!pristine(map,r,columns)||!allowRelease(r.site,columns)){forget(s,k,true);continue;}
  // All checks finish before any mutation. A failed verification never
  // causes a partial eviction or a resurrected edited tree.
  for(const list of columns.values())for(const b of list){if(W.setBlock(map,b.x,b.y,b.z,null,b.height))removedVoxels.push([b.x,b.y,b.z].join(','));}
  const chunk=unclaim(r.site);if(chunk)changedChunks.add(chunk);
  forget(s,k);s.released++;removed++;
 }
 return {removed,removedVoxels,changedChunks:[...changedChunks]};
}
export function naturalBlockResidencyStats(map){const s=stateFor(map);return {naturalBlockResidentTrees:s?.records.size||0,naturalBlockResidentJournalBytes:s?.bytes||0,naturalBlockReleasedTrees:s?.released||0,naturalBlockPinnedTrees:s?.pinned||0};}
