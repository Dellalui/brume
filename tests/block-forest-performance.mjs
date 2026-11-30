import assert from 'node:assert/strict';
import {blockForestTriangleBudget,selectBlockForestEntries} from '../dist/forest-clusters.mjs';
import {BLOCKS} from '../dist/blocks.mjs';
import {reliefPlan} from '../dist/relief-batches.mjs';
const origin={x:0,y:0},entries=Array.from({length:1000},(_,i)=>{const s={x:(i%40)*12-240,y:Math.floor(i/40)*12-150};return {s,dist:Math.hypot(s.x,s.y),template:{triangles:100+i%10*20}}});
const selected=selectBlockForestEntries(entries,origin,50000);
assert(selected.reduce((n,e)=>n+e.template.triangles,0)<=50000);
assert(entries.filter(e=>e.dist<=96).every(e=>selected.includes(e)));
assert(new Set(selected.map(e=>Math.floor(e.s.x/96)+','+Math.floor(e.s.y/96))).size>10);
assert.deepEqual(selected,selectBlockForestEntries(entries.slice().reverse(),origin,50000));
assert.equal(selectBlockForestEntries(entries,origin,Infinity),entries);
assert(blockForestTriangleBudget('normal')<blockForestTriangleBudget('high'));
assert(BLOCKS.treeleaves.opaque&&BLOCKS.darktreeleaves.opaque);
const cells=[],units=new Set();for(let x=0;x<4;x++)for(let y=0;y<4;y++)for(let z=0;z<4;z++){cells.push({x,y,z,h:1});units.add([x,y,z].join(','));}
const plans=reliefPlan(new Map([['treeleaves',cells]]),units,false,k=>BLOCKS[k]?.opaque,true,true);
assert(plans.some(p=>p.cells.some(b=>b.greedy)));assert(plans.reduce((n,p)=>n+p.cells.length*(p.face===null?12:2),0)===12);
console.log('PASS: fixed tree geometry budget, deterministic forest coverage and opaque voxel leaf merging.');
