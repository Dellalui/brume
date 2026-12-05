// Experimental, renderer-owned cache for exact derived V5 chunk results.
// No campaign state, permissions, GPU objects or visual approximation.
// Key property order is deliberately retained: ground descriptors have an
// existing exact JSON signature. A false miss is preferable to a false hit.
export function nexusChunkKey(payload){
 try{return JSON.stringify(payload,(_k,v)=>{
  if(typeof v==='number'&&(!Number.isFinite(v)||Object.is(v,-0)))throw Error('noncanonical number');
  if(typeof v==='function'||typeof v==='symbol'||typeof v==='bigint')throw Error('unsupported value');
  return v;
 })??null;}catch{return null;}
}
export function createNexusChunkCache({maxBytes=32*1024*1024,maxEntries=512,clock=()=>performance.now()}={}){
 const entries=new Map();let bytes=0,requests=0,hits=0,misses=0,stores=0,evictions=0,rejected=0,lookupMs=0,storeMs=0,lookupMaxMs=0,storeMaxMs=0,peakBytes=0;
 const remove=key=>{const entry=entries.get(key);if(!entry)return;entries.delete(key);bytes-=entry.bytes;};
 function lookup(payload){
  const at=clock();requests++;
  try{
   const key=nexusChunkKey(payload),entry=key===null?null:entries.get(key);
   if(!entry){misses++;return {key,result:null};}
   // Clone on read and write: consumers can mutate their descriptors/buffers
   // without changing a different scene's exact cached result.
   let result;try{result=structuredClone(entry.result);}catch{remove(key);misses++;return {key,result:null};}
   entries.delete(key);entries.set(key,entry);hits++;return {key,result};
  }finally{const ms=Math.max(0,clock()-at);lookupMs+=ms;lookupMaxMs=Math.max(lookupMaxMs,ms);}
 }
 function store(key,result){
  if(key===null||key===undefined||maxBytes<=0||maxEntries<=0)return false;
  const at=clock();
  try{
   if(entries.has(key))return true;
   const {samples,...rest}=result;
   // Accounting estimate, not JS heap or VRAM: UTF-16 metadata/key + numeric bytes + entry allowance.
   const size=2*(key.length+JSON.stringify(rest).length)+(samples?.byteLength||0)+256;
   if(size>maxBytes){rejected++;return false;}
   const copy=structuredClone(result);
   while(entries.size>=maxEntries||bytes+size>maxBytes){const oldest=entries.keys().next().value;if(oldest===undefined)break;remove(oldest);evictions++;}
   entries.set(key,{result:copy,bytes:size});bytes+=size;peakBytes=Math.max(peakBytes,bytes);stores++;return true;
  }catch{rejected++;return false;}
  finally{const ms=Math.max(0,clock()-at);storeMs+=ms;storeMaxMs=Math.max(storeMaxMs,ms);}
 }
 return {lookup,store,clear(){entries.clear();bytes=0;},stats:()=>({
  nexusRequests:requests,nexusHits:hits,nexusMisses:misses,nexusSavedBuilds:hits,nexusStores:stores,nexusEvictions:evictions,nexusRejected:rejected,nexusCacheEntries:entries.size,nexusCacheEstimatedBytes:bytes,nexusCachePeakEstimatedBytes:peakBytes,nexusLookupMs:lookupMs,nexusLookupMaxMs:lookupMaxMs,nexusStoreMs:storeMs,nexusStoreMaxMs:storeMaxMs
 })};
}
