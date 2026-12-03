import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {PORTAL_SHAPES,configureNewPortal,normalizePortalConfig,insidePortal,portalSegmentCrossing,portalFrame,portalBasis} from '../dist/portals.mjs';
import {portalShapeRadius,portalShapeIndex,portalHalfWidth,portalHalfHeight,portalShapeGLSL,PORTAL_APERTURE_PAD} from '../dist/portal-shapes.mjs';
const a=W.newMap('shape-a','A',64,64),b=W.newMap('shape-b','B',64,64),world={maps:[a,b]};
W.prepareBlocks(a);W.prepareBlocks(b);
const p=configureNewPortal(W.newObject('portal',8,8,'p'));a.objects.push(p);p.target=b.id;p.spawnX=24;p.spawnY=24;p.spawnZ=0;
assert.deepEqual(PORTAL_SHAPES.slice(0,4),['circle','arch','gate','rift']);assert.equal(PORTAL_SHAPES.length,9);
assert.equal(normalizePortalConfig({shape:'bad',frameWidth:100}).frameWidth,.2);
assert.equal(normalizePortalConfig({frameWidth:-1}).frameWidth,.015);
assert.equal(normalizePortalConfig({}).frameWidth,.075);
assert(insidePortal('gate',.9,.9));assert(!insidePortal('circle',.9,.9));
assert(!insidePortal('crack',.9,0));assert(insidePortal('crack',0,0));assert(insidePortal('tear',.7,0));
assert(!insidePortal('lens',.9,0));
assert(Math.abs(portalShapeRadius('gate',.9,.9)-.9)<1e-12);
assert(portalShapeGLSL.includes('float portalRadius('));
let checks=0;
for(const shape of PORTAL_SHAPES){
 p.portalConfig.shape=shape;assert.equal(normalizePortalConfig(p.portalConfig).shape,shape);assert(PORTAL_SHAPES[portalShapeIndex(shape)]===shape);
 // Polygonal profiles cannot have a gap between the left and right edge.
 for(let iy=-112;iy<=112;iy++){
  const y=iy/100;let inside=false,exited=false;
  for(let ix=-112;ix<=112;ix++){
   const x=ix/100,r=portalShapeRadius(shape,x,y);assert(Number.isFinite(r));assert.equal(insidePortal(shape,x,y),r<1);
   if(r<1){if(['crack','tear','shatter'].includes(shape))assert(!exited,shape+' has a disconnected row at '+y);inside=true;assert(Math.abs(x)<PORTAL_APERTURE_PAD&&Math.abs(y)<PORTAL_APERTURE_PAD);}
   else if(inside)exited=true;
  }
 }
 for(const pitch of [0,.63,Math.PI/2,-Math.PI/2]){
  p.portalConfig.pitch=pitch;p.facing=.7;const f=portalFrame(a,p,W),basis=portalBasis(f);
  for(const x of [-1.06,-.8,-.25,0,.25,.8,1.06])for(const y of [-.85,-.4,0,.4,.85]){
   if(Math.abs(portalShapeRadius(shape,x,y)-1)<1e-8)continue;
   const q=z=>Object.fromEntries(['x','y','z'].map(k=>[k,f[k]+basis.right[k]*x*portalHalfWidth(p.w)+basis.up[k]*y*portalHalfHeight(p.height)+basis.back[k]*z]));
   assert.equal(!!portalSegmentCrossing(world,a,q(.5),q(-.5),W),insidePortal(shape,x,y),shape+' pitch '+pitch+' at '+x+','+y);checks++;
  }
 }
}
console.log('PASS: nine shared aperture profiles, connected polygonal rows, padded bounds and '+checks+' inclined segment crossings.');
