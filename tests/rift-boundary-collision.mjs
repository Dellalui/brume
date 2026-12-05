import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {createPortalBoundaryQuery,portalCameraPathClear} from '../dist/navigation.mjs';
import {sampleRiftBoundary,boundaryDirection} from '../dist/rift-boundary-sampling.mjs';
const map=W.newMap('boundary','Boundary',64,64);W.prepareBlocks(map);map.objects=[];
const center={x:32.5,y:4.5,z:32.5},radius=5;
W.setBlock(map,37,32,4,'stone');
const q=createPortalBoundaryQuery(map,center,radius);
assert.equal(q({x:37.5,y:4.5,z:32.5}),false);
assert.equal(q({x:27.5,y:4.5,z:32.5}),true);
const mask=sampleRiftBoundary(center,radius,q,128);
assert(mask.blocked>0&&mask.blocked<mask.data.length);
for(let y=0;y<64;y+=4)for(let x=0;x<128;x+=4){
 const n=boundaryDirection((x+.5)/128,(y+.5)/64),p={x:center.x+radius*n.x,y:center.y+radius*n.y,z:center.z+radius*n.z};
 assert.equal(q(p),portalCameraPathClear(map,p,p),JSON.stringify(p));
 assert.equal(mask.data[y*128+x],q(p)?0:255);
}
W.setBlock(map,37,32,4,null);assert(createPortalBoundaryQuery(map,center,radius)({x:37.5,y:4.5,z:32.5}));
const edge={x:2,y:4.5,z:32.5},eq=createPortalBoundaryQuery(map,edge,5);
assert(!eq({x:-3,y:4.5,z:32.5}));
console.log('PASS: boundary query agrees with real navigation and reflects voxel edits and world limits.');
