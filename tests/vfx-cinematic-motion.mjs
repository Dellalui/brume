import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {lightningStrands,impactLightningPulse,createLightning} from '../dist/lightning.mjs';
import {billowFrame,billowParticle,fragmentParticle,flashFrame,impactProxy} from '../dist/vfx-motion.mjs';
import {createThrowVisuals} from '../dist/throw-visuals.mjs';
import {createSpellBodies} from '../dist/spell-bodies.mjs';
import {EFFECT_TYPES} from '../dist/effect-recipes.mjs';
const seed={a:.7,r:.9,up:.8,size:.9,spin:1.2,phase:.34};
for(const quality of ['minimal','low','balanced','high','ultra']){
 const paths=lightningStrands(4,12,quality,false,123);
 assert.deepEqual(paths,lightningStrands(4,12,quality,false,123));
 assert.deepEqual(paths[0].points.at(-1),[0,.045,0]);
 assert(paths.flatMap(s=>s.points).flat().every(Number.isFinite));
 assert(paths.reduce((n,s)=>n+s.points.length-1,0)<=128);
 for(const branch of paths.slice(1))assert(paths[0].points.includes(branch.points[0])||paths.some(s=>s.points.includes(branch.points[0])));
 const bolt=createLightning({mode:'impact',seed:123,size:4,height:12,quality});
 bolt.update(0);assert(bolt.group.visible);
 const mesh=bolt.group.children[0],positions=mesh.geometry.attributes.position,bytes=positions.array.slice(),version=positions.version;
 bolt.update(.12);bolt.update(.30);
 assert.equal(positions.version,version,'successive strokes must keep the original channel and buffer');
 assert.deepEqual(positions.array,bytes);assert(mesh.material.fragmentShader.includes('exp(-x*x*57.)'));
 assert(mesh.geometry.drawRange.count<=128*12);
 bolt.update(.65);assert(!bolt.group.visible);bolt.dispose();
}
assert(impactLightningPulse(0)>impactLightningPulse(.105));assert(impactLightningPulse(.105)>impactLightningPulse(.065));assert(impactLightningPulse(.22)>impactLightningPulse(.18));assert.equal(impactLightningPulse(.65),0);
const b=billowParticle(seed,billowFrame('blast','smoke',.75),5),d=billowParticle(seed,billowFrame('dust','smoke',.75),5),f=billowParticle(seed,billowFrame('fire','smoke',.75),5);
assert(Math.hypot(d.x,d.z)>Math.hypot(b.x,b.z));assert(f.y>b.y&&b.y>d.y);
assert(fragmentParticle(seed,'blast',.4,5).y>fragmentParticle(seed,'blast',1.45,5).y);
assert(fragmentParticle(seed,'void',.2,5).x!==fragmentParticle(seed,'void',1,5).x);
assert(flashFrame('storm',.105,impactLightningPulse(.105)).opacity>flashFrame('storm',.065,impactLightningPulse(.065)).opacity);
const kinds=EFFECT_TYPES.filter(t=>t.id!=='nuclear').map(t=>t.id);
for(const k of kinds)for(const age of [0,.03,.2,.6,1.4,2.99]){
 const p=impactProxy(k,age,3,4,impactLightningPulse(age));assert([p.opacity,p.width,p.height,p.lift].every(Number.isFinite));assert(p.opacity>=0&&p.opacity<=1&&p.width>0&&p.height>0);
}
assert.equal(impactProxy('shockwave',.2,3,4).flat,true);
// Black holes no longer enter the sprite overflow path.
const bodies=createSpellBodies();
for(const k of kinds){
 const body=bodies.create(k,'balanced','sphere','#a5dfff');
 body.update(.25,4);
 if(k==='blackhole'){assert(body.core.visible&&body.disc.visible);assert.equal(body.core.geometry.type,'SphereGeometry');body.dispose();continue;}
 const core=body.group.getObjectByName('Noyau turbulent 3D');
 assert.equal(core.visible,!['storm','distortion','shockwave','blackhole'].includes(k));
 assert.equal(core.material.uniforms.gasVolume.value,['blast','fire','dust','toxic'].includes(k)?1:0);
 if(['blast','fire'].includes(k)){assert(!core.isInstancedMesh);assert(core.material.uniforms.boundsSize.value.toArray().every(Number.isFinite));}else assert(core.instanceMatrix.array.every(Number.isFinite));body.dispose();
}
bodies.dispose();
const fx=createThrowVisuals({burst(){return{group:new T.Group(),update(){},dispose(){}}}}),camera=new T.PerspectiveCamera(60,1,.1,200);
camera.position.set(0,5,20);camera.lookAt(0,2,0);
const event=(id,kind,age=.08)=>({id,phase:'impact',position:{x:0,y:0,z:0},config:{id:kind,color:'#9ccfff',duration:3,radius:3,visualScale:1,strength:1,shape:'sphere'},age});
const many=Array.from({length:48},(_,i)=>event('m'+i,kinds[i%kinds.length]));
fx.update(many,.08,camera,'minimal');assert.equal(fx.stats().active,8);assert.equal(fx.stats().simplified,40);
const proxy=fx.group.getObjectByName('Impacts simplifiés');assert(proxy?.isInstancedMesh);assert(proxy.geometry.attributes.effectData.array.every(Number.isFinite));
fx.update([],4,camera,'minimal');assert.equal(fx.stats().simplified,0);assert.equal(proxy.parent,null);
const holes=Array.from({length:18},(_,i)=>event('hole'+i,'blackhole',.2));
fx.update(holes,.2,camera,'minimal');assert.equal(fx.stats().active,8);assert.equal(fx.stats().simplified,10);
assert.equal(fx.group.getObjectByName('Horizons 3D simplifiés').count,10);assert.equal(fx.group.getObjectByName('Disques 3D simplifiés').count,10);assert(!fx.group.getObjectByName('Impacts simplifiés'));
fx.update([],4,camera,'minimal');assert.equal(fx.stats().simplified,0);
const refracting=['distortion','shockwave','blackhole','distortion'].map((k,i)=>event('r'+i,k,.2));
fx.update(refracting,.2,camera,'high');assert(fx.optical.scene.children.filter(m=>m.visible).length<=2,'one existing framebuffer pass, two ordinary lenses maximum');
fx.update([],4,camera,'high');assert.equal(fx.optical.scene.children.filter(m=>m.visible).length,0);
fx.dispose();
console.log('PASS: stable branched lightning, bounded family-specific smoke and fragments, no colored pressure shells, recognizable overflow and capped refraction.');
