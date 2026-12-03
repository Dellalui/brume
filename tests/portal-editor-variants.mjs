import assert from 'node:assert/strict';
import * as C from '../dist/construction.mjs';
import {PORTAL_SHAPES,portalIconPoints,portalItemShape,cyclePortalShape} from '../dist/portal-shapes.mjs';
import {normalizePortalConfig} from '../dist/portals.mjs';
const world={schematics:[]};
for(const shape of PORTAL_SHAPES){
 const item={kind:'object',type:'portal',portalShape:shape,yaw:45,step:1};
 const [o]=C.placement(item,{x:8,y:8,z:0},world,()=>shape);
 assert.equal(o.portalConfig.shape,shape);
 assert.equal(o.portalConfig.viewAccess,'all');
 assert.equal(o.facing,Math.PI/4);
 assert(C.itemName(item,world).startsWith('Portail'));
 const pts=portalIconPoints(shape);assert(pts.length>4);assert(pts.flat().every(Number.isFinite));assert.equal(pts,portalIconPoints(shape));
}
assert.equal(portalItemShape({portalShape:'bad'}),'circle');
assert.equal(cyclePortalShape('circle',-1),'shatter');
assert.equal(normalizePortalConfig({viewAccess:'mj'}).viewAccess,'mj');
console.log('PASS: nine portal slot variants, cached silhouettes, placement and public default.');
