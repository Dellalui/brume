import assert from 'node:assert/strict';
import {nearSurfaceSpecs,nearSurfaceSpecSteps,createNearSurfacePlanner,surfaceSetKey} from '../dist/surface-sectors.mjs';
import {advancePlan} from '../dist/cooperative-plan.mjs';
const map={width:512,height:512,ground:{},environment:{season:'summer'}},entries=[];
for(let y=0;y<8;y++)for(let x=0;x<8;x++)entries.push([x+','+y,{signature:x+','+y,rects:[{x:x*16,y:y*16,w:16,d:16,height:2,type:0,paint:'',water:null}],cells:256}]);
const expected=nearSurfaceSpecs(map,entries,null),job={iterator:nearSurfaceSpecSteps(map,entries,null),done:false};let frames=0;
while(!advancePlan(job,()=>0,1.5,1))frames++;
assert(frames>=4,'one frame cannot build the entire staged plan');assert.deepEqual(job.result,expected);
const planner=createNearSurfacePlanner(),staged={iterator:planner.steps(map,entries,null),done:false};while(!advancePlan(staged,()=>0,1.5,2)){}
assert.equal(surfaceSetKey(staged.result),surfaceSetKey(expected));const live=planner.specs(map,entries,null);assert(live.every((s,i)=>s===staged.result[i]),'reuse exact prepared objects on commit');
console.log('PASS: cooperative near surface bins are exactly identical and reusable on commit.');
