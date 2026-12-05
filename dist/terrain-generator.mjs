import {minBlockHeight,maxGroundHeight} from './vertical-limits.mjs';
import FastNoiseLite from './vendor/fast-noise-lite.mjs';
import {BIOMES,sampleBiomeTerrain} from './terrain-biomes.mjs';
export {BIOMES} from './terrain-biomes.mjs';
// Natural columns are implicit solid heightfields; edits override the absolute
// surface height. Versions 1 through 4 remain stable for saved worlds.
export const GENERATOR_VERSION=5;
export const MAX_OCEAN_DEPTH=128,MAX_MOUNTAIN_HEIGHT=256;
export const LANDMASS_SCALE=16;
export const TERRAIN_PRESETS=Object.freeze([
 {id:'continents',label:'Continents',scale:420,landmass:20,ocean:45,relief:65,roughness:45,lakes:30},
 {id:'archipelago',label:'Archipels',scale:250,landmass:16,ocean:62,relief:50,roughness:55,lakes:15},
 {id:'mountains',label:'Montagnes',scale:220,landmass:8,ocean:12,relief:100,roughness:65,lakes:20},
 {id:'plains',label:'Grandes plaines',scale:420,landmass:12,ocean:15,relief:22,roughness:25,lakes:35},
 {id:'lakes',label:'Pays des lacs',scale:240,landmass:8,ocean:25,relief:38,roughness:35,lakes:85}
].map(p=>Object.freeze({...p,oceanDepth:MAX_OCEAN_DEPTH,mountainHeight:MAX_MOUNTAIN_HEIGHT,biomeScale:6,temperature:50,humidity:50,erosion:65,rivers:p.id==='lakes'?65:35,vegetation:80})));
const LEGACY_PRESETS=TERRAIN_PRESETS.map(p=>p.id==='continents'?{...p,scale:320}:p.id==='archipelago'?{...p,scale:150,ocean:68}:p);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
const number=(v,d,a,b)=>v!==''&&v!==null&&Number.isFinite(Number(v))?clamp(Math.round(Number(v)),a,b):d;
export function hashSeed(seed){let h=2166136261;for(const c of String(seed)){h=Math.imul(h^c.charCodeAt(0),16777619)}return h|0}
export const GENERATION_DEBUG_KEYS=Object.freeze(["terrain","trees","vegetation","ocean","lakes","rivers","shadows","reflections"]);
export function normalizeGeneration(input={}){
 const version=[1,2,3,4].includes(input.version)?input.version:GENERATOR_VERSION,presets=version===1?LEGACY_PRESETS:TERRAIN_PRESETS;
 const p=presets.find(p=>p.id===input.preset)||presets[0];
 const debug=Object.fromEntries(GENERATION_DEBUG_KEYS.filter(k=>input.debug?.[k]===false).map(k=>[k,false]));
 return {version,...(version>=5&&['blocks','organic'].includes(input.treeMode)?{treeMode:input.treeMode}:{}),...(version>=5&&Object.keys(debug).length?{debug}:{}),preset:input.preset==='custom'?'custom':p.id,seed:String(input.seed??'brume').slice(0,100),scale:number(input.scale,p.scale,48,1200),...(version>=3?{landmass:number(input.landmass,p.landmass,4,32)}:{}),...(version>=4?{oceanDepth:number(input.oceanDepth,p.oceanDepth,12,MAX_OCEAN_DEPTH),mountainHeight:number(input.mountainHeight,p.mountainHeight,24,MAX_MOUNTAIN_HEIGHT)}:{}),...(version>=5?{biomeScale:number(input.biomeScale,p.biomeScale,2,24),temperature:number(input.temperature,p.temperature,0,100),humidity:number(input.humidity,p.humidity,0,100),erosion:number(input.erosion,p.erosion,0,100),rivers:number(input.rivers,p.rivers,0,100),vegetation:number(input.vegetation,p.vegetation,0,100)}:{}),ocean:number(input.ocean,p.ocean,0,100),relief:number(input.relief,p.relief,0,100),roughness:number(input.roughness,p.roughness,0,100),lakes:number(input.lakes,p.lakes,0,100),originX:number(input.originX,0,0,262144),originY:number(input.originY,0,0,262144),offsetX:number(input.offsetX,0,-1000000,1000000),offsetY:number(input.offsetY,0,-1000000,1000000)};
}
export const hasGeneratedTerrain=map=>[1,2,3,4,GENERATOR_VERSION].includes(map?.terrainGenerator?.version);
const landmassFactor=g=>g.version===1?1:g.version===2?4:number(g.landmass,LANDMASS_SCALE,4,32);
export const landmassScale=g=>g.scale*landmassFactor(g);
const contexts=new WeakMap();
function noise(seed,freq,octaves=1,ridged=false){
 const n=new FastNoiseLite(seed);n.SetNoiseType(FastNoiseLite.NoiseType.OpenSimplex2);n.SetFrequency(freq);
 if(octaves>1){n.SetFractalType(ridged?FastNoiseLite.FractalType.Ridged:FastNoiseLite.FractalType.FBm);n.SetFractalOctaves(octaves)}
 return n;
}
function context(g){
 let c=contexts.get(g);if(c)return c;
 const s=hashSeed(g.seed),f=1/g.scale,legacy=g.version===1,coastFrequency=legacy?f:f/landmassFactor(g);
 // Macro noise controls land/sea; regional and detail noise still control
 // relief at their original frequencies. Fewer macro octaves avoid splitting
 // every coast into a chain of miniature islands.
 c={continent:noise(s,coastFrequency,legacy?3:2),warpX:noise(s^0x1a2b3c4d,coastFrequency*1.2,2),warpY:noise(s^0x4a6e2f13,coastFrequency*1.2,2),hills:noise(s^0x235fa0d1,f*4,3),ridge:noise(s^0x71b49a23,f*2.8,4,true),basin:noise(s^0x565a3301,f*3.5,2),detail:noise(s^0x33761b22,f*22,2),chunks:new Map()};
 if(g.version>=5){const climate=f/(g.biomeScale??6);Object.assign(c,{temperature:noise(s^0x6c91a741,climate,2),humidity:noise(s^0x52ad1b97,climate*1.25,2),erosion:noise(s^0x1f96783b,f*.7,2),mountains:noise(s^0x34d02e19,f*.55,2),river:noise(s^0x6eae731b,f*.85,2),dunes:noise(s^0x337918ab,f*7,2)})}
 contexts.set(g,c);return c;
}
// Sample at absolute integer cell centers. No chunk-local seed or wrapping.
function rawHeight(g,x,y,full=false){
 if(g.version>=5&&g.debug?.terrain===false&&['trees','vegetation','ocean','lakes','rivers'].every(k=>g.debug[k]===false)){const p={height:2,water:null,waterKind:null,material:'grass',tint:BIOMES.plains.tint,biome:'plains',temperature:.5,humidity:.5,erosion:0,continentalness:1,mountain:0,drainage:0};return full?p:p.height;}
 const c=context(g),px=x-g.originX+g.offsetX,py=y-g.originY+g.offsetY;
 const macro=landmassScale(g);
 const wx=px+c.warpX.GetNoise(px,py)*macro*.23,wy=py+c.warpY.GetNoise(px,py)*macro*.23;
 // Keep the old terrain exactly; new worlds warp the large coastline
 // separately from the smaller hills so relief is not stretched fourfold.
 const rx=g.version===1?wx:px,ry=g.version===1?wy:py;
 // Offset moves the land/sea threshold; a proportion slider is a target,
 // not a promise of an exact area on every bounded map.
 const coast=c.continent.GetNoise(wx,wy)+(50-g.ocean)*.012;
 const inland=smooth(-.025,.40,coast),relief=g.relief/100,rough=g.roughness/100;
 const hills=c.hills.GetNoise(rx,ry),ridge=clamp((c.ridge.GetNoise(rx,ry)+1)*.5,0,1);
 if(g.version>=5){const p=sampleBiomeTerrain(g,c,px,py,coast,hills,ridge);return full?p:p.height;}
 const land=2+inland*(relief*(5+16*Math.pow(ridge,1.7))+(hills*3+2)*rough);
 const seabed=-1-11*smooth(0,.7,-coast);
 let h=lerp(seabed,land,smooth(-.10,.12,coast));
 // Inland depressions are carved into lowlands. They may fill to sea level
 // in this first version; this is not a watershed or river solver.
 const basin=smooth(.28,.75,-c.basin.GetNoise(px,py));
 h-=basin*g.lakes/100*(3+5*(1-inland*.65));
 h+=c.detail.GetNoise(px,py)*rough*(.25+inland*.9);
 h=clamp(h,-12,24);
 // Stretch elevation rather than horizontal geography. Keep the shore.
 if(g.version>=4){
  const depth=g.oceanDepth??MAX_OCEAN_DEPTH,peak=g.mountainHeight??MAX_MOUNTAIN_HEIGHT;
  if(h<-.5)return -.5+(h+.5)*(depth-.5)/11.5;
  if(h>.5)return .5+(h-.5)*(peak-.5)/23.5;
 }
 return h;
}
// All versions share the same sampler across preview, gameplay and LOD.
export function sampleSmoothHeight(g,x,y){return rawHeight(g,x,y);}
export function sampleGeneratedTerrain(g,x,y){
 if(g.version>=5)return rawHeight(g,Math.floor(x)+.5,Math.floor(y)+.5,true);
 const tall=g.version>=4,depth=tall?(g.oceanDepth??MAX_OCEAN_DEPTH):12,peak=tall?(g.mountainHeight??MAX_MOUNTAIN_HEIGHT):24;
 const height=clamp(Math.round(rawHeight(g,Math.floor(x)+.5,Math.floor(y)+.5)*2)/2,-depth,peak)||0;
 const rock=tall?peak*.46:15,snow=tall?peak*.70:20;
 const material=height<=0.5?'sand':height>=snow?'snow':height>=rock?'stone':'grass';
 return {height,material,water:height<0?0:null};
}
// A bounded cache of individual cells avoids resampling the same column for
// raycasts, neighbors and ground meshes. Distant LOD uses the uncached sampler.
function naturalChunk(c,cx,cy){
 const k=cx+','+cy;let chunk=c.chunks.get(k);
 if(!chunk){chunk=new Array(256);c.chunks.set(k,chunk);if(c.chunks.size>384)c.chunks.delete(c.chunks.keys().next().value)}else if(c.lastChunk!==k){c.chunks.delete(k);c.chunks.set(k,chunk)}c.lastChunk=k;
 return chunk;
}
export function naturalTerrainAt(map,x,y){
 if(!hasGeneratedTerrain(map))return {height:0,material:'grass',water:null};
 const g=map.terrainGenerator,c=context(g),ix=Math.floor(x),iy=Math.floor(y),cx=Math.floor(ix/16),cy=Math.floor(iy/16),chunk=naturalChunk(c,cx,cy);
 const i=(iy-cy*16)*16+ix-cx*16;
 return chunk[i]??(chunk[i]=sampleGeneratedTerrain(g,ix,iy));
}
// Visit a rectangular tile by owning cache chunk, while preserving the
// exact absolute-coordinate sample and its original row-major output index.
// A full 18x18 halo needs nine cache lookups instead of 324.
export function visitNaturalTerrainTile(map,x,y,w,d,visit){
 if(!hasGeneratedTerrain(map))throw Error('Generated terrain required');
 const g=map.terrainGenerator,c=context(g);let lookups=0;
 for(let cy=Math.floor(y/16);cy<=Math.floor((y+d-1)/16);cy++)for(let cx=Math.floor(x/16);cx<=Math.floor((x+w-1)/16);cx++){
  const chunk=naturalChunk(c,cx,cy);lookups++;
  for(let j=Math.max(y,cy*16);j<Math.min(y+d,(cy+1)*16);j++)for(let i=Math.max(x,cx*16);i<Math.min(x+w,(cx+1)*16);i++){
   const k=(j-cy*16)*16+i-cx*16;
   visit(chunk[k]??(chunk[k]=sampleGeneratedTerrain(g,i,j)),(j-y)*w+i-x);
  }
 }
 return lookups;
}
// Install raw, unedited samples from the identical worker generator.
export function primeNaturalTerrain(map,x,y,w,d,decode){
 if(map.terrainGenerator?.version!==5)return;
 const c=context(map.terrainGenerator);
 for(let cy=Math.floor(y/16);cy<=Math.floor((y+d-1)/16);cy++)for(let cx=Math.floor(x/16);cx<=Math.floor((x+w-1)/16);cx++){
  const chunk=naturalChunk(c,cx,cy);
  for(let j=Math.max(y,cy*16);j<Math.min(y+d,(cy+1)*16);j++)for(let i=Math.max(x,cx*16);i<Math.min(x+w,(cx+1)*16);i++){
   const at=(j-cy*16)*16+i-cx*16;
   if(chunk[at]===undefined)chunk[at]=decode((j-y)*w+i-x);
  }
 }
}
export function createTerrainGenerator(input,originX,originY){
 const {debug,...normalInput}=input;
 const g=normalizeGeneration({...normalInput,originX,originY,offsetX:0,offsetY:0});
 // Pick a deterministic dry starting area without flattening the landscape.
 // For an all-ocean configuration, a dry start is not always possible.
 const candidates=[[0,0]],legacy=g.version===1,spawnStep=legacy?g.scale*.36:landmassScale(g)*.18;
 for(let ring=1;ring<=(legacy?5:g.version===2?8:10);ring++)for(let j=-ring;j<=ring;j++)for(let i=-ring;i<=ring;i++)if(Math.max(Math.abs(i),Math.abs(j))===ring)candidates.push([i,j]);
 let chosen=[0,0],best=-Infinity;
 for(const [i,j]of candidates){
  const ox=Math.round(legacy?i*g.scale*.36:i*spawnStep),oy=Math.round(legacy?j*g.scale*.36:j*spawnStep);
  const p=sampleGeneratedTerrain(g,originX+ox,originY+oy);
  if(g.version>=4){
   const slope=Math.max(...[[2,0],[-2,0],[0,2],[0,-2]].map(([dx,dy])=>Math.abs(sampleGeneratedTerrain(g,originX+ox+dx,originY+oy+dy).height-p.height)));
   const score=p.height>1&&p.water===null?10000-Math.abs(p.height-12)-slope*12:p.height-100;
   if(score>best){best=score;chosen=[ox,oy]}
   if(p.water===null&&p.height>=2&&p.height<=Math.max(12,g.mountainHeight*.25)&&slope<=1){chosen=[ox,oy];break}
  }else{
   const score=p.height;if(score>best){best=score;chosen=[ox,oy]}
   if(p.height>=2&&p.height<=12&&[[2,0],[-2,0],[0,2],[0,-2]].every(([dx,dy])=>Math.abs(sampleGeneratedTerrain(g,originX+ox+dx,originY+oy+dy).height-p.height)<=1)){chosen=[ox,oy];break}
  }
 }
 return Object.freeze(normalizeGeneration({...g,debug,offsetX:chosen[0],offsetY:chosen[1]}));
}
export function generatedGroundValue(map,x,y,winter=map.environment?.season==='winter'){
 const base=naturalTerrainAt(map,x,y),edit=map.ground?.[Math.floor(x)+','+Math.floor(y)],paint=map.floor?.[Math.floor(x)+','+Math.floor(y)]||'';
 const height=Number.isFinite(edit)?clamp(edit,minBlockHeight(map),maxGroundHeight(map)):base.height;
 return terrainSurfaceValue(base,winter,height,paint);
}
// One surface descriptor for both exact chunks and coarse voxel LOD.
export function terrainSurfaceValue(base,winter=false,height=base.height,paint=''){
 const water=base.water!==null&&height<base.water?base.water:null;
 if(!base.biome)return {height,paint:paint||(base.material==='stone'?'#ffffff':''),type:height<base.height?2:paint?1:base.material==='sand'?4:base.material==='snow'||winter?3:base.material==='stone'?1:0,water};
 const dug=height<base.height,seasonSnow=winter&&base.temperature<.38&&base.material==='grass';
 const material=dug?'dirt':paint?'stone':seasonSnow?'snow':base.material;
 const type={grass:0,stone:1,dirt:2,snow:3,sand:4}[material]??0;
 const tint=dug||paint||seasonSnow?'#ffffff':base.tint;
 return {height,paint:paint||(type===1?'#ffffff':''),type,water,tint,biome:dug||paint?null:base.biome};
}
export const TERRAIN_COLORS={grass:'#71964d',sand:'#d6bc7e',stone:'#969c96',snow:'#e1ece9',water:'#3c83ad'};
