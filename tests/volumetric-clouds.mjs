import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {cloudSamplingOrigin,CLOUD_NOISE_SCALE,CLOUD_MAX_DISTANCE,createEnvironment,cloudAltitude,cloudAltitudeOffset,cloudHeightSetting,cloudRayDistance,cloudProfile} from '../dist/environment.mjs';
const time=120.25,wind=.5;
for(const [x,y,z] of [[0,4,0],[131072.125,42,131072.375],[262130.999,70,262130.123],[-18.5,56,-2.125]]){
 const origin=cloudSamplingOrigin({x,y,z},time,wind);
 assert(origin.cell.every(Number.isInteger));
 assert(origin.fraction.every(f=>f>=0&&f<1));
 const expected=[(x+time*wind*.24)*CLOUD_NOISE_SCALE,y*CLOUD_NOISE_SCALE,(z+time*wind*.11)*CLOUD_NOISE_SCALE];
 // Recombining floor(q) and q-floor(q) can lose a few ULPs near zero,
 // especially for negative coordinates. Keep a machine-precision bound.
 for(let i=0;i<3;i++){
  const reconstructed=origin.cell[i]+origin.fraction[i];
  const tolerance=4*Number.EPSILON*Math.max(1,Math.abs(expected[i]));
  assert(Math.abs(reconstructed-expected[i])<=tolerance,'cloud origin reconstruction');
 }
 const next=cloudSamplingOrigin({x:x+.001,y,z},time,wind);
 assert(Math.abs((next.cell[0]-origin.cell[0])+(next.fraction[0]-origin.fraction[0])-.001*CLOUD_NOISE_SCALE)<1e-10);
}
// Cross a whole noise-cell boundary without wrapping the physical position.
const edge=10/CLOUD_NOISE_SCALE,lo=cloudSamplingOrigin({x:edge-.001,y:0,z:0},0,0),hi=cloudSamplingOrigin({x:edge+.001,y:0,z:0},0,0);
assert.equal(hi.cell[0]-lo.cell[0],1);
assert(Math.abs(1+hi.fraction[0]-lo.fraction[0]-.002*CLOUD_NOISE_SCALE)<1e-10);
assert(CLOUD_MAX_DISTANCE>300);
const scene=new T.Scene(),env=createEnvironment(scene),camera=new T.PerspectiveCamera();
camera.position.set(131072.125,4,131072.375);
const map={id:'clouds',environment:{enabled:true,quality:'balanced',clouds:.68,wind},renderSettings:{}};
for(const [quality,steps]of [['low',8],['balanced',12],['high',24],['off',12]]){
 map.environment.quality=quality;env.update(map,camera,time);
 assert.equal(env.uniforms.steps.value,steps);assert.equal(env.uniforms.coverage.value,quality==='off'?0:.68);
 const origin=cloudSamplingOrigin(camera.position,time,wind);assert.deepEqual(env.uniforms.cloudOriginCell.value.toArray(),origin.cell);assert.deepEqual(env.uniforms.cloudOriginFraction.value.toArray(),origin.fraction);
}
const shader=env.sky.material.fragmentShader;
assert(shader.includes('int samples=int(clamp'));assert(shader.includes('i<48'));assert(shader.includes('cloudNoise(q,4'));assert(shader.includes('angularFootprint'));assert(shader.includes('float cloudBank(vec2'));assert(shader.includes('float threshold=mix(.91,.15,effective)'));assert(shader.includes('floor(gl_FragCoord.xy)'));
assert(!shader.includes('cameraPosition+d*(a+'));
// Existing V4 saves use the new height reference without rewriting the map.
const highMap={terrainGenerator:{version:4,mountainHeight:256},environment:{enabled:true,quality:'balanced',clouds:.4,cloudHeight:52,wind}};
assert.equal(cloudAltitudeOffset(highMap),288);
assert.equal(cloudAltitude(highMap),340);
assert.equal(cloudAltitude({environment:{cloudHeight:52}}),52);
const original=JSON.stringify(highMap);
for(const altitude of [4,250,400]){
 camera.position.y=altitude;env.update(highMap,camera,time);
 assert.equal(env.uniforms.cloudHeight.value,340);
 assert.equal(env.uniforms.cloudMaxDistance.value,1700);
 assert.equal(env.uniforms.steps.value,12);
}
assert.equal(JSON.stringify(highMap),original,'no mutation of old saves');
highMap.environment.cloudHeight=cloudHeightSetting(highMap,600);
assert.equal(cloudAltitude(highMap),600);
assert.equal(cloudAltitude({...highMap,environment:{cloudHeight:cloudHeightSetting(highMap,1201)}}),1200);
assert.equal(cloudAltitude({...highMap,environment:{cloudHeight:cloudHeightSetting(highMap,20)}}),20);
assert.equal(cloudRayDistance(600),3000);
const clear=cloudProfile({weather:'clear',clouds:.4,cloudSize:1}),storm=cloudProfile({weather:'rain',clouds:1,intensity:1,cloudSize:2});
assert(storm.thickness>clear.thickness);assert.equal(storm.scale,clear.scale/2);assert.equal(clear.scale,CLOUD_NOISE_SCALE);
highMap.environment.cloudSize=2;highMap.environment.cloudSoftness=.8;env.update(highMap,camera,time);
assert.equal(env.uniforms.cloudScale.value,CLOUD_NOISE_SCALE/2);assert.equal(env.uniforms.cloudSoftness.value,.8);
env.dispose();
console.log('PASS: cloud lattice continuity, subpixel movement, bounded adaptive ray sampling, stable uniforms and quality controls.');
