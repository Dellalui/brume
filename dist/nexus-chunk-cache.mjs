// Exact CPU-only derived data. No mutable sample buffer escapes a lease.
const leases=new WeakMap(),stride=10,continuous=[0,1,4,5,6,7,8,9];
function readPacked(p,i){
 if(p.raw)return p.raw[i];
 const cell=Math.floor(i/stride),field=i%stride;
 return field===2?p.ids[cell*2]:field===3?p.ids[cell*2+1]-1:p.values[cell*8+(field<2?field:field-2)];
}
export function readNexusSample(result,i){const p=leases.get(result);return p?readPacked(p,i):result.samples[i];}
// Resolve the lease once per install, not once per scalar.
export function nexusSampleReader(result){
 const p=leases.get(result);
 if(p)return i=>readPacked(p,i);
 const samples=result.samples;return i=>samples[i];
}
function sampleKey(key){
 try{const p=JSON.parse(key);return p?.map?.terrainGenerator?.version===5&&typeof p.id==='string'?JSON.stringify([p.id,p.map.terrainGenerator]):null;}catch{return null;}
}
function sameSamples(p,samples){
 if(!p||!samples||samples.length!==(p.raw?.length??p.ids.length/2*stride))return false;
 for(let i=0;i<samples.length;i++)if(!Object.is(readPacked(p,i),samples[i]))return false;
 return true;
}
function pack(samples){
 if(!samples)return null;
 const n=samples.length/stride,values=new Float64Array(n*8),ids=new Uint8Array(n*2);
 for(let i=0;i<n;i++){
  const k=i*stride,b=samples[k+2],w=samples[k+3];
  if(!Number.isInteger(b)||b<0||b>255||!Number.isInteger(w)||w< -1||w>3)return {raw:samples.slice()};
  ids[i*2]=b;ids[i*2+1]=w+1;
  for(let j=0;j<8;j++)values[i*8+j]=samples[k+continuous[j]];
 }
 return {values,ids};
}
function sampleBytes(p){return p?.raw?.byteLength??((p?.values.byteLength||0)+(p?.ids.byteLength||0));}
function materialize(p){
 if(!p)return null;
 if(p.raw)return p.raw.slice();
 const out=new Float64Array(p.ids.length/2*stride);
 for(let i=0;i<p.ids.length/2;i++){
  const k=i*stride;out[k+2]=p.ids[i*2];out[k+3]=p.ids[i*2+1]-1;
  for(let j=0;j<8;j++)out[k+continuous[j]]=p.values[i*8+j];
 }
 return out;
}
export function nexusChunkKey(payload){
 try{return JSON.stringify(payload,(_k,v)=>{
  if(typeof v==='number'&&(!Number.isFinite(v)||Object.is(v,-0)))throw Error('noncanonical number');
  if(typeof v==='function'||typeof v==='symbol'||typeof v==='bigint')throw Error('unsupported value');
  return v;
 })??null;}catch{return null;}
}
export function createNexusChunkCache({maxBytes=32*1024*1024,maxEntries=512,clock=()=>performance.now(),policy='value',selective=false,probationLimit=128,historyLimit=4096,victimLimit=16,protectHot=false}={}){
 const entries=new Map(),flights=new Map(),samplePool=new Map(),probation=new Set(),recent=new Set();
 const coldLimit=Math.max(1,Math.min(maxEntries,Math.floor(probationLimit)||128));
 const historyCap=Math.max(1,Math.min(16384,Math.floor(historyLimit)||4096));
 const scanCap=Math.max(1,Math.min(64,Math.floor(victimLimit)||16));
 let coldCandidates=0,admissionSkipped=0,admissionRepeated=0,admissionRotated=0,victimChecks=0,admissionMs=0,admissionProtected=0;
 // A hash is ONLY an admission hint, never a result identity or validity test.
 function fingerprint(key){let h=2166136261;for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);return h>>>0;}
 function admission(key){
  const start=clock(),hash=fingerprint(key),seen=recent.has(hash);
  recent.delete(hash);recent.add(hash);if(recent.size>historyCap)recent.delete(recent.values().next().value);
  if(seen){admissionRepeated++;admissionMs+=Math.max(0,clock()-start);return 'repeat';}
  coldCandidates++;
  const decision=probation.size<coldLimit?'cold':coldCandidates%8===0?'rotate':'skip';
  if(decision==='skip')admissionSkipped++;
  admissionMs+=Math.max(0,clock()-start);return decision;
 }
 let bytes=0,requests=0,hits=0,misses=0,stores=0,evictions=0,rejected=0,lookupMs=0,storeMs=0,lookupMaxMs=0,storeMaxMs=0,peakBytes=0,leaseReads=0,sampleCopies=0,packedBytes=0,rawBytes=0,joined=0,coalesced=0,joinFailures=0,flightPeak=0,computeMs=0,computeCount=0,seedCopies=0,seedBytes=0,rawShares=0,rawMismatches=0;
 const remove=key=>{const entry=entries.get(key);if(!entry)return;entries.delete(key);probation.delete(key);bytes-=entry.bytes;rawBytes-=entry.rawBytes;
  if(entry.sampleRef){if(--entry.sampleRef.refs===0){samplePool.delete(entry.sampleKey);packedBytes-=entry.packedBytes;}}else packedBytes-=entry.packedBytes;};
 function deliver(entry,lease){
  const result=structuredClone(entry.meta);
  if(!lease){sampleCopies++;result.samples=materialize(entry.p);return result;}
  if(!entry.p){result.samples=null;return result;}
  // Expose an ordinary defensive copy for legacy callers. The actual terrain
  // installer reads the private packed backing directly via readNexusSample.
  if(entry.p.raw){sampleCopies++;result.samples=materialize(entry.p);return result;}
  const p=entry.p;leases.set(result,p);leaseReads++;
  let privateCopy=null;
  Object.defineProperty(result,'samples',{enumerable:true,get(){if(!privateCopy){privateCopy=materialize(p);sampleCopies++;}return privateCopy;}});
  return result;
 }
 function lookup(payload,{lease=false}={}){
  const at=clock();requests++;
  try{
   const key=nexusChunkKey(payload),entry=key===null?null:entries.get(key);
   if(!entry){misses++;return {key,result:null};}
   let result;try{result=deliver(entry,lease);}catch{remove(key);misses++;return {key,result:null};}
   entry.uses++;probation.delete(key);entry.last=clock();entries.delete(key);entries.set(key,entry);hits++;return {key,result};
  }finally{const ms=Math.max(0,clock()-at);lookupMs+=ms;lookupMaxMs=Math.max(lookupMaxMs,ms);}
 }
 function store(key,result,{cost=1}={}){
  if(key==null||maxBytes<=0||maxEntries<=0)return false;
  const at=clock();
  try{
   if(entries.has(key))return true;
   const decision=selective?admission(key):'legacy';
   // Reject before copying metadata, packing samples or serializing results.
   if(decision==='skip')return false;
   const {samples,...rest}=result,sk=samples?sampleKey(key):null,prior=sk?samplePool.get(sk):null;
   const match=!!prior&&sameSamples(prior.p,samples);
   if(prior&&!match)rawMismatches++;
   const p=match?prior.p:pack(samples),pb=sampleBytes(p),rb=samples?.byteLength||0;
   const size=2*(key.length+JSON.stringify(rest).length)+pb+256;
   if(size>maxBytes){rejected++;return false;}
   // A first-use entry must not displace a promoted entry. Plan all
   // probation evictions before mutating the cache, or reject atomically.
   const protectedCold=protectHot&&selective&&(decision==='cold'||decision==='rotate');
   if(protectedCold){
    const victims=[];let remainingBytes=bytes,remainingCount=entries.size;
    for(const k of probation){
     if(remainingCount<maxEntries&&remainingBytes+size<=maxBytes&&!(decision==='rotate'&&!victims.length&&probation.size>=coldLimit))break;
     const v=entries.get(k);if(!v)continue;victims.push(k);remainingBytes-=v.bytes;remainingCount--;
    }
    if(remainingCount>=maxEntries||remainingBytes+size>maxBytes){admissionProtected++;return false;}
    for(const k of victims){remove(k);evictions++;if(decision==='rotate')admissionRotated++;}
   }
   const entry={meta:structuredClone(rest),p,bytes:size,packedBytes:pb,rawBytes:rb,uses:0,last:at,cost:Number.isFinite(cost)?Math.max(.01,cost):1};
   if(!protectedCold&&decision==='rotate'&&probation.size>=coldLimit){const oldest=probation.values().next().value;if(oldest!==undefined){remove(oldest);evictions++;admissionRotated++;}}
   // Benefit density with an age penalty. Trinity examines a bounded prefix
   // of the recency-ordered cache; legacy mode retains the full scan.
   // Worker elapsed time is a latency proxy, not measured CPU work.
   while(entries.size>=maxEntries||bytes+size>maxBytes){
    let victim=entries.keys().next().value;
    if(victim===undefined)break;
    if(policy==='value'){
     let score=Infinity;
     let checked=0;for(const [k,v]of entries){
      if(selective&&checked>=scanCap)break;checked++;victimChecks++;
      const value=v.cost*(1+Math.min(v.uses,16))/(v.bytes*(1+Math.max(0,at-v.last)/5000));
      if(value<score){score=value;victim=k;}
     }
    }
    remove(victim);evictions++;
   }
   // Account the full per-entry sample size against the budget even when
   // physically shared, so the existing cap remains conservative.
   const existing=sk?samplePool.get(sk):null;
   if(sk&&p&&!p.raw&&(!existing||existing.p===p)){
    const ref=existing||{p,refs:0};if(!existing){samplePool.set(sk,ref);packedBytes+=pb;}else rawShares++;
    ref.refs++;entry.sampleRef=ref;entry.sampleKey=sk;
   }else packedBytes+=pb;
   entries.set(key,entry);if(decision==='cold'||decision==='rotate')probation.add(key);bytes+=size;rawBytes+=rb;peakBytes=Math.max(peakBytes,bytes);stores++;return true;
  }catch{rejected++;return false;}
  finally{const ms=Math.max(0,clock()-at);storeMs+=ms;storeMaxMs=Math.max(storeMaxMs,ms);}
 }
 // A flight belongs to exactly one worker, even across scene pools. Joining
 // does not occupy a worker slot. Failure releases all waiting consumers.
 function reserve(key,receive){
  if(key==null)return null;
  let flight=flights.get(key);
  if(flight){
   const listener={receive};flight.listeners.add(listener);joined++;
   return {owner:false,cancel:()=>flight.listeners.delete(listener)};
  }
  flight={listeners:new Set(),start:clock()};flights.set(key,flight);flightPeak=Math.max(flightPeak,flights.size);
  return {owner:true,finish(result){
   if(flights.get(key)!==flight)return;
   flights.delete(key);
   const elapsed=Math.max(0,clock()-flight.start);
   if(result){computeMs+=elapsed;computeCount++;store(key,result,{cost:elapsed});}
   const entry=entries.get(key);
   for(const listener of flight.listeners){
    let copy=null;
    if(result)try{copy=entry?deliver(entry,true):structuredClone(result);}catch{}
    if(copy)coalesced++;else joinFailures++;
    listener.receive(copy);
   }
   flight.listeners.clear();
  }};
 }
 function seed(key){
  if(protectHot&&(!key||!samplePool.size))return null;
  const sk=sampleKey(key),ref=sk?samplePool.get(sk):null;
  if(!ref)return null;
  const copy=materialize(ref.p);seedCopies++;seedBytes+=copy.byteLength;return copy;
 }
 return {lookup,store,reserve,seed,clear(){
  for(const flight of flights.values())for(const listener of flight.listeners){joinFailures++;listener.receive(null);}
  flights.clear();entries.clear();samplePool.clear();probation.clear();recent.clear();bytes=packedBytes=rawBytes=0;
 },stats:()=>({
  nexusTrinity:selective?1:0,nexusAdmissionSkipped:admissionSkipped,nexusAdmissionProtected:admissionProtected,nexusAdmissionRepeated:admissionRepeated,nexusAdmissionRotated:admissionRotated,nexusAdmissionColdCandidates:coldCandidates,nexusAdmissionMs:admissionMs,nexusProbationEntries:probation.size,nexusAdmissionHistoryEntries:recent.size,nexusVictimChecks:victimChecks,
  nexusRequests:requests,nexusHits:hits,nexusMisses:misses,nexusSavedBuilds:hits+coalesced,nexusStores:stores,nexusEvictions:evictions,nexusRejected:rejected,nexusCacheEntries:entries.size,nexusCacheEstimatedBytes:bytes,nexusCachePeakEstimatedBytes:peakBytes,nexusLookupMs:lookupMs,nexusLookupMaxMs:lookupMaxMs,nexusStoreMs:storeMs,nexusStoreMaxMs:storeMaxMs,
  nexusLeaseReads:leaseReads,nexusSampleCopies:sampleCopies,nexusPackedSampleBytes:packedBytes,nexusUnpackedSampleBytes:rawBytes,nexusSampleBytesSaved:rawBytes-packedBytes,nexusJoined:joined,nexusCoalesced:coalesced,nexusJoinFailures:joinFailures,nexusFlights:flights.size,nexusFlightPeak:flightPeak,nexusWorkerElapsedMs:computeMs,nexusWorkerCompleted:computeCount,nexusRawSamplePages:samplePool.size,nexusRawSampleShares:rawShares,nexusRawSampleMismatches:rawMismatches,nexusSeedCopies:seedCopies,nexusSeedTransferBytes:seedBytes
 })};
}
