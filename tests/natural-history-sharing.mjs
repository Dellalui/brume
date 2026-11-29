import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {capture,captureWorld,materialize} from '../dist/history.mjs';
import {cutTreeGraph,resizeDamagedTree} from '../dist/tree-damage.mjs';
import {createLiquidCache,deriveLiquids} from '../dist/liquid-flow.mjs';
import {blockObject} from '../dist/construction.mjs';
const map=W.newMap('history','History',32,32);W.prepareBlocks(map);
const graph=[[0,0,0,.2,-1,'round'],[0,0,3,.1,0,'round'],[1,0,4,.05,1,'round']];
const tree={...W.newObject('tree',12,12,'natural'),treeGraph:graph,naturalTreeSite:'12,12'};
const mutable={...W.newObject('tree',14,14,'regular'),treeGraph:structuredClone(graph)};
map.objects=[tree,mutable];const world={maps:[map]};
const a=captureWorld(world);assert.equal(a.maps[0].objects[0].treeGraph,graph);assert(Object.isFrozen(graph)&&graph.every(Object.isFrozen));
assert.equal(captureWorld(world),a);
W.setBlock(map,4,4,0,'stone');mutable.treeGraph[1][2]=2.5;
const b=captureWorld(world);assert.equal(b.maps[0].objects[0].treeGraph,graph);assert.equal(a.maps[0].objects[1].treeGraph[1][2],3);assert.equal(b.maps[0].objects[1].treeGraph[1][2],2.5);
const cut=cutTreeGraph(graph,[{edge:2,t:.5,vital:false}]);assert(cut&&cut!==graph);resizeDamagedTree(tree,cut);
const d=captureWorld(world);assert.equal(d.maps[0].objects[0].treeGraph,cut);assert.equal(a.maps[0].objects[0].treeGraph,graph);
const restored=materialize(a);assert.deepEqual(restored.maps[0].objects[0].treeGraph,graph);assert(!Object.isFrozen(restored.maps[0].objects[0].treeGraph));assert.equal(captureWorld(restored).maps[0].objects[0].treeGraph,restored.maps[0].objects[0].treeGraph);
const invalid=[[0,0,0,.2,-1,'round'],[0,0,3,.1,0,'round']];invalid[0].extra={x:1};tree.treeGraph=invalid;const e=captureWorld(world);invalid[0].extra.x=2;assert(!Object.isFrozen(invalid));assert.equal(e.maps[0].objects[0].treeGraph[0].extra.x,1);
assert.equal(captureWorld(world).maps[0].objects[0].treeGraph[0].extra.x,2);
// A covered explicit source can have zero currently emitted cells, but
// removing the covering solid must wake it instead of using a dry cache.
const pool=W.newMap('buried','Buried',32,32);W.prepareBlocks(pool);pool.objects=[blockObject('water',15,15,0,1,1,1,0,'spring')];
W.setBlock(pool,15,15,0,'sand');const get=createLiquidCache();assert.equal(get(pool,W,'mj').cells.length,0);
const previousBlockRevision=pool.blockRevision||0,previousBuildRevision=pool.buildRevision||0;
W.setBlock(pool,15,15,0,null);pool.buildRevision=previousBuildRevision+1;
const result=get(pool,W,'mj',{map:pool,manualRemoval:true,previousBlockRevision,previousBuildRevision,blockRevision:pool.blockRevision,buildRevision:pool.buildRevision,changes:{voxels:['15,15,0'],objects:[],ground:0,groundColumns:[]}});
assert(result.cells.length>0);assert.deepEqual(result,deriveLiquids(pool,W,'mj'));
console.log('PASS: immutable natural graph sharing, exact tree damage/undo and reactivation of a covered source.');
