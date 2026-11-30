import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {createPackedVoxelLayer} from '../dist/voxel-sector-renderer.mjs';
import {packVoxelSectors} from '../dist/voxel-sector-meshing.mjs';
import {biomeTreeRecipe,forestSiteClaimed,forestChunkKey,forestCellKey} from '../dist/biome-vegetation.mjs';
import {naturalBlockTreeWorldBlocks,naturalBlockTreeTransform} from '../dist/voxel-tree.mjs';
import {treeVariant} from '../dist/tree-types.mjs';
import {treeFoliage} from '../dist/tree-foliage.mjs';
import {traceProjectile} from '../dist/projectile-collision.mjs';
import {createThrowQueue,applyImpactBatch} from '../dist/throw-effects.mjs';
const make=()=>{const m=W.newMap('forest','Forest',256,256);m.objects=[];W.prepareBlocks(m);m.terrainGenerator={treeMode:'blocks'};return m;};
const map=make(),reference=make(),site={x:128.5,y:128.5,z:0,size:1,angle:Math.PI/2,kind:'deciduous',biome:'temperate_forest'};
const recipe=biomeTreeRecipe(site),v=treeVariant(recipe.config,recipe.variant),transform=naturalBlockTreeTransform(site,recipe);
const blocks=naturalBlockTreeWorldBlocks(v.graph,treeFoliage({type:'tree',treeGraph:v.graph,treeConfig:recipe.config,treeVariantSeed:v.seed}),recipe.config,v.seed,{...site,angle:transform.angle,scale:transform.scale});
for(const b of blocks)if(b.z>=0)W.setBlock(reference,b.x,b.y,b.z,b.material,b.height);
const layers=[false,true].map(far=>({far,layer:createPackedVoxelLayer(new T.Group(),null,biomeTreeRecipe,{workerFactory:()=>null})}));
let target=null,hits=0,misses=0;
for(const {far,layer} of layers){
 assert(layer.prepare(map,'live',[site],[],false,far));assert(layer.commit(map,'live'));
 for(let y=122.5;y<=134.5;y++)for(let z=.25;z<=15;z+=1){
  const from={x:115,y,z},to={x:142,y,z},expected=traceProjectile(reference,from,to,W),actual=traceProjectile(map,from,to,W);
  assert.equal(!!actual,!!expected,'natural tree must match exact voxel occupancy');
  if(expected){assert.equal(actual.kind,'natural-tree');assert(Math.abs(actual.t-expected.t)<1e-7);assert.equal(actual.site.x,site.x);hits++;if(!target&&y===128.5&&z<2)target={from,to,hit:actual};}
  else misses++;
 }
 assert.equal(Object.keys(map.blocks).length,0,'collision does not promote a forest');
 layer.clear();assert.equal(traceProjectile(map,target.from,target.to,W),null,'eviction removes implicit collision');
}
assert(hits>0&&misses>0&&target);
const {layer}=layers[0];assert(layer.prepare(map,'again',[site],[],false,false));assert(layer.commit(map,'again'));
const q=createThrowQueue(),impacts=[];
assert(q.fire(map,true,target.from,{x:1,y:0,z:0},{speed:300,range:50,power:6,destroy:true},W,0));
assert(q.advance(map,true,200,(point,item)=>impacts.push({point,item})).some(e=>e.phase==='impact'));
assert.equal(impacts.length,1);assert.equal(impacts[0].item.contact.kind,'natural-tree');
let snapshots=0;
const result=applyImpactBatch(map,impacts,W,()=>{snapshots++;assert(!forestSiteClaimed(map,site.x,site.y));assert.equal(Object.keys(map.blocks).length,0);});
assert.equal(snapshots,1);assert(result.changed);assert(result.count>0);assert.equal(result.changes.naturalTreePromotions,1);assert(forestSiteClaimed(map,site.x,site.y));
assert(result.changes.voxels.length>0);
assert.notEqual(traceProjectile(map,target.from,target.to,W)?.kind,'natural-tree','a claimed tree cannot leave phantom collisions from an old mesh');
for(const {layer} of layers)layer.dispose();
const plans=packVoxelSectors([site],biomeTreeRecipe,[],{size:128});
assert(plans.every(p=>!p.collision&&p.projectileTrees.length),'far layouts do not allocate camera collision grids');
assert(new Set(plans.flatMap(p=>p.projectileTrees.map(t=>t.layout))).size===1,'sector boundaries share the immutable layout');
console.log('PASS: precise near and distant natural tree projectile collision, open gaps, sector eviction, shared templates and persistent destructive hits.');
