import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
// fogged()/fogCells() answer exactly like map.fog.includes(cellKey(x,y)).
const map=W.newMap('fog','Fog',32,32);W.prepareBlocks(map);
const reference=(x,y)=>map.fog.includes(W.cellKey(x,y));
const check=()=>{for(let y=-2;y<34;y+=.5)for(let x=-2;x<34;x+=.5)assert.equal(W.fogged(map,x,y),reference(x,y),x+','+y)};
map.fog=[];check();assert.equal(W.fogCells(map).size,0);
map.fog=['3,4','5,5','10,1'];check();
const same=W.fogCells(map);assert.equal(W.fogCells(map),same,'index reused while fog is unchanged');
map.fog=[...map.fog,'7,7'];check();assert.notEqual(W.fogCells(map),same,'replaced array rebuilds');
map.fog.push('8,8');check();map.fog.splice(0,1);check();
map.fog.length=0;check();delete map.fog;assert.equal(W.fogged(map,1,1),false);map.fog=['1,1'];
// sees / perception / ambientStrength keep their fog semantics.
const hero=W.newObject('hero',2,2,'hero');map.objects=[hero];const lights=W.buildLights(map);
map.fog=['4,2'];assert.equal(W.sees(map,hero,4,2,lights),false);assert.equal(W.sees(map,hero,4,2,lights,true),W.sees({...map,fog:[]},hero,4,2,lights));
assert.equal(W.perception(map,hero,4,2,lights).allowed,false);
const o=W.newObject('chest',4,2,'c');const opts={mode:'selected',map,sightAllowed:new Set(['4,2']),observers:[hero]};
assert.equal(W.ambientStrength(o,opts),0);map.fog=[];assert(W.ambientStrength(o,opts)>=0);
assert.equal(W.ambientStrength(o,{...opts,mode:'mj'}),1);
// Random edit sequence against the reference.
let seed=7;const rnd=n=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed%n};
map.fog=[];for(let i=0;i<400;i++){const k=W.cellKey(rnd(32),rnd(32));const op=rnd(3);if(op===0)map.fog=[...new Set([...map.fog,k])];else if(op===1)map.fog=map.fog.filter(v=>v!==k);else if(!map.fog.includes(k))map.fog.push(k);for(let j=0;j<20;j++){const x=rnd(32),y=rnd(32);assert.equal(W.fogged(map,x,y),reference(x,y))}}
console.log('PASS: fog index matches Array.includes across edits; sees, perception and ambientStrength unchanged.');
