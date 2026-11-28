import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {cloudSamplingOrigin,CLOUD_NOISE_SCALE,CLOUD_MAX_DISTANCE,createEnvironment} from '../dist/environment.mjs';
const time=120.25,wind=.5;
for(const [x,y,z] of [[0,4,0],[131072.125,42,131072.375],[262130.999,70,262130.123],[-18.5,56,-2.125]]){
 const origin=cloudSamplingOrigin({x,y,z},time,wind);
 assert(origin.cell.every(Number.isInteger));
 assert(origin.fraction.every(f=>f>=0&&f<1));
 const expected=[x*CLOUD_NOISE_SCALE+time*wind*.015,y*CLOUD_NOISE_SCALE,z*CLOUD_NOISE_SCALE+time*wind*.007];
 for(let i=0;i<3;i++)assert.equal(origin.cell[i]+origin.fraction[i],expected[i]);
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
assert(shader.includes('int samples=int(clamp'));assert(shader.includes('i<48'));assert(shader.includes('cloudNoise(q,4'));assert(shader.includes('angularFootprint'));assert(shader.includes('floor(gl_FragCoord.xy)'));
assert(!shader.includes('cameraPosition+d*(a+'));
env.dispose();
console.log('PASS: cloud lattice continuity, subpixel movement, bounded adaptive ray sampling, stable uniforms and quality controls.');
