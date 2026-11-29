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
