import {generatedGroundValue,naturalTerrainAt} from './terrain-generator.mjs';
// Exact geometric prefilter for reservoir-flood's edited-edge seed scan.
// A candidate can still be blocked by solids, roofs or other liquid.
// Keep the original sorted edit order and run/propagation solver.
const EPS=1e-6,DIRS=[[1,0],[-1,0],[0,1],[0,-1]],key=(x,y)=>x+','+y;
export function reservoirFrontier(map,W,prior=null,changed=null){
 const incremental=prior instanceof Set&&Array.isArray(changed),candidates=incremental?prior:new Set(),samples=new Map(),base=new Map();
 const ground=map.ground||{};
 const sample=(x,y)=>{const k=key(x,y);if(!samples.has(k))samples.set(k,W.activeCell(map,x,y)?generatedGroundValue(map,x,y):null);return samples.get(k);};
 const wet=g=>g&&Number.isFinite(g.water)&&g.height<g.water-EPS;
 function seed(w,d,x,y){
  if(!wet(w)||!d||wet(d)||d.height>=w.water-EPS||!Object.hasOwn(ground,key(x,y)))return false;
  const k=key(x,y);if(!base.has(k))base.set(k,naturalTerrainAt(map,x,y).height);
  return d.height<base.get(k)-EPS;
 }
 const dirty=new Set();
 if(incremental){for(const k of changed){const [x,y]=k.split(',').map(Number);dirty.add(k);for(const [dx,dy]of DIRS)dirty.add(key(x+dx,y+dy));}}
 else for(const k of Object.keys(ground))dirty.add(k);
 let checked=0;
 for(const k of dirty){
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
