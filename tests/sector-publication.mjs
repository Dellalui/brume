import assert from 'node:assert/strict';
import {createSectorPublication} from '../dist/sector-publication.mjs';
let now=0,serial=0,disposed=[],attached=new Set();
const c=createSectorPublication({build:s=>{now+=3;return {id:++serial,key:s.key}},attach:e=>attached.add(e),detach:e=>attached.delete(e),dispose:e=>disposed.push(e),clock:()=>now});
const m={},s=(key,signature=key)=>({key,signature});
c.sync(m,'old',[s('a'),s('b'),s('c')]);assert.equal(attached.size,3);
const a=c.entries().get('a').value,b=c.entries().get('b').value;
assert(!c.prepare(m,'next',[s('a'),s('b'),s('d'),s('e')]));
assert(!c.advance(1,1.5));assert.equal(attached.size,3);assert(attached.has(a)&&attached.has(b));
assert(c.advance(1,1.5));assert.equal(attached.size,3);
assert(c.commit(m,'next'));assert.equal(attached.size,4);assert.equal(c.entries().get('a').value,a);assert.equal(c.entries().get('b').value,b);assert.equal(disposed.length,1);
c.prepare(m,'cancel',[s('a'),s('z'),s('y')]);c.advance();const count=disposed.length;c.cancel();assert.equal(disposed.length,count+1);assert.equal(attached.size,4);
c.clear();assert.equal(attached.size,0);
console.log('PASS: staged sector publication, retained meshes, atomic seams and cancellation.');

// An impact updates the visible region while an entering region is staged.
// Only exact detached entries may survive that interruption.
const attached2=new Set(),disposed2=[],built=[],warm=[];
const retained=createSectorPublication({retainPrepared:2,retainBytes:20,sizeOf:()=>10,build:s=>{const v={key:s.key,signature:s.signature};built.push(v);return v},attach:e=>attached2.add(e),detach:e=>attached2.delete(e),dispose:e=>disposed2.push(e),preflight:e=>warm.push(e),clock:()=>0});
retained.sync(m,'old',[s('a')]);
retained.prepare(m,'incoming',[s('a'),s('b'),s('c'),s('d')]);retained.advance(2);
const b2=built.find(v=>v.key==='b'),c2=built.find(v=>v.key==='c');assert(!attached2.has(b2));
retained.sync(m,'impact',[s('a','changed')]);assert.equal(retained.stats().sectorParked,2);assert(!disposed2.includes(b2)&&!disposed2.includes(c2));
retained.prepare(m,'incoming-edited',[s('a','changed'),s('b'),s('c','new')]);retained.advance(2);retained.commit(m,'incoming-edited');
assert.equal(retained.entries().get('b').value,b2);assert(!attached2.has(c2));assert.equal(retained.stats().sectorPreparedReuses,1);assert.equal(warm.filter(v=>v===b2).length,1);
retained.cancel();assert(disposed2.includes(c2));assert(attached2.has(b2));
retained.prepare(m,'later',[s('z')]);retained.advance();retained.prepare({},'other-map',[s('z')]);assert(disposed2.some(v=>v.key==='z'));retained.clear();assert.equal(attached2.size,0);
assert.equal(new Set(disposed2).size,disposed2.length,'never dispose a staged mesh twice');

// Immediate updates may patch a live entry; background preparation must not.
let released=[],shown=new Set(),patchCalls=0;
const local=createSectorPublication({retainPrepared:2,deferDisposal:true,retainBytes:100,sizeOf:()=>10,clock:()=>0,build:s=>({key:s.key,signature:s.signature}),attach:e=>shown.add(e),detach:e=>shown.delete(e),dispose:e=>released.push(e),updateLive(e,s){patchCalls++;if(s.signature==='large')return false;e.signature=s.signature;return true;}});
local.sync(m,'initial',[s('a'),s('b')]);const originalA=local.entries().get('a').value;
local.prepare(m,'future',[s('a','future'),s('b')]);local.advance();assert.equal(originalA.signature,'a');assert.equal(patchCalls,0);
local.sync(m,'edited',[s('a','small'),s('b')]);assert.equal(local.entries().get('a').value,originalA);assert.equal(originalA.signature,'small');assert.equal(local.stats().sectorPatches,1);
local.sync(m,'big',[s('a','large'),s('b')]);assert(!shown.has(originalA));assert(!released.includes(originalA));assert.equal(local.pendingDisposal(),1);assert.equal(local.drain(1,1.5),1);assert(released.includes(originalA));
local.clear();assert.equal(shown.size,0);assert.equal(local.pendingDisposal(),0);assert.equal(new Set(released).size,released.length);
