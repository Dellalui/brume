import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {deriveLiquids,liquidMeshData,createLiquidCache} from '../dist/liquid-flow.mjs';
import {blockObject} from '../dist/construction.mjs';
const make=()=>{const m=W.newMap('liquids','Liquids',32,32);W.prepareBlocks(m);return m};
let m=make();W.setBlock(m,16,16,0,'water');
const saved=JSON.stringify(m);let result=deriveLiquids(m,W);
assert.equal(result.generated,112);assert.equal(JSON.stringify(m),saved);
assert(result.cells.some(b=>b.x===23&&b.y===16));assert(!result.cells.some(b=>b.x===24&&b.y===16));
assert(result.cells.find(b=>b.x===23&&b.y===16).renderH<result.cells.find(b=>b.x===17&&b.y===16).renderH);
assert(liquidMeshData(result).reduce((a,b)=>a+b.positions.length,0)<result.cells.length*108);
W.setBlock(m,17,16,0,'stone');assert(!deriveLiquids(m,W).cells.some(b=>b.x===17&&b.y===16));
m=make();W.setBlock(m,16,16,3,'water');result=deriveLiquids(m,W);
assert([0,1,2].every(z=>result.cells.some(b=>b.x===16&&b.y===16&&b.z===z)));assert(!result.cells.some(b=>b.z===3&&!b.source));
m=make();W.setBlock(m,16,16,0,'water');W.digGround(m,17,16);assert(deriveLiquids(m,W).cells.some(b=>b.x===17&&b.y===16&&b.z===-1));
m=make();W.setBlock(m,16,16,0,'lava');assert.equal(deriveLiquids(m,W).generated,24);
W.setBlock(m,16,16,0,'magma');assert.equal(deriveLiquids(m,W).cells.length,0);
m=make();m.objects.push(blockObject('water',16,16,0,1,1,1,0,'source'));assert.equal(deriveLiquids(m,W).generated,112);
m.objects.push(blockObject('stone',17,16,0,1,1,1,0,'wall'));assert(!deriveLiquids(m,W).cells.some(b=>b.x===17&&b.y===16));
const cache=createLiquidCache();result=cache(m,W,'mj');assert.equal(cache(m,W,'mj'),result);m.objects=[];m.buildRevision=1;assert.equal(cache(m,W,'mj').cells.length,0);
m=make();W.setBlock(m,16,16,0,'water');assert.equal(deriveLiquids(m,W,'mj',10).generated,10);
m=make();m.objects.push({...blockObject('water',16,16,0,1,1,1,0,'secret'),secret:true});assert.equal(deriveLiquids(m,W,'player').cells.length,0);
console.log('PASS: liquid sources, gravity, basin, range, obstacle, source deletion, cache, budget and exterior faces.');

for(const kind of ['water','lava']){
 const pool=W.newMap('pool','Pool',48,48);W.prepareBlocks(pool);
 for(let y=8;y<24;y++)for(let x=8;x<24;x++)W.setBlock(pool,x,y,0,kind);
 const packed=deriveLiquids(pool,W);
 assert.equal(packed.sourceCount,256);assert.equal(packed.activeSources,60);assert.equal(packed.passiveSources,196);
 assert(packed.cells.some(b=>b.x===16&&b.y===16&&b.source));
 W.setBlock(pool,16,16,0,null);
 const cut=deriveLiquids(pool,W);
 assert(cut.activeSources>packed.activeSources,'removing an interior block wakes its neighbours');
 assert(cut.cells.some(b=>b.x===16&&b.y===16&&!b.source),'the opening is filled by the frontier');
}

for(const kind of ['water','lava']){
 const slope=make();W.setBlock(slope,16,16,0,kind);W.digGround(slope,18,16);
 const routed=deriveLiquids(slope,W);
 assert(routed.cells.some(b=>b.x===17&&b.y===16&&b.z===0));
 assert(routed.cells.some(b=>b.x===18&&b.y===16&&b.z===-1),'gravity route reaches a nearby lower outlet');
 assert(!routed.cells.some(b=>b.x===15&&b.y===16&&b.z===0),'no uphill/equal-height radial branch when a lower outlet is reachable');
 const stack=make();W.setBlock(stack,16,16,0,kind);W.setBlock(stack,16,16,1,kind);
 const overflow=deriveLiquids(stack,W);
 assert(overflow.cells.some(b=>!b.source&&b.z===1&&b.x===17&&b.y===16),'an exposed stacked source can overflow');
 assert(overflow.activeSources===2);
}
console.log('PASS: gravity-prioritized outlets and exposed upper source overflow.');
