import assert from 'node:assert/strict';
import {createTreeLODQueue,geometryBytes} from '../dist/tree-lod-queue.mjs';
let now=0,created=0,disposed=0,changes=0;
const geometry=(size=32)=>({attributes:{position:{array:new Uint8Array(size)}},dispose(){assert(!this.dead);this.dead=true;disposed++}});
const state=()=>({quality:'high',mesh:{geometry:geometry()}});
const states=Array.from({length:16},state),q=createTreeLODQueue({clock:()=>now,maxBytes:4096});
const build=()=>{created++;now+=2;return geometry()};
const changed=()=>changes++;
assert.equal(geometryBytes(states[0].mesh.geometry),32);
q.beginFrame();for(const s of states)q.request(s,'low',build,changed);
q.drain();assert.equal(created,1);assert.equal(changes,1);assert(q.pending());
assert.equal(states.filter(s=>s.quality==='high').length,15);
for(let i=0;i<15;i++){q.beginFrame();for(const s of states)q.request(s,'low',build,changed);q.drain();assert(q.stats().treeLODBuilds<=1&&q.stats().treeLODSwaps<=2)}
assert(!q.pending());assert(states.every(s=>s.quality==='low'));assert.equal(created,16);
const before=created,original=states[0].lodCache.get('high').geometry;
q.beginFrame();for(const s of states)q.request(s,'high',build,changed);
q.drain();assert.equal(created,before);assert.equal(q.stats().treeLODCacheHits,2);assert.equal(states[0].mesh.geometry,original);
q.beginFrame();q.request(states[0],'high',build,changed);q.drain();assert(!q.pending(),'camera reversal drops obsolete requests');
for(const s of states){q.release(s);assert(!s.mesh.geometry.dead,'active mesh belongs to the scene');s.mesh.geometry.dispose()}
assert.equal(q.stats().treeLODCacheBytes,0);assert.equal(disposed,32);
const limited=createTreeLODQueue({clock:()=>now,maxBytes:32,maxEntries:1}),a=state(),b=state();
limited.beginFrame();limited.request(a,'low',()=>geometry());limited.drain();
const inactive=a.lodCache.get('high').geometry;
limited.beginFrame();limited.request(b,'low',()=>geometry());limited.drain();
assert(inactive.dead&&limited.stats().treeLODCacheEntries===1);
limited.release(a);limited.release(b);a.mesh.geometry.dispose();b.mesh.geometry.dispose();
console.log('PASS: bounded LOD builds and swaps, previous geometry reuse, cancellation and cache eviction.');
