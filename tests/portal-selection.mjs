import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import * as C from '../dist/construction.mjs';
import {PORTAL_SHAPES,portalShapeOutline,portalShapeContains,portalShapeName,portalSlotShape} from '../dist/portal-shapes.mjs';
import {createPortalModel,portalSurfaceHit,portalSelectionHit} from '../dist/portal-visuals.mjs';
const a=W.newMap('portal-selection','A',32,32),world={maps:[a]};
W.prepareBlocks(a);
for(const shape of PORTAL_SHAPES){
 const item={kind:'object',type:'portal',portalShape:shape,yaw:25,step:1},o=C.placement(item,{x:10,y:12,z:0},world,()=>shape)[0];
 assert.equal(o.portalConfig.shape,shape);assert.equal(o.portalConfig.viewAccess,'all');assert(C.itemName(item,world).includes(portalShapeName(shape)));assert.equal(portalSlotShape({variant:shape}),shape);
 const outline=portalShapeOutline(shape);assert.equal(portalShapeOutline(shape),outline);assert(outline.length>=4&&outline.every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)));
 for(const pitch of [0,.5,Math.PI/2]){
  const model=createPortalModel({...o,portalConfig:{...o.portalConfig,pitch}}),surface=model.userData.portalSurface;model.position.set(500000,2,500000);model.rotation.y=.7;model.updateMatrixWorld(true);
  surface.geometry.setDrawRange(0,0);
  const normal=new T.Vector3(0,0,1).transformDirection(surface.matrixWorld);
  for(const [x,y]of [[0,0],[.9,.9],[.3,.4],[-1.02,0]]){
   const point=surface.localToWorld(new T.Vector3(x*o.w/2,y*o.height/2,0)),ray=new T.Raycaster(point.clone().addScaledVector(normal,2),normal.clone().negate(),0,3);
   assert.equal(!!portalSurfaceHit(surface,ray),portalShapeContains(shape,x,y),shape+' '+pitch+' '+x+','+y);
   assert.equal(ray.intersectObject(surface).length>0,portalShapeContains(shape,x,y));
  }
  surface.geometry.dispose();surface.material.dispose();
 }
}
const model=createPortalModel({w:2,height:2,d:.24,portalConfig:{shape:'gate'}}),surface=model.userData.portalSurface;model.updateMatrixWorld(true);
const rayAt=(x,z=2,far=10)=>new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,0,-1),0,far);
assert(!portalSurfaceHit(surface,rayAt(1.04)));assert(portalSelectionHit(surface,rayAt(1.04),.06));assert(!portalSelectionHit(surface,rayAt(1.3),.06));assert(!portalSelectionHit(surface,rayAt(1.04,2,1.5),.06));
const edge=new T.Raycaster(new T.Vector3(3,1,.03),new T.Vector3(-1,0,0),0,10);
assert(!portalSurfaceHit(surface,edge));assert(portalSelectionHit(surface,edge,.05));
surface.geometry.dispose();surface.material.dispose();
console.log('PASS: portal variant placement/name, cached silhouettes, analytic hits independent of render buffers, inclined/large-coordinate selection, narrow border and edge-on tolerance.');
