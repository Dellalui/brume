import assert from 'node:assert/strict';
import {normalizeSharedSphere,sphereCrossing,sphereTranslate,makeSharedSphere,sharedSphereVisual} from '../dist/rift-shared-sphere.mjs';
const p=(x,y=2,z=20)=>({x,y,z}),s=normalizeSharedSphere({center:p(10),destination:p(40),radius:5});
assert.equal(s.obstacles,'dark');assert.equal(s.external,true);assert.equal(s.internal,true);
assert.equal(normalizeSharedSphere({...s,radius:21}),null);
for(const axis of ['x','y','z'])for(const sign of [-1,1]){
 const near={...s.center,[axis]:s.center[axis]+sign*6},inside={...s.center,[axis]:s.center[axis]+sign*4},hit={...s.center,[axis]:s.center[axis]+sign*5};
 const entry=sphereCrossing(s,near,inside),exit=sphereCrossing(s,inside,near);
 assert.equal(entry.t,.5);assert(!entry.inside);assert.deepEqual(entry.hit,hit);
 assert.equal(exit.t,.5);assert(exit.inside);assert.deepEqual(exit.hit,hit);
 assert.equal(sphereCrossing({...s,external:false},near,inside),null);
 assert.equal(sphereCrossing({...s,internal:false},inside,near),null);
}
assert.equal(sphereCrossing(s,p(10),p(11)),null);
assert.equal(sphereCrossing(s,p(16),p(16)),null);
assert.equal(sphereCrossing(s,p(16,7),p(4,7)),null,'tangent is not a crossing');
assert.equal(sphereCrossing(s,p(15),p(14)).t,0);
assert.equal(sphereCrossing(s,p(15),p(16)).t,0);
assert.deepEqual(sphereTranslate(s,p(14)),p(44));
const map={id:'a',editLevel:0,groups:[{id:'decor',visible:true}]},until=Date.now()+25000;
const o=makeSharedSphere(map,{center:s.center,target:{fly:s.destination},radius:5,incoming:true},'sphere',until,{duration:25});
assert.equal(o.portalConfig.viewAccess,'all');assert.equal(o.portalConfig.riftUntil,until);assert.equal(o.target,'a');assert(o.portalConfig.riftSphere.incoming);
assert.equal(sharedSphereVisual(o).obstacles,'dark');assert.deepEqual(sharedSphereVisual(o).target.fly,s.destination);
assert.equal(sharedSphereVisual({...o,portalConfig:{...o.portalConfig,riftUntil:Date.now()-1}}),null);
console.log('PASS: shared sphere descriptor, six-axis contact, tangent, exact seam, translation, options and expiry.');
