import assert from 'node:assert/strict';
import {SSR_STEPS,SSR_DISTANCE,screenWaterFragment,projectionVertex,createScreenWaterPass} from '../dist/water-screen-reflection.mjs';
import {createNaturalOceanMaterial} from '../dist/natural-water.mjs';
assert.deepEqual(Object.values(SSR_STEPS),[16,24,40,64]);
assert(SSR_DISTANCE.extreme>SSR_DISTANCE.mirror);
assert(screenWaterFragment.includes('sceneDepth'));
assert(screenWaterFragment.includes('gl_FragDepth=d'));
assert(screenWaterFragment.includes('validHit'));
const water=createNaturalOceanMaterial(),pass=createScreenWaterPass(water);let renders=0;
assert.equal(pass.render({render(){renders++}},null,null),false);assert.equal(renders,1);assert.equal(pass.stats().waterSSRComposites,0);assert.equal(water.userData.oceanUniforms.oceanSSRMask.value,0);
pass.dispose();water.dispose();console.log('PASS: SSR bounded ray profiles, preserved depth and direct-render fallback.');

assert(projectionVertex.includes('gl_InstanceID'));assert(projectionVertex.includes('positionVS-2.*height*waterUp'));assert(screenWaterFragment.includes('projectedReflection'));assert.equal(pass.stats().waterSSPRPasses,0);
