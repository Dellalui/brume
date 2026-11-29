import assert from 'node:assert/strict';
import {advancePlan,finishPlan} from '../dist/cooperative-plan.mjs';
let now=0;
function* make(){for(let i=0;i<10;i++){now+=1;yield;}return ['coherent',10];}
const job={iterator:make(),done:false};assert.equal(advancePlan(job,()=>now,1.5),false);assert.equal(job.slices,2);
assert.equal(advancePlan(job,()=>now,1.5),false);assert.equal(job.slices,4);
while(!advancePlan(job,()=>now,1.5)){}
assert.deepEqual(job.result,finishPlan(make()));assert.equal(job.iterator,null);
const slices=job.slices;assert(advancePlan(job,()=>now));assert.equal(job.slices,slices);
console.log('PASS: cooperative preparation stops between indivisible slices and publishes only complete plans.');
