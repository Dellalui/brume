import {CHUNK_SAMPLE_STRIDE,validNaturalChunk} from './chunk-worker-data.mjs';
import {normalizeGeneration} from './terrain-generator.mjs';
// Derived data only. Bump this on any incompatible change to the wire format.
export const CHUNK_CACHE_FORMAT=1,CHUNK_REQUEST_MAX=128*1024,CHUNK_RESULT_MAX=512*1024;
const MAX_COORD=262144,SAMPLE_COUNT=18*18*CHUNK_SAMPLE_STRIDE;
const plain=v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const coord=k=>typeof k==='string'&&/^(0|[1-9]\d{0,5}),(0|[1-9]\d{0,5})$/.test(k);
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
export function validateChunkRequest(payload){
 const bad=()=>{throw Error('Requête chunk invalide');};
 if(!plain(payload)||!coord(payload.id)||!plain(payload.map))bad();
 const {id,map:m}=payload,[cx,cy]=id.split(',').map(Number);
 if(!integer(m.width,1,MAX_COORD)||!integer(m.height,1,MAX_COORD)||cx>=Math.ceil(m.width/16)||cy>=Math.ceil(m.height/16))bad();
 if(m.worldType!==undefined&&(typeof m.worldType!=='string'||m.worldType.length>32))bad();
 if(!Array.isArray(m.chunks)||m.chunks.length>9||new Set(m.chunks).size!==m.chunks.length||m.chunks.some(k=>!coord(k)||k.split(',').map(Number).some((n,i)=>Math.abs(n-[cx,cy][i])>1)))bad();
 if(!plain(m.ground)||!plain(m.floor)||!plain(m.terrainGenerator)||m.terrainGenerator.version!==5||!plain(m.environment))bad();
 const g=m.terrainGenerator,normal=normalizeGeneration(g);
 // No arbitrary generator properties or unbounded values reach the sampler.
 // Preserve the supplied property order, which is part of the descriptor's
 // existing exact JSON signature.
 if(Object.keys(g).length!==Object.keys(normal).length||Object.keys(normal).some(k=>!Object.hasOwn(g,k)||JSON.stringify(g[k])!==JSON.stringify(normal[k])))bad();
 if(m.environment.season!==undefined&&(typeof m.environment.season!=='string'||m.environment.season.length>32))bad();
 if(Object.keys(payload).some(k=>!['id','map'].includes(k))||Object.keys(m).some(k=>!['width','height','worldType','chunks','ground','floor','terrainGenerator','environment'].includes(k))||Object.keys(m.environment).some(k=>k!=='season'))bad();
 for(const [dict,paint]of [[m.ground,false],[m.floor,true]]){
  const entries=Object.entries(dict);if(entries.length>18*18)bad();
  for(const [k,v]of entries){
   if(!coord(k))bad();const [x,y]=k.split(',').map(Number);
   if(x<cx*16-1||x>cx*16+16||y<cy*16-1||y>cy*16+16||x>=m.width||y>=m.height)bad();
   if(paint?(typeof v!=='string'||v.length>128):(!Number.isFinite(v)||Math.abs(v)>1024))bad();
  }
 }
 return payload;
}
export function encodeChunkResult(result){
 if(!validNaturalChunk(result,result.id))throw Error('Résultat chunk invalide');
 const {samples,...rest}=result,meta=new TextEncoder().encode(JSON.stringify({version:CHUNK_CACHE_FORMAT,result:rest,hasSamples:!!samples}));
 const size=4+meta.length+(samples?samples.length*8:0);if(size>CHUNK_RESULT_MAX)throw Error('Résultat chunk trop grand');
 const buffer=new ArrayBuffer(size),view=new DataView(buffer);view.setUint32(0,meta.length,true);new Uint8Array(buffer,4,meta.length).set(meta);
 if(samples)for(let i=0;i<samples.length;i++)view.setFloat64(4+meta.length+i*8,samples[i],true);
 return new Uint8Array(buffer);
}
export function decodeChunkResult(buffer,id){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<4||buffer.byteLength>CHUNK_RESULT_MAX)throw Error('Réponse chunk invalide');
 const view=new DataView(buffer),n=view.getUint32(0,true);
 if(!n||n>buffer.byteLength-4)throw Error('En-tête chunk invalide');
 const meta=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(buffer,4,n)));
 if(meta.version!==CHUNK_CACHE_FORMAT||typeof meta.hasSamples!=='boolean'||buffer.byteLength!==4+n+(meta.hasSamples?SAMPLE_COUNT*8:0))throw Error('Format chunk incompatible');
 const samples=meta.hasSamples?new Float64Array(SAMPLE_COUNT):null;
 if(samples)for(let i=0;i<samples.length;i++)samples[i]=view.getFloat64(4+n+i*8,true);
 const result={...meta.result,samples};
 if(!validNaturalChunk(result,id))throw Error('Réponse chunk invalide');
 return result;
}
export async function fetchNaturalChunk(remote,payload,{fetchImpl=globalThis.fetch,timeout=2000}={}){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const path=(remote.projectId?'/api/projects/'+encodeURIComponent(remote.projectId)+'/storage/':'/api/storage/')+'terrain-chunk';
  const response=await fetchImpl(new URL(path,remote.baseURL),{method:'POST',headers:{Authorization:'Bearer '+remote.token,'Content-Type':'application/json','X-Brume-Chunk-Format':String(CHUNK_CACHE_FORMAT)},body:JSON.stringify(payload),signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error'});
  if(!response.ok||!/^application\/octet-stream(?:;|$)/i.test(response.headers.get('content-type')||''))throw Error('Calcul terrain serveur indisponible');
  const source=response.headers.get('x-brume-chunk-cache')==='hit'?'server-hit':'server-miss';
  const length=Number(response.headers.get('content-length'));if(length>CHUNK_RESULT_MAX)throw Error('Réponse chunk trop grande');
  return {result:decodeChunkResult(await response.arrayBuffer(),payload.id),source};
 }finally{clearTimeout(timer);}
}
