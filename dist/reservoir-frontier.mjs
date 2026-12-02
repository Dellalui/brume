import {naturalTerrainAt} from './terrain-generator.mjs';
import {minBlockHeight,maxGroundHeight} from './vertical-limits.mjs';
// Exact geometric prefilter for reservoir-flood's edited-edge seed scan.
// A candidate can still be blocked by solids, roofs or other liquid.
// Keep the original sorted edit order and run/propagation solver.
const EPS=1e-6,DIRS=[[1,0],[-1,0],[0,1],[0,-1]],key=(x,y)=>x+','+y;
export function reservoirFrontier(map,W,prior=null,changed=null){
 const incremental=prior instanceof Set&&Array.isArray(changed),candidates=incremental?prior:new Set(),samples=new Map();
 const ground=map.ground||{};
 // This prefilter needs only the exact heights and water head. Avoid
 // allocating biome/material/paint descriptors and fetching raw terrain twice.
 const lo=minBlockHeight(map),hi=maxGroundHeight(map);
 const sample=(x,y)=>{const k=key(x,y);if(!samples.has(k)){
  let value=null;if(W.activeCell(map,x,y)){const base=naturalTerrainAt(map,x,y),edit=ground[k],height=Number.isFinite(edit)?Math.max(lo,Math.min(hi,edit)):base.height;value={height,water:base.water!==null&&height<base.water?base.water:null,baseHeight:base.height};}
  samples.set(k,value);
 }return samples.get(k);};
 const wet=g=>g&&Number.isFinite(g.water)&&g.height<g.water-EPS;
 function seed(w,d,x,y){
  if(!wet(w)||!d||wet(d)||d.height>=w.water-EPS||!Object.hasOwn(ground,key(x,y)))return false;
  return d.height<d.baseHeight-EPS;
 }
 const dirty=new Set();
 if(incremental){for(const k of changed){const [x,y]=k.split(',').map(Number);dirty.add(k);for(const [dx,dy]of DIRS)dirty.add(key(x+dx,y+dy));}}
 else for(const k of Object.keys(ground))dirty.add(k);
 // Group the full scan spatially: the generator caches only a bounded
 // number of chunks. Candidate order is irrelevant (flood sorts it).
 let ordered=dirty;
 if(!incremental){const bins=new Map();for(const k of dirty){const [x,y]=k.split(',').map(Number),id=key(Math.floor(x/16),Math.floor(y/16));let list=bins.get(id);if(!list)bins.set(id,list=[]);list.push(k);}ordered=(function*(){for(const list of bins.values()){samples.clear();yield* list;}})();}
 let checked=0;
 for(const k of ordered){
  candidates.delete(k);if(!Object.hasOwn(ground,k))continue;
  const [x,y]=k.split(',').map(Number);if(!Number.isInteger(x)||!Number.isInteger(y))continue;
  const a=sample(x,y);if(!a)continue;checked++;
  for(const [dx,dy]of DIRS){
   const nx=x+dx,ny=y+dy,b=sample(nx,ny);
   if(seed(a,b,nx,ny)||seed(b,a,x,y)){candidates.add(k);break;}
  }
 }
 return {candidates,checked,incremental};
}

// The geometric bank frontier is independent of solid voxels, object
// visibility, lights, paint and undo history. Its own exact ground snapshot
// survives a rejected destruction journal. Unknown edits still compare ALL
// own ground values, but sample only the changed columns and their halo.
export const reservoirGeometryKey=map=>JSON.stringify([map.width,map.height,map.worldType,map.chunks,map.terrainGenerator]);
const canonical=k=>{const [x,y]=k.split(',').map(Number);return Number.isInteger(x)&&Number.isInteger(y)&&key(x,y)===k;};
export function updateReservoirFrontier(map,W,previous=null,changed=null,geometry=reservoirGeometryKey(map)){
 const ground=map.ground||{},same=previous?.geometry===geometry&&previous.generator===map.terrainGenerator&&previous.canonical;
 let mode='full',values,dirty=null,valid=true,diffReads=0;
 if(same){
  values=previous.values;dirty=new Set();
  if(Array.isArray(changed)&&changed.every(canonical)){mode='journal';for(const k of changed)dirty.add(k);}
  else{
   mode='diff';
   for(const k of Object.keys(ground)){diffReads++;if(!values.has(k)){if(!canonical(k)){valid=false;break;}dirty.add(k);}else if(!Object.is(values.get(k),ground[k]))dirty.add(k);}
   if(valid)for(const k of values.keys()){diffReads++;if(!Object.hasOwn(ground,k))dirty.add(k);}
  }
  if(valid){for(const k of dirty){if(Object.hasOwn(ground,k))values.set(k,ground[k]);else values.delete(k);}
   const updated=reservoirFrontier(map,W,previous.candidates,[...dirty]);return {...updated,geometry,generator:map.terrainGenerator,values,canonical:true,mode,diffReads,changed:dirty.size};
  }
 }
 values=new Map();for(const k of Object.keys(ground)){values.set(k,ground[k]);if(!canonical(k))valid=false;}
 const updated=reservoirFrontier(map,W);return {...updated,geometry,generator:map.terrainGenerator,values,canonical:valid,mode:'full',diffReads,changed:values.size};
}
