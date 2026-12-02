import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {configureNewPortal,portalFrame,portalBasis,portalTransformDirection,flyPortalCrossing,normalizePortalConfig} from '../dist/portals.mjs';
import {createPortalModel,portalViewMatrix,clipAperturePolygon,updatePortalAperture,portalVertex,portalFragment} from '../dist/portal-visuals.mjs';
import {perspectiveCamera} from '../dist/navigation.mjs';
import {rotationRing,ringAngle,rotationDelta} from '../dist/portal-gizmo.mjs';

const a=W.newMap('pitch-a','A',64,64),b=W.newMap('pitch-b','B',64,64),world={maps:[a,b]};
W.prepareBlocks(a);W.prepareBlocks(b);
const pa=configureNewPortal(W.newObject('portal',8,8,'pa')),pb=configureNewPortal(W.newObject('portal',24,24,'pb'));
pa.target=b.id;pa.targetPortal=pb.id;pb.target=a.id;pb.targetPortal=pa.id;a.objects.push(pa);b.objects.push(pb);
const vec=v=>new T.Vector3(v.x,v.y,v.z),frame=p=>new T.Matrix4().compose(vec(p),new T.Quaternion().setFromEuler(new T.Euler(p.pitch,-p.heading,0,'YXZ')),new T.Vector3(1,1,1));
const camera=(map,pose,position)=>perspectiveCamera({...map,camera:{...map.camera,mode:'fly',...pose,fly:position}},null,800,600);
let checks=0;
for(const pitch of [0,.38,-.72,Math.PI/2,-Math.PI/2])for(const destPitch of [0,.53,-Math.PI/2,Math.PI/2])for(const heading of [0,1.1]){
 pa.facing=heading;pb.facing=-.6;pa.portalConfig.pitch=pitch;pb.portalConfig.pitch=destPitch;
 const src=portalFrame(a,pa,W),dst=portalFrame(b,pb,W),basis=portalBasis(src),origin=vec(src).addScaledVector(vec(basis.right),.17).addScaledVector(vec(basis.up),.22);
 const from=origin.clone().addScaledVector(vec(basis.back),.4),to=origin.clone().addScaledVector(vec(basis.back),-.7);
 for(const pose of [{angle:.32,tilt:.4,roll:.2},{angle:-Math.PI/4,tilt:0,roll:0},{angle:.9,tilt:1,roll:-.6}]){
  const exit=flyPortalCrossing(world,a,from,to,pose.angle,W,pose);assert(exit,'3D swept plane crosses aperture');
  const sourceCamera=camera(a,pose,to),matrix=portalViewMatrix(frame(src),frame(dst),sourceCamera.matrixWorld),expected=new T.Vector3().setFromMatrixPosition(matrix);
  assert(expected.distanceTo(vec(exit.position))<1e-8,'position agrees with rendered chart');
  const actual=camera(b,exit,exit.position).matrixWorld;
  for(const col of [0,1,2])assert(new T.Vector3().setFromMatrixColumn(actual,col).distanceTo(new T.Vector3().setFromMatrixColumn(matrix,col))<1e-7,'camera orientation agrees with rendered chart');
  const d=vec({x:.3,y:.4,z:.5}),r=portalTransformDirection(portalTransformDirection(d,src,dst),dst,src);assert(d.distanceTo(vec(r))<1e-9);
  assert(Math.abs(d.length()-vec(exit.transformDirection(d)).length())<1e-9);
  checks++;
 }
 const outside=origin.clone().addScaledVector(vec(basis.right),pa.w*2);
 assert.equal(flyPortalCrossing(world,a,outside.clone().addScaledVector(vec(basis.back),1),outside.clone().addScaledVector(vec(basis.back),-1),0,W),null);
}
assert.equal(normalizePortalConfig({pitch:5}).pitch,Math.PI/2);
assert.equal(normalizePortalConfig({}).pitch,0);
const model=createPortalModel(pa),surface=model.userData.portalSurface,rim=model.userData.portalRim;
assert.equal(surface.rotation.x,pa.portalConfig.pitch);assert.equal(rim.rotation.x,surface.rotation.x);
assert.equal(surface.position.y,rim.position.y);
model.position.set(500000,0,500000);surface.rotation.x=rim.rotation.x=0;model.updateMatrixWorld(true);
const c=new T.PerspectiveCamera(75,4/3,.05,180),g=surface.geometry,original=g.attributes.position;
const project=()=>clipAperturePolygon(g.parameters.width,g.parameters.height,new T.Matrix4().multiplyMatrices(c.matrixWorldInverse,surface.matrixWorld).premultiply(c.projectionMatrix).elements);
for(const distance of [.005,.015,.04,.08])for(const yaw of [0,.45,1.0,1.5]){
 c.position.set(500000,pa.height/2,500000+distance);c.lookAt(c.position.clone().add(new T.Vector3(Math.sin(yaw),0,-Math.cos(yaw))));c.updateMatrixWorld(true);
 const p=project();assert(p.rect&&p.poly.length>=3);assert(p.poly.every(v=>v.cw>=.00001-1e-8&&Math.abs(v.cx)<=v.cw+1e-8&&Math.abs(v.cy)<=v.cw+1e-8));
 if(yaw===0&&distance<.04)assert(p.rect.w>.999&&p.rect.h>.999,'near opening covers the full screen');
 assert.equal(updatePortalAperture(surface,p),p.near);assert.equal(surface.material.uniforms.nearClip.value,Number(p.near));
 assert(g.drawRange.count<=48&&g.drawRange.count%3===0);assert.equal(g.attributes.position,original,'no per-frame GPU buffer allocation');
}
c.position.set(500000,pa.height/2,500005);c.lookAt(500000,pa.height/2,500000);c.updateMatrixWorld(true);
assert(!updatePortalAperture(surface,project()));assert.equal(g.drawRange.count,6);assert(surface.frustumCulled);
assert(portalVertex.includes('vCaptureClip=gl_Position;'));assert(!portalVertex.includes('gl_FragDepth')&&!portalFragment.includes('gl_FragDepth'));
c.position.set(6,7,10);c.lookAt(0,1.5,0);c.updateMatrixWorld(true);
const ring=rotationRing(c,new T.Vector3(0,1.5,0),2,800,600,.5,'pitch'),point=ring.points[24],hit=ringAngle(ring,point.x,point.y,Math.PI/2);
assert(hit&&Math.abs(rotationDelta(hit.angle,Math.PI/2))<.001);
console.log('PASS: '+checks+' three-dimensional rigid portal camera transforms, inclined aperture rejection, full near-plane coverage and bounded geometry, pitch ring.');
