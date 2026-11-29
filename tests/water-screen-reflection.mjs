import assert from 'node:assert/strict';
import {SSR_STEPS,SSR_DISTANCE,screenWaterFragment,projectionVertex,createScreenWaterPass,SCREEN_WATER_STATUS,screenWaterStatusLabel} from '../dist/water-screen-reflection.mjs';
import {createNaturalOceanMaterial} from '../dist/natural-water.mjs';
assert.deepEqual(Object.values(SSR_STEPS),[16,24,40,64]);
assert(SSR_DISTANCE.extreme>SSR_DISTANCE.mirror);
assert(screenWaterFragment.includes('sceneDepth'));
assert(screenWaterFragment.includes('gl_FragDepth=d'));
assert(screenWaterFragment.includes('validHit'));
const water=createNaturalOceanMaterial(),pass=createScreenWaterPass(water);let renders=0;
assert.equal(pass.render({render(){renders++}},null,null),false);assert.equal(renders,1);assert.equal(pass.stats().waterSSRComposites,0);assert.equal(water.userData.oceanUniforms.oceanSSRMask.value,0);
assert.equal(water.depthWrite,true,'unsupported direct fallback must write depth');assert.equal(water.transparent,false,'no unordered shell blending');
pass.dispose();water.dispose();console.log('PASS: SSR bounded ray profiles, preserved depth and direct-render fallback.');

assert(projectionVertex.includes('gl_InstanceID'));assert(projectionVertex.includes('positionVS-2.*height*waterUp'));assert(screenWaterFragment.includes('projectedReflection'));assert.equal(pass.stats().waterSSPRPasses,0);

assert(screenWaterFragment.includes('waterPoint(vUv,d,planeOffset,p)'));assert.equal(pass.stats().waterSSRStatus,SCREEN_WATER_STATUS.off);assert.equal(screenWaterStatusLabel(SCREEN_WATER_STATUS.active),'SSPR actif');assert.equal(screenWaterStatusLabel(SCREEN_WATER_STATUS.active,'ssr-ray'),'SSR actif');

assert(screenWaterFragment.includes('projectedInlandColor'));assert.equal(pass.stats().waterSSRPlaneMask,0);

assert(screenWaterFragment.includes('reflectionLOD'));assert(screenWaterFragment.includes('rayBudget'));assert(screenWaterFragment.includes('*detailFade;'));

assert(screenWaterFragment.includes('slopeNormal(vUv,p,footprint)'));assert(screenWaterFragment.includes('waterNeighbour'));

assert(screenWaterFragment.includes('mediumDensity'));assert.equal(screenWaterStatusLabel(SCREEN_WATER_STATUS.immersed),'immersion');

assert(screenWaterFragment.includes('planarReflection'));assert.equal(screenWaterStatusLabel(SCREEN_WATER_STATUS.active,'planar'),'Miroir hors champ actif');assert.equal(pass.stats().waterMirrorPasses,0);

assert(screenWaterFragment.includes('abs(tag-.0625)<.015'));
assert(screenWaterFragment.includes('texelFetch(sceneColor,cell,0).a<.5'));

assert(screenWaterFragment.includes('if(reflectionMix>0.&&mediumDensity<=0.'));
