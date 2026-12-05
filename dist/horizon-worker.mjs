import {horizonSurfaceSpecs,packHorizonSector} from './surface-sectors.mjs';
import {horizonPlan} from './horizon-lod.mjs';
import {indexGroundEdits} from './ground-rectangles.mjs';
import {biomeVegetationCandidates} from './biome-vegetation.mjs';
let generatorKey='',generator=null,cacheSession=null,sectorSerial=0,previousSectors=new Map();
let snapshotId=null,snapshotMap=null,snapshotEdits=null;
self.onmessage=({data})=>{
 try{
  const {id,radius,sectorRadius=radius,quality,terrainMesh,sectorCache,paletteWire=false,priorityChunks=[]}=data;
  let map=data.map,edits;
  if(map){
   const key=JSON.stringify(map.terrainGenerator);
   if(key!==generatorKey){generatorKey=key;generator=map.terrainGenerator;}else map.terrainGenerator=generator;
   edits=indexGroundEdits(map);
   // One authoritative, structured-cloned terrain snapshot per worker.
   // Legacy requests without a token do not keep a reusable snapshot.
   snapshotId=Number.isSafeInteger(data.snapshotId)?data.snapshotId:null;
   snapshotMap=snapshotId===null?null:map;snapshotEdits=snapshotId===null?null:edits;
  }else{
   if(snapshotId===null||data.snapshotId!==snapshotId||!snapshotMap||!snapshotEdits)throw Error('Unknown horizon terrain snapshot');
   map=snapshotMap;edits=snapshotEdits;
  }
  const region={origin:data.region.origin,chunks:new Set(data.region.chunks)};
  region.cell=(x,y)=>region.chunks.has(Math.floor(x/16)+','+Math.floor(y/16));
  let plan=horizonPlan(map,region,radius,edits,quality,priorityChunks),transfers=[];
  if(plan.generationVersion===5){
   const specs=horizonSurfaceSpecs(plan,map.environment?.season,sectorRadius,terrainMesh==='greedy');
   let reused=0,packedSectors;
   // The caller explicitly advertises the sectors it still owns. Only an
   // exact descriptor comparison in this worker can authorize a reference.
   // Numeric IDs are scoped to a unique worker session, never hashed.
   if(sectorCache){
    if(cacheSession!==sectorCache.session){cacheSession=sectorCache.session;sectorSerial=0;previousSectors.clear();}
    const known=new Map(sectorCache.known),next=new Map();
    packedSectors=specs.map(spec=>{
     const old=previousSectors.get(spec.key),signature=old?.exact===spec.signature?old.signature:'worker:'+cacheSession+':'+(++sectorSerial);
     next.set(spec.key,{exact:spec.signature,signature});
     if(known.get(spec.key)===signature){reused++;return {key:spec.key,reuseSignature:signature};}
     const packed=packHorizonSector(spec,map.environment?.season,true,true,paletteWire===true);packed.signature=signature;return packed;
    });
    previousSectors=next;
   }else{previousSectors.clear();packedSectors=specs.map(spec=>packHorizonSector(spec,map.environment?.season,true));}
   const vegetationSites=biomeVegetationCandidates(map,plan.rects,region.origin,radius,true);
   // Do not structured-clone hundreds of thousands of raw terrain objects
   // as well as the packed geometry. The renderer only needs counts,
   // merged water rectangles and a small list of vegetation candidates.
   plan={generationVersion:5,chunks:plan.chunks,tileCount:plan.tiles.length,rectCount:plan.rects.length,wallCount:plan.walls.length,vegetationSites,packedSectors,...(sectorCache?{sectorCacheSession:cacheSession,sectorCacheReuses:reused}: {})};
   let paletteSaved=0,paletteBatches=0;
   function colorTransfer(p){if(p.colors)transfers.push(p.colors.buffer);else if(p.colorIndices&&p.colorPalette){transfers.push(p.colorIndices.buffer,p.colorPalette.buffer);paletteSaved+=p.colorIndices.length*12-p.colorIndices.byteLength-p.colorPalette.byteLength;paletteBatches++;}}
   for(const s of plan.packedSectors){if(s.ground){transfers.push((s.ground.transforms||s.ground.matrices).buffer,s.ground.types.buffer);colorTransfer(s.ground)}for(const wall of s.walls||[]){transfers.push((wall.transforms||wall.matrices).buffer);colorTransfer(wall)}}
   if(sectorCache){plan.paletteSavedBytes=paletteSaved;plan.paletteBatches=paletteBatches;}
  }
  if(plan.smooth)for(const k of Object.keys(plan.smooth)){const a=k==='indices'?new Uint32Array(plan.smooth[k]):new Float32Array(plan.smooth[k]);plan.smooth[k]=a;transfers.push(a.buffer);}
  if(sectorCache&&plan.generationVersion===5)plan.sectorTransferBytes=transfers.reduce((n,b)=>n+b.byteLength,0);
  self.postMessage({id,plan,...(snapshotId===null?{}:{snapshotId})},transfers);
 }catch(error){snapshotId=null;snapshotMap=null;snapshotEdits=null;self.postMessage({id:data.id,error:String(error)});}
};
