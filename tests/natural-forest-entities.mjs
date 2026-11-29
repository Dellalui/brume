import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import * as T from '../dist/vendor/three.module.min.js';
import {normalizeGeneration,naturalTerrainAt,BIOMES} from '../dist/terrain-generator.mjs';
import {FOREST_GRID,forestGridSite,forestSiteClaimed,forestChunkKey,forestCellKey,isNaturalTreeKind,biomeVegetationSites,forestFoliageLOD} from '../dist/biome-vegetation.mjs';
import {advanceNaturalForest,createNaturalTree} from '../dist/natural-forest.mjs';
import {validTreeGraph} from '../dist/unified-trees.mjs';
import {treeFootSupported} from '../dist/tree-support.mjs';
import {treeConstructionBoxes,treeBlocksVoxel} from '../dist/tree-construction-collision.mjs';
import {damageableTree,cutTreeGraph} from '../dist/tree-damage.mjs';
import {capture,materialize} from '../dist/history.mjs';
import {partition,assemble} from '../dist/world-storage.mjs';
import {createPathSync,applyPathSync} from '../dist/path-sync.mjs';
import {foliageGeometry} from '../dist/tree-foliage.mjs';
const map=W.newInfiniteMap('natural','Forest');W.prepareBlocks(map);
const {x,y}=W.mapSpawn(map);
map.terrainGenerator=normalizeGeneration({version:5,preset:'continents',seed:'atlas',scale:250,landmass:16,ocean:30,relief:65,temperature:55,humidity:85,vegetation:100,originX:x,originY:y});
let site=null;
for(let j=Math.floor((y-2048)/FOREST_GRID);j<Math.ceil((y+2048)/FOREST_GRID)&&!site;j+=3)for(let i=Math.floor((x-2048)/FOREST_GRID);i<Math.ceil((x+2048)/FOREST_GRID);i+=3){
 const s=forestGridSite(map.terrainGenerator,i,j),p=naturalTerrainAt(map,s.x,s.y),b=BIOMES[p.biome];
 if(p.water===null&&isNaturalTreeKind(b.vegetation)&&s.roll<b.density){site=s;break}
}
assert(site,'test seed must have a forest');
const world={version:4,active:map.id,maps:[map]},sync=createPathSync();
const state=applyPathSync(null,sync.prepare(map));
for(let i=0;i<20;i++){const result=advanceNaturalForest(map,[site],{radius:0});assert(result.added<=1);if(!result.pending)break;}
assert(map.objects.length>0);
const tree=map.objects.find(o=>o.naturalTreeSite===forestCellKey(site.x,site.y));
assert(tree&&damageableTree(tree)&&tree.blocking&&validTreeGraph(tree.treeGraph));
assert(treeFootSupported(map,tree,W));
const p=W.center(tree),z=W.elevation(tree,map);
assert(treeBlocksVoxel(tree,z,Math.floor(p.x),Math.floor(p.y),z,.5));
assert.equal(W.blockPlacementError(map,Math.floor(p.x),Math.floor(p.y),z,'stone'),'Un arbre occupe ce volume.');
const synced=applyPathSync(state,sync.prepare(map));
assert(synced.map.objects.some(o=>o.id===tree.id&&o.blocking));
assert(forestSiteClaimed(map,p.x,p.y));
const snapshot=capture(world),before=map.objects.length;
map.objects=map.objects.filter(o=>o.id!==tree.id);
assert.equal(map.objects.length,before-1);
advanceNaturalForest(map,[site],{radius:0,maxTrees:12,maxChunks:4});
assert(!map.objects.some(o=>o.id===tree.id),'removed tree must never respawn');
const restored=assemble([...partition(world).values()]).maps[0];
assert(forestSiteClaimed(restored,p.x,p.y));
advanceNaturalForest(restored,[site],{radius:0,maxTrees:12,maxChunks:4});
assert(!restored.objects.some(o=>o.id===tree.id));
assert(materialize(snapshot).maps[0].objects.some(o=>o.id===tree.id),'undo restores the full graph');
const testMap=W.newMap('slope','Slope',64,64);W.prepareBlocks(testMap);testMap.ground={};
const testSite={x:32.5,y:32.5,z:0,size:1,angle:0,kind:'deciduous',biome:'temperate_forest'};
for(let j=27;j<38;j++)for(let i=27;i<38;i++)if(i!==32||j!==32)testMap.ground[i+','+j]=i<32?-.5:i>32?.5:0;
const fitted=createNaturalTree(testMap,testSite);
assert(fitted&&validTreeGraph(fitted.treeGraph));
const roots=fitted.treeGraph.filter(n=>n[6]==='root');
assert(roots.length>0,'natural tree uses terrain-fitted root paths');
for(const n of roots){const wx=testSite.x+n[0],wy=testSite.y+n[1],wz=fitted.baseZ+n[2];assert(wz>=W.groundAt(testMap,wx,wy)-.13&&wz<=W.groundAt(testMap,wx,wy)+.65,'root follows local ground')}
const clusters=[{x:0,y:0,z:3,rx:1,ry:1,rz:1,angle:0,seed:23,shade:1},{x:0,y:0,z:15,rx:1,ry:1,rz:1,angle:0,seed:42,shade:1}];
const full=foliageGeometry(T,clusters,fitted.treeConfig,'high'),far=foliageGeometry(T,clusters,fitted.treeConfig,'forest-distant');
assert(far.index.count<full.index.count&&far.boundingBox.max.y>13&&far.boundingBox.min.y<5);
full.dispose();far.dispose();
console.log('PASS: persistent natural tree entities, terrain-aware roots, construction collision, path sync, deletion, undo, save and crown-preserving LOD.');
