import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {treeExtent} from '../dist/unified-trees.mjs';
import {treeFootSupported,removeUnsupportedTrees} from '../dist/tree-support.mjs';
import {applyImpactBatch} from '../dist/throw-effects.mjs';
const m=W.newMap('support','Support',64,64);W.prepareBlocks(m);
const g=[[0,0,.5,.18,-1,'round'],[0,0,2,.14,0,'round'],[0,0,4,.06,1,'taper']],e=treeExtent(g);
function tree(id,x,y,z=0){return {...W.newObject('tree',0,0,id),...e,x:x-e.w/2,y:y-e.d/2,baseZ:z,treeGraph:g,material:'oak'}}
const a=tree('a',20.5,20.5),b=tree('b',30.5,30.5);m.objects=[a,b];
assert(treeFootSupported(m,a,W));W.digGround(m,20,20,1);
assert(!treeFootSupported(m,a,W));assert.deepEqual(removeUnsupportedTrees(m,W,{columns:new Set(['20,20'])}),['a']);assert.equal(m.objects[0],b);
W.setBlock(m,21,21,0,'stone',.5);const half=tree('half',21.5,21.5,.5);m.objects.push(half);assert(treeFootSupported(m,half,W));W.setBlock(m,21,21,0,null);assert.deepEqual(removeUnsupportedTrees(m,W),['half']);
const protectedTree={...tree('protected',20.5,20.5),locked:true};m.objects.push(protectedTree);assert.deepEqual(removeUnsupportedTrees(m,W),[]);
const c=tree('c',40.5,40.5);m.objects.push(c);
const result=applyImpactBatch(m,[{point:{x:40.5,y:40.5,z:-1},item:{power:3}}],W);assert(result.changes.treesRemoved.includes('c'));assert(m.objects.includes(b));assert(m.objects.includes(protectedTree));
console.log('PASS: real trunk support, half blocks, local excavations, protected trees and impact removal');
