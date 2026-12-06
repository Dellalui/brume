import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {portalCameraPathClear,clipPortalCameraPath,portalSupportHeight} from '../dist/navigation.mjs';
import {createRiftTransfer,translateRiftVolume,alignRiftLandingToFloor} from '../dist/rift-transfer.mjs';
const p=(x,y=4.25,z=20.5)=>({x,y,z}),camera={mode:'fly',fly:p(10.5),angle:.3,tilt:.1,roll:0},direction={x:1,y:0,z:0},impact={x:40,y:20.5,z:4.25};
function fixture(blockX=null){
 const map=W.newMap('continuity','Continuity',64,64);W.prepareBlocks(map);map.objects=[];
 if(blockX!==null)W.setBlock(map,blockX,20,4,'stone');
 const ctrl=createRiftTransfer({clear:portalCameraPathClear,clip:clipPortalCameraPath});
 const id=ctrl.arm(map,direction,0,2000,{riftVolume:true,riftVolumeShared:false,riftVolumeRadius:5});
 assert(ctrl.impact(map,id,impact,direction,camera,100));ctrl.markReady(map,400);
 return {map,ctrl,visual:ctrl.visual(map,400)};
}
{
 const {map,ctrl,visual:v}=fixture();const original=structuredClone(map.blocks);
 const result=ctrl.tryMove(map,p(14.5),p(17.5),420,camera);
 assert(result?.seamless);const expected=translateRiftVolume(p(17.5),v.center,v.target.fly);
 assert(Math.hypot(result.position.x-expected.x,result.position.y-expected.y,result.position.z-expected.z)<1e-8);
 assert.deepEqual(map.blocks,original);assert.equal(ctrl.active,false);
}
{
 const {map,ctrl}=fixture(14);const result=ctrl.tryMove(map,p(10.5),p(17.5),420,camera);
 assert(result?.blocked&&!result.crossing);assert(result.position.x<14);assert(ctrl.active);ctrl.reset();
}
{
 const {map,ctrl}=fixture(43);const result=ctrl.tryMove(map,p(14.5),p(17.5),420,camera);
 assert(result?.blocked&&!result.crossing);assert(result.position.x<15.5);assert(ctrl.active);ctrl.reset();
}
{
 const {map,ctrl,visual:v}=fixture(45);const result=ctrl.tryMove(map,p(14.5),p(17.5),420,camera);
 assert(result?.seamless);const expected=translateRiftVolume(p(17.5),v.center,v.target.fly);
 assert(result.position.x>v.target.fly.x+5&&result.position.x<expected.x&&result.position.x<45);
 assert(portalCameraPathClear(map,result.position,result.position));
}
// Supporting floors at different heights preserve the eye clearance.
{
 const map=W.newMap('height','Height',64,64);W.prepareBlocks(map);map.objects=[];
 W.setBlock(map,10,20,0,'stone');W.setBlock(map,40,20,0,'stone');W.setBlock(map,40,20,1,'stone');
 const source={x:10.5,y:2.5,z:20.5},landing={x:40.5,y:2.5,z:20.5};
 assert.equal(portalSupportHeight(map,source),1);assert.equal(portalSupportHeight(map,landing),2);
 const aligned=alignRiftLandingToFloor(map,source,landing,portalSupportHeight,portalCameraPathClear);
 assert.equal(aligned.y,3.5);assert(portalCameraPathClear(map,aligned,aligned));
}
console.log('PASS: real voxel source obstruction, destination entry obstruction, residual collision clipping and unchanged block data.');
