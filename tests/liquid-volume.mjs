import assert from 'node:assert/strict';
import {createLiquidRuns,liquidBoundary,settleLiquidVolumes,LIQUID_QUANTA,liquidTriangleHeight} from '../dist/liquid-volume.mjs';
import {deriveLiquids,liquidMeshData,liquidVolumeAt,liquidVolumeStats} from '../dist/liquid-flow.mjs';
import * as W from '../dist/world.mjs';
import {blockObject,placement} from '../dist/construction.mjs';
const full=(x,y,z,kind='water')=>({x,y,z,h:1,renderH:1,kind,source:true});
const cube=[];for(let z=0;z<8;z++)for(let y=0;y<8;y++)for(let x=0;x<8;x++)cube.push(full(x,y,z));
const index=createLiquidRuns(cube);assert.equal(index.stats.runs,64);assert.equal(index.stats.volume,512);assert.equal(index.at(4,4,7.5).kind,'water');assert(!index.at(4,4,8));
const front=liquidBoundary(cube);assert.equal(front.buried.size,216);assert.equal(front.boundary.length,296);
const result={cells:cube,irregular:[]};const mesh=liquidMeshData(result);assert(mesh.length>0);assert.equal(liquidVolumeStats(result).liquidBuriedCells,216);assert.equal(liquidVolumeAt(result,3.5,3.5,4).surface,8);
assert.equal(liquidTriangleHeight([[0,0,0],[0,1,1],[1,2,1],[1,1,0]],.25,.75),1);
const seed=[{x:2,y:2,z:3,h:1,kind:'water'}];
const open=(x,y,z)=>x>=0&&x<5&&y>=0&&y<5&&z>=0&&z<6;
const settled=settleLiquidVolumes(seed,{isOpen:open});assert.equal(settled.units,LIQUID_QUANTA);assert.equal(settled.rejectedUnits,0);assert(settled.cells.every(b=>b.z===0));assert(settled.cells.length>1);assert.equal(settled.pending,0);assert.deepEqual(settleLiquidVolumes(seed,{isOpen:open}),settled);
const blocked=settleLiquidVolumes(seed,{isOpen:open,maxCells:1,maxVisits:1});assert.equal(blocked.units,LIQUID_QUANTA);assert(blocked.limited);
for(const kind of ['water','lava']){
 const m=W.newMap(kind,kind,32,32);W.prepareBlocks(m);
 const o={...blockObject(kind,16,16,2,1,1,1,0,'finite'),liquidMode:'volume'};m.objects=[o];const save=JSON.stringify(m);
 const f=deriveLiquids(m,W);assert.equal(JSON.stringify(m),save);assert.equal(f.finite.units,16);assert.equal(f.finite.rejectedUnits,0);assert(f.cells.every(b=>b.finite&&b.z===0));assert(f.cells.length>1);assert(f.cells.every(b=>b.kind===kind));assert(liquidMeshData(f).length);
 const q=f.cells[0];assert.equal(liquidVolumeAt(f,q.x+.5,q.y+.5,q.z+.005).kind,kind);
 assert.equal(placement({kind:'block',material:kind,w:1,d:1,h:1,step:1,liquidMode:'volume'},{x:16.5,y:16.5,z:0},{},()=>kind)[0].liquidMode,'volume');
}
console.log('PASS: compressed column intervals, buried-cell shell, exact surface sampling, finite water/lava mass, deterministic bounded gravity and placement.');

// A liquid is a volume at arbitrary altitude, not an infinite sea plane.
const {liquidMediumAt}=await import('../dist/liquid-medium.mjs');
const pool=W.newMap('immersion','Immersion',32,32);W.prepareBlocks(pool);
const waterResult={cells:[full(10,10,2),full(10,10,3)],irregular:[]};
const medium=liquidMediumAt(pool,W,waterResult,10.5,10.5,2.5);
assert.equal(medium.kind,'water');assert.equal(medium.surface,4);
assert(!liquidMediumAt(pool,W,waterResult,10.5,10.5,4.1));assert(!liquidMediumAt(pool,W,waterResult,11.5,10.5,2.5));
