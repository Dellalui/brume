import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import * as T from '../dist/vendor/three.module.min.js';
import {treeExtent,validTreeGraph,unifiedTreeGeometry,treeDamageSpans} from '../dist/unified-trees.mjs';
import {cutTreeGraph} from '../dist/tree-damage.mjs';
import {planImpact,applyImpactBatch} from '../dist/throw-effects.mjs';
import {traceProjectile} from '../dist/projectile-collision.mjs';
const graph=[[0,0,.5,.3,-1,'round'],[0,0,2,.25,0,'round'],[0,0,4,.2,1,'round'],[0,0,6,.15,2,'taper'],[2,0,4,.12,2,'round'],[4,0,4,.06,4,'taper'],[1,0,.1,.1,0,'taper','root']];
const e=treeExtent(graph);
function fixture(){const map=W.newMap('trees','Damage',64,64);W.prepareBlocks(map);map.objects=[{...W.newObject('tree',0,0,'tree'),...e,x:20.5-e.w/2,y:20.5-e.d/2,baseZ:0,facing:0,material:'oak',treeGraph:structuredClone(graph)}];return map}
assert(treeDamageSpans(graph).some(s=>s.edge===5));
const cut=cutTreeGraph(graph,[{edge:4,t:.5,vital:false}]);assert(validTreeGraph(cut));assert(cut.some(n=>n[5]==='broken'));assert(!cut.some(n=>n[0]===4));assert(cut.some(n=>n[2]===6));
assert.equal(cutTreeGraph(graph,[{edge:6,t:.5,vital:true}]),null);
const map=fixture(),point={x:24.5,y:20.5,z:4};const before=JSON.stringify(map);const plan=planImpact(map,point,{power:1,damageShape:'sphere'},W);assert(plan.trees.length);assert.equal(JSON.stringify(map),before);
let saves=0;const result=applyImpactBatch(map,[{point,item:{power:1,damageShape:'sphere'}}],W,()=>saves++);assert(result.changed);assert.equal(saves,1);assert.equal(map.objects.length,1);assert(result.changes.treesCut.includes('tree'));assert(validTreeGraph(map.objects[0].treeGraph));assert.equal(W.center(map.objects[0]).x,20.5);
const geom=unifiedTreeGeometry(T,map.objects[0].treeGraph);assert(geom.attributes.position.array.every(Number.isFinite));geom.dispose();
const fresh=fixture();assert.equal(traceProjectile(fresh,{x:23.5,y:17,z:4},{x:23.5,y:24,z:4},W)?.id,'tree');
const root=applyImpactBatch(fresh,[{point:{x:20.5,y:20.5,z:.3},item:{power:2}}],W);assert(root.changes.treesRemoved.includes('tree'));assert.equal(fresh.objects.length,0);
const locked=fixture();locked.objects[0].locked=true;assert.equal(planImpact(locked,point,{power:2},W).trees.length,0);assert.equal(planImpact(locked,point,{power:2,destroy:false},W).trees.length,0);
console.log('PASS: curved tree damage, partial cuts, root destruction, projectile contact and protections');

// Compare the filtered chord path to the same exact narrow phase with an
// infinite ray limit, clamping the hit afterwards. Include rotated trees,
// roots, near-tangent segments, inside starts, misses and shortened rays.
import {treeRayEntry,damageableTree} from '../dist/tree-damage.mjs';
import {captureWorld} from '../dist/history.mjs';
const check=fixture(),tree=check.objects[0];
tree.naturalTreeSite='20,20';captureWorld({maps:[check]});
assert(damageableTree(tree));assert(Object.isFrozen(tree.treeGraph));
let seed=317;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
for(const facing of [0,.41,Math.PI/2]){
 tree.facing=facing;
 for(let i=0;i<300;i++){
  const p={x:20.5+(random()-.5)*14,y:20.5+(random()-.5)*14,z:(random()-.2)*10};
  const d={x:(random()-.5)*24,y:(random()-.5)*24,z:(random()-.5)*20};
  const limit=random()*1.5,expected=treeRayEntry(tree,0,p,d,Infinity);
  assert.equal(treeRayEntry(tree,0,p,d,limit),expected<=limit?expected:Infinity);
 }
}
tree.treeGraph=[[0,0,0,.3,-1,'round'],[0,0,2,.2,0,'taper']];assert(damageableTree(tree));tree.treeGraph[1][4]=9;assert(!damageableTree(tree),'mutable graphs are never memoized as valid');
console.log('PASS: conservative projectile capsule filtering matches exact unbounded ray entry; immutable validation cache remains safe.');
