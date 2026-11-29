import assert from 'node:assert/strict';
import * as water from '../dist/water-reflection.mjs';
import {normalizeWaterReflectionMethod} from '../dist/render-detail.mjs';
assert.equal(water.createWaterReflectionPass,undefined,'legacy unbounded reflection renderer remains removed');
assert.equal(water.configureWaterReflectionCamera,undefined);
assert.equal(normalizeWaterReflectionMethod('planar'),'planar');
assert.equal(normalizeWaterReflectionMethod('ssr'),'ssr-ray');
assert.equal(normalizeWaterReflectionMethod('ssr-ray'),'ssr-ray');
assert.equal(normalizeWaterReflectionMethod(undefined),'planar');
assert.deepEqual(water.reflectionPixelBudget(1920,1080,'balanced'),{w:960,h:540,count:518400});
assert.deepEqual(water.reflectionPixelBudget(1920,1080,'soft'),{w:480,h:270,count:129600});
assert.deepEqual(water.reflectionPixelBudget(1920,1080,'extreme'),{w:1920,h:1080,count:2073600});
assert.deepEqual(water.reflectionPixelBudget(3840,2160,'extreme'),{w:2048,h:1152,count:2359296});
assert.deepEqual(water.reflectionPixelBudget(1920,1080,'extreme',512),{w:512,h:288,count:147456});
assert.deepEqual(water.reflectionPixelBudget(0,0,'balanced'),{w:0,h:0,count:0});
assert.deepEqual(water.reflectionPixelBudget(1920,1080,'off'),{w:0,h:0,count:0});
assert.equal(water.reflectionSurface(water.WATER_REFLECTION_PROFILES.extreme,'crisp').distortion,0);
console.log('PASS: bounded screen-projection budgets, bounded budgets, separate planar preference and retained screen-space options.');

assert.deepEqual(water.NATURAL_WATER_LEVELS,[.002,6.002]);
assert.equal(water.naturalWaterPlaneIndex(6.002),1);assert.equal(water.naturalWaterPlaneIndex(.002),0);assert.equal(water.naturalWaterPlaneIndex(3),-1);
const two=water.reflectionPixelBudget(2472,1239,'extreme',2048,2);assert(two.count*2<=water.reflectionPixelBudget(2472,1239,'extreme').count);

assert.equal(normalizeWaterReflectionMethod('sspr'),'sspr');
