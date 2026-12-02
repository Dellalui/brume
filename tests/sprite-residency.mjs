import assert from 'node:assert/strict';
import {createSpriteResidency,createSpriteTextureCache} from '../dist/sprite-residency.mjs';
let jobs=new Map(),seq=0,uploads=0;globalThis.requestIdleCallback=cb=>{jobs.set(++seq,cb);return seq};globalThis.cancelIdleCallback=id=>jobs.delete(id);
const images=new Map(Array.from({length:16},(_,i)=>[i,{width:192,height:256}])),textures=new Map();
const r=createSpriteResidency(textures,im=>{const t={dispose(){}};textures.set(im,t);return t},{initTexture(){uploads++}});
const map={buildRevision:0},actors=[{imageId:0,frames:Object.fromEntries(Array.from({length:16},(_,i)=>[i,i]))}];
r.prepare(map,actors,images);r.schedule();for(let i=0;i<16;i++){const [id,cb]=jobs.entries().next().value;jobs.delete(id);cb({timeRemaining:()=>10});assert.equal(uploads,i+1)}
for(let i=0;i<300;i++){r.prepare(map,actors,images);r.trim(new Set());r.schedule()}
assert.equal(uploads,16);assert.equal(jobs.size,0);assert.equal(r.stats().spriteEvictions,0);let protectedReads=0;r.trim(()=>{protectedReads++;return new Set()});assert.equal(protectedReads,0,'no object/image scan below residency budget');
const large={width:8192,height:8192};let disposed=0;textures.set(large,{dispose(){disposed++}});r.trim(()=>{protectedReads++;return new Set(images.values())});assert.equal(protectedReads,1);assert.equal(disposed,1);assert(!textures.has(large));r.dispose();console.log('PASS: directional residency and bounded idle uploads');

const tracked=createSpriteTextureCache(),a={width:3,height:4},b={width:12,height:5},t1={},t2={};
tracked.set(a,t1);tracked.set(b,t2);assert.equal(tracked.residentBytes,64+320);
tracked.set(a,t2);assert.equal(tracked.residentBytes,384);assert.equal(tracked.touch(a),t2);assert.deepEqual([...tracked.keys()],[b,a]);
assert.equal(tracked.delete(a),true);assert.equal(tracked.delete(a),false);assert.equal(tracked.residentBytes,320);tracked.clear();assert.equal(tracked.residentBytes,0);
const largeTracked={width:8192,height:8192};tracked.set(largeTracked,{dispose(){}});let scans=0;tracked.keys=()=>{scans++;throw Error('resident byte counter must not scan');};
const rr=createSpriteResidency(tracked,()=>null,{});rr.trim(new Set());assert.equal(tracked.residentBytes,0);assert.equal(scans,0);rr.dispose();
console.log('PASS: incremental texture bytes preserve Map order, replacement, eviction and clear.');
