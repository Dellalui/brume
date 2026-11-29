import assert from 'node:assert/strict';
import {liquidMeshData,liquidMeshSectors} from '../dist/liquid-flow.mjs';
import {createNaturalOceanMaterial} from '../dist/natural-water.mjs';
import {normalizeLiquidStyle} from '../dist/liquid-style.mjs';
const cells=[];
for(let y=0;y<20;y++)for(let x=0;x<40;x++)cells.push({x,y,z:-1,h:1,renderH:1,kind:'water',naturalSpill:true,spillTop:true,reservoirHead:0,source:false});
const result={cells,irregular:[{x:34.25,y:5,z:1,h:1,w:.5,d:.5,angle:.1,kind:'lava',style:normalizeLiquidStyle('lava'),source:true}]};
const canonical=batches=>batches.map(b=>JSON.stringify(b)).sort();
for(const size of [16,64]){
 const include=b=>b.x>=8,whole=liquidMeshData(result,include,32,size),steps=[...liquidMeshSectors(result,include,32,size,{x:39,y:0})];
 assert.deepEqual(canonical(steps.flat()),canonical(whole),'progressive sectors match full mesh');
 if(size===16){
  assert(steps.length>1);
  assert(Math.min(...steps[0].flatMap(b=>b.positions.filter((_,i)=>i%3===0)))>=32,'nearest sector first');
 }
}
const water=createNaturalOceanMaterial();
assert.equal(water.polygonOffset,true);
assert(water.polygonOffsetUnits>0);
water.dispose();
console.log('PASS: progressive liquid sectors, nearest-first ordering, shared boundaries and water depth bias.');
