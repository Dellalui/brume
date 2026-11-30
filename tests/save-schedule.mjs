import assert from 'node:assert/strict';
import {createSaveQueue} from '../dist/save-schedule.mjs';
let now=0,serial=0,allow=true;const timers=new Map(),flushed=[];
const q=createSaveQueue(partial=>flushed.push({at:now,partial}),{clock:()=>now,canPatch:()=>allow,setTimer:(fn,ms)=>{timers.set(++serial,{fn,at:now+ms});return serial},clearTimer:id=>timers.delete(id)});
function until(t){for(;;){const next=[...timers.entries()].filter(([id,job])=>job.at<=t).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;now=next[1].at;timers.delete(next[0]);next[1].fn()}now=t;}
q.queue(true);for(let t=100;t<1000;t+=100){until(t);q.queue(true)}until(1000);assert.deepEqual(flushed,[{at:1000,partial:true}]);until(1300);assert.deepEqual(flushed.at(-1),{at:1300,partial:false},'always finish with a quiet full checkpoint');
q.queue(true);for(let t=1400;t<2300;t+=100){until(t);q.queue(t!==1700)}until(2300);assert.equal(flushed.at(-1).partial,false,'world mutation dominates camera-only requests');
allow=false;q.queue(true);for(let t=2400;t<3300;t+=100){until(t);q.queue(true)}until(3300);assert.equal(flushed.at(-1).partial,false,'unconfirmed baseline forces full save');
q.queue(true);q.cancel();const count=flushed.length;until(5000);assert.equal(flushed.length,count);
console.log('PASS: bounded camera checkpoints, full quiet save, world-edit priority, fallback and cancellation.');

// Block-world navigation may use quiet camera-only checkpoints. A dirty
// world request must still dominate, and a stale baseline forces full.
let quiet=true;allow=true;const fast=createSaveQueue(partial=>flushed.push({at:now,partial}),{clock:()=>now,canPatch:()=>allow,canPatchQuiet:()=>quiet,setTimer:(fn,ms)=>{timers.set(++serial,{fn,at:now+ms});return serial},clearTimer:id=>timers.delete(id)});
fast.queue(true);until(5300);assert.deepEqual(flushed.at(-1),{at:5300,partial:true});let n=flushed.length;until(6600);assert.equal(flushed.length,n,'quiet camera patch does not requeue itself');
fast.queue(true);until(6700);fast.queue(false);until(7000);assert.equal(flushed.at(-1).partial,false,'edits cannot be downgraded to a camera patch');
allow=false;fast.queue(true);until(7300);assert.equal(flushed.at(-1).partial,false,'stale baseline still writes the full world');
allow=true;quiet=false;fast.queue(true);until(7600);assert.equal(flushed.at(-1).partial,false,'legacy quiet full saves unchanged');
console.log('PASS: verified quiet navigation patches without a full-world scan, exact mutation priority.');
