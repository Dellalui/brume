import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {blockTops} from '../dist/placed-geometry.mjs';
import {blockObject} from '../dist/construction.mjs';
import {groundAt,blockSize,BLOCKS} from '../dist/blocks.mjs';
// blockHeight lost its spreads; it must return the same maximum as before.
const reference=(map,x,y)=>{const c=map.blocks?.[`${Math.floor(x)},${Math.floor(y)}`];const tops=blockTops(map,x,y);if(!c)return Math.max(groundAt(map,x,y),...tops);return Math.max(groundAt(map,x,y),...tops,...Object.keys(c).filter(z=>BLOCKS[c[z]]?.solid).map(z=>Number(z)+blockSize(map,x,y,+z)))};
const map=W.newMap('h','H',24,24);W.prepareBlocks(map);
W.setBlock(map,3,3,0,'stone');W.setBlock(map,3,3,1,'stone',.5);W.setBlock(map,3,3,4,'water');W.setBlock(map,5,5,2,'glowstone');
map.objects.push(blockObject('stone',7,7,0,2,2,3,.4,'p1'),blockObject('stone',8,8,1,1,1,1,0,'p2'));map.buildRevision=(map.buildRevision||0)+1;
for(let y=0;y<24;y+=.5)for(let x=0;x<24;x+=.5)assert.equal(W.terrainSurface({x,y,w:1,d:1,type:'rock'},map),reference(map,x+.5,y+.5),x+','+y);
// fogRevision changes with the fog and only then.
const m=W.newMap('f','F',8,8);assert.equal(W.fogRevision(m),0);m.fog=['1,1'];const r1=W.fogRevision(m);assert(r1>0);assert.equal(W.fogRevision(m),r1);
m.fog.push('2,2');assert.notEqual(W.fogRevision(m),r1);const r2=W.fogRevision(m);m.fog=[...m.fog];assert.notEqual(W.fogRevision(m),r2);m.fog=[];assert.equal(W.fogRevision(m),0);
console.log('PASS: allocation-free blockHeight equals the spread version; fogRevision tracks fog edits.');
