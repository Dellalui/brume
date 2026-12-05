import assert from 'node:assert/strict';
import {createNexusFrameBudget} from '../dist/nexus-frame-budget.mjs';
let time=0;const b=createNexusFrameBudget({clock:()=>time,maxWait:64});
b.beginFrame(60);time=2;assert(b.allow('forest',{kind:'cold'}));
b.record('cold',12);
time=15;assert(!b.allow('forest',{kind:'cold'}));
for(const t of [16,32,48]){time=t;b.beginFrame(60);time=t+15;assert(!b.allow('forest',{kind:'cold'}));}
time=64;b.beginFrame(60);time=79;assert(b.allow('forest',{kind:'cold'}),'bounded debt guarantees progress when requested repeatedly');
assert.equal(b.stats().nexusBudgetAged,1);
time=96;b.beginFrame(60);time=111;
assert(b.allow('crossing',{urgent:true,kind:'cold'}),'never delay explicit traversal');
assert.equal(b.stats().nexusBudgetUrgent,1);
assert.equal(b.stats().nexusBudgetDeferred,4);
for(let i=0;i<100;i++)assert(!b.allow('map'+i,{kind:'cold'}));
assert(b.stats().nexusBudgetDebts<=64);
time+=1100;b.beginFrame(60);assert.equal(b.stats().nexusBudgetDebts,0);
b.clear();
console.log('PASS: frame deadline, measured task costs, bounded debt, urgent override and stale debt retirement.');

let tick=0;const strict=createNexusFrameBudget({clock:()=>tick,strictEstimate:true});strict.record('cold',12);strict.beginFrame(60);tick=7;assert(!strict.allow('optional',{kind:'cold'}));assert(strict.allow('urgent',{kind:'cold',urgent:true}));tick=80;strict.beginFrame(60);tick=87;assert(strict.allow('optional',{kind:'cold'}));assert.equal(strict.stats().nexusBudgetAged,1);strict.clear();console.log('PASS: Flow respects measured optional preparation cost and preserves urgent and aged progress.');

let t3=0;const b3=createNexusFrameBudget({clock:()=>t3,strictEstimate:true,limitAgedPerFrame:true});b3.record('cold',12);b3.beginFrame();t3=15;assert(!b3.allow('a',{kind:'cold'}));assert(!b3.allow('b',{kind:'cold'}));t3=80;b3.beginFrame();t3=95;assert(b3.allow('a',{kind:'cold'}));assert(!b3.allow('b',{kind:'cold'}));assert(b3.allow('cross',{kind:'cold',urgent:true}));t3=96;b3.beginFrame();t3=111;assert(b3.allow('b',{kind:'cold'}));assert.equal(b3.stats().nexusBudgetAged,2);assert.equal(b3.stats().nexusBudgetAgedDeferred,1);console.log('PASS: Flow 03 prevents multiple forced optional overruns per frame; urgent traversal stays immediate.');
