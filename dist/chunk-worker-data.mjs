import {activeCell} from './chunk-index.mjs';
import {nexusSampleReader} from './nexus-chunk-cache.mjs';
import {groundAt} from './blocks.mjs';
import {BIOMES,naturalTerrainAt,primeNaturalTerrain,visitNaturalTerrainTile} from './terrain-generator.mjs';
import {groundChunkDescriptor,indexGroundEdits} from './ground-rectangles.mjs';
const names=Object.keys(BIOMES),biomeIds=new Map(names.map((name,i)=>[name,i])),waterKinds=[null,'ocean','lake','river'];
export const CHUNK_SAMPLE_STRIDE=10;
const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
export function naturalEarthColumns(map,id,W={activeCell,groundAt}){return naturalEarthDescriptor(map,id,W).earth;}
export function naturalEarthDescriptor(map,id,W={activeCell,groundAt}){
 const [cx,cy]=id.split(',').map(Number),earth=[],walls=[],ox=cx*16,oy=cy*16;
 // Every cell previously requested up to five overlapping height samples.
 // A single exact 18x18 tile serves the complete four-neighbor stencil.
 const active=new Uint8Array(18*18),height=new Float64Array(18*18);
 for(let j=0;j<18;j++)for(let i=0;i<18;i++){const x=ox+i-1,y=oy+j-1,k=j*18+i;if(W.activeCell(map,x,y)){active[k]=1;height[k]=W.groundAt(map,x,y);}}
 for(let y=oy;y<Math.min(map.height,oy+16);y++)for(let x=ox;x<Math.min(map.width,ox+16);x++){
  const k=(y-oy+1)*18+x-ox+1;if(!active[k])continue;
  const low=height[k];
  let exposed=false;
  for(const [dx,dy]of dirs){
   const neighbor=k+dy*18+dx;if(!active[neighbor])continue;
   const high=height[neighbor];if(high<=low)continue;
   exposed=true;walls.push({x:x+.5+dx*.5,y:y+.5+dy*.5,z:(low+high)/2,h:high-low,dx,dy});
  }
  if(exposed)earth.push([x+','+y,low]);
 }
 return {earth,walls};
}
// Sparse edits and membership only in the target chunk and its one-cell halo.
// Raw terrain preparation depends on the height and paint in a 16x16
// chunk and a one-cell halo, not on the global block/build revision.
export function canRetainChunkPreparation(job,map,epoch,edit){
 if(!job||job.map!==map||edit?.map!==map||!(edit.manualRemoval||edit.impactOnly)||job.epoch!==edit.from||edit.to!==epoch||
  job.blockRevision!==edit.previousBlockRevision||job.buildRevision!==edit.previousBuildRevision||
  edit.blockRevision!==(map.blockRevision||0)||edit.buildRevision!==(map.buildRevision||0)||
  (!edit.impactOnly&&edit.changes.objects.length)||edit.changes.ground!==(edit.changes.groundColumns||[]).length)return false;
 const columns=edit.changes.groundColumns||[];
 const incoming=new Set(job.ids);
 return columns.every(k=>{
  const [x,y]=k.split(',').map(Number);if(!Number.isInteger(x)||!Number.isInteger(y))return false;
  // Enumerate only chunks whose one-cell halo contains this edited cell.
  for(let cy=Math.floor((y-1)/16);cy<=Math.floor((y+1)/16);cy++)for(let cx=Math.floor((x-1)/16);cx<=Math.floor((x+1)/16);cx++)if(incoming.has(cx+','+cy))return false;
  return true;
 });
}
export function chunkWorkerPayload(map,id,index){
 const [cx,cy]=id.split(',').map(Number),ground={},floor={},chunks=[];
 for(let j=cy-1;j<=cy+1;j++)for(let i=cx-1;i<=cx+1;i++){
  const key=i+','+j;
  if(map.worldType!=='infinite'&&activeCell(map,i*16,j*16))chunks.push(key);
  for(const k of index.get(key)||[]){
   const [x,y]=k.split(',').map(Number);
   if(x<cx*16-1||x>(cx+1)*16||y<cy*16-1||y>(cy+1)*16)continue;
   if(map.ground?.[k]!==undefined)ground[k]=map.ground[k];
   if(map.floor?.[k]!==undefined)floor[k]=map.floor[k];
  }
 }
 return {id,map:{width:map.width,height:map.height,worldType:map.worldType,chunks,ground,floor,terrainGenerator:map.terrainGenerator,environment:{season:map.environment?.season}}};
}
// Float64 preserves all seeded climate values. Only palette strings are
// reconstructed on the main thread. Raw samples are independent of edits.
export function buildNaturalChunk(payload,seedSamples=null,{flow=false,work=null}={}){
 const {id,map}=payload,[cx,cy]=id.split(',').map(Number);
 if(map.terrainGenerator?.version!==5)throw Error('Unsupported chunk worker generation');
 const seeded=seedSamples instanceof Float64Array&&seedSamples.length===18*18*CHUNK_SAMPLE_STRIDE;
 // A seed is an exact unedited sample page from the same generator and id.
 // Prime the worker's existing per-cell cache before deriving edit-sensitive
 // rectangles and walls, then return that same transferred buffer.
 if(seeded)installNaturalChunk(map,{id,entry:true,samples:seedSamples});
 const entry=groundChunkDescriptor(map,cx,cy,indexGroundEdits(map));
 if(!entry)return {id,generationVersion:5,entry:null,earth:[],samples:null};
 const {earth,walls:earthWalls}=naturalEarthDescriptor(map,id);
 if(seeded)return {id,generationVersion:5,entry,earth,earthWalls,samples:seedSamples};
 const samples=new Float64Array(18*18*CHUNK_SAMPLE_STRIDE);
 function write(p,index){
  const at=index*CHUNK_SAMPLE_STRIDE;
  samples[at]=p.height;samples[at+1]=p.water===null?NaN:p.water;
  samples[at+2]=biomeIds.get(p.biome);samples[at+3]=waterKinds.indexOf(p.waterKind);
  samples[at+4]=p.temperature;samples[at+5]=p.humidity;samples[at+6]=p.erosion;
  samples[at+7]=p.continentalness;samples[at+8]=p.mountain;samples[at+9]=p.drainage;
 }
 let lookups=324;
 if(flow)lookups=visitNaturalTerrainTile(map,cx*16-1,cy*16-1,18,18,write);
 else for(let j=0;j<18;j++)for(let i=0;i<18;i++)write(naturalTerrainAt(map,cx*16+i-1,cy*16+j-1),j*18+i);
 if(work){work.sampleCells=324;work.sampleChunkLookups=lookups;}
 return {id,generationVersion:5,entry,earth,earthWalls,samples};
}
export function validNaturalChunk(result,id){
 return result?.id===id&&result.generationVersion===5&&Array.isArray(result.earth)&&(result.earthWalls===undefined||Array.isArray(result.earthWalls))&&(result.entry===null?result.samples===null:typeof result.entry?.signature==='string'&&Array.isArray(result.entry.rects)&&result.samples instanceof Float64Array&&result.samples.length===18*18*CHUNK_SAMPLE_STRIDE);
}
export function installNaturalChunk(map,result){
 if(!result.entry)return;
 const [cx,cy]=result.id.split(',').map(Number),a=nexusSampleReader(result);
 primeNaturalTerrain(map,cx*16-1,cy*16-1,18,18,i=>{
  const k=i*CHUNK_SAMPLE_STRIDE,biome=names[a(k+2)],{material,tint}=BIOMES[biome],water=a(k+1);
  return {height:a(k),water:Number.isNaN(water)?null:water,waterKind:waterKinds[a(k+3)],material,tint,biome,temperature:a(k+4),humidity:a(k+5),erosion:a(k+6),continentalness:a(k+7),mountain:a(k+8),drainage:a(k+9)};
 });
}
