import {liquidVolumeAt} from './liquid-flow.mjs';
import {hasGeneratedTerrain,generatedGroundValue} from './terrain-generator.mjs';
import {NATURAL_WATER_LEVEL} from './water-reflection.mjs';
// Camera coordinates use the actual filled volume, not a test against
// global sea level. The procedural sea is an implicit column interval;
// it is never expanded into blocks or added to the simulation queue.
export function liquidMediumAt(map,W,result,x,y,z,slice=Infinity,mode='mj'){
 if(![x,y,z].every(Number.isFinite)||!W.activeCell(map,Math.floor(x),Math.floor(y)))return null;
 const explicit=liquidVolumeAt(result,x,y,z,slice);
 const natural=()=>{
  if(!hasGeneratedTerrain(map))return null;
  const g=generatedGroundValue(map,x,y),top=g.water===null?null:Math.min(slice,g.water+NATURAL_WATER_LEVEL);
  if(top===null||!Number.isFinite(top)||z<g.height||z>=top-.0001)return null;
  const block=W.blockAt(map,x,y,z);
  if(block&&block!=='water'&&block!=='lava'&&W.BLOCKS[block]?.solid!==false)return null;
  return {kind:'water',bottom:g.height,surface:top,natural:true};
 };
 const fluid=explicit||natural();
 if(!fluid)return null;
 if(mode!=='mj'&&map.fog?.includes(Math.floor(x)+','+Math.floor(y)))return null;
 const water=fluid.kind==='water',style=fluid.style;
 // Bound the path through small pools and falling columns. For the
 // implicit sea use a bounded optical distance, without scanning chunks.
 let bounds=[-80,-80,80,80];
 if(explicit){
  const ix=Math.floor(x),iy=Math.floor(y);
  const reach=(dx,dy)=>{let n=0;while(n<12){const q=liquidVolumeAt(result,ix+.5+(n+1)*dx,iy+.5+(n+1)*dy,z,slice);if(q?.kind!==fluid.kind)break;n++;}return n;};
  bounds=[ix-reach(-1,0)-x,iy-reach(0,-1)-y,ix+1+reach(1,0)-x,iy+1+reach(0,1)-y];
 }
 return {...fluid,color:style?.colorB||(water?'#3e7582':'#a53717'),density:water?(style?.opacity==null?.17:.09+.17*style.opacity):1.25,bounds};
}
