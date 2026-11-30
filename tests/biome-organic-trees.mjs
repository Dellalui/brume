import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {biomeVegetationSites,biomeVegetationCandidates,filterBiomeVegetationSites,sampleForestPatches,horizonForestTier,biomeTreeRecipe,distantTreeGraph,createBiomeVegetation,BIOME_TREE_TRIANGLE_BUDGET,forestChunkKey,forestCellKey,forestFoliageLOD,vegetationSiteProbability,forestGridSite,FOREST_GRID} from '../dist/biome-vegetation.mjs';
import {BIOMES} from '../dist/terrain-biomes.mjs';
import {treeVariant} from '../dist/tree-types.mjs';
import {TREE_GENERATOR_PROFILES} from '../dist/organic-trees.mjs';
import {validTreeGraph} from '../dist/unified-trees.mjs';
import {canopyPixels,canopyImpostorGeometry,canopyEnvelopes} from '../dist/canopy-impostor.mjs';
import {treeFoliage} from '../dist/tree-foliage.mjs';
import {FOLIAGE_ALPHA_TEST} from '../dist/foliage-cards.mjs';
const x=131072,y=131072,origin={x,y};
const map={terrainGenerator:{version:5,seed:'forest-test',vegetation:100},objects:[],blocks:{},ground:{},floor:{}};
const rects=[{x:x-18,y:y-18,w:36,d:36,height:8,water:null,biome:'temperate_forest'}];
const sites=biomeVegetationSites(map,rects,origin,50);
assert(sites.length>6);
for(const b of Object.values(BIOMES)){
 const tree=['conifer','deciduous','tropical','savanna'].includes(b.vegetation);
 assert(Math.abs(vegetationSiteProbability(b,80)-b.density*.8*(tree?.425:1))<1e-12);
}
// A large square below the extra distance-thinning threshold: new trees
// are an exact subset of the previous deterministic forest, not relocated.
const square={x:x-240,y:y-240,w:480,d:480,height:8,water:null,biome:'temperate_forest'},previous=new Set(),expected=new Set();
for(let j=Math.floor(square.y/FOREST_GRID);j<Math.ceil((square.y+square.d)/FOREST_GRID);j++)for(let i=Math.floor(square.x/FOREST_GRID);i<Math.ceil((square.x+square.w)/FOREST_GRID);i++){
 const s=forestGridSite(map.terrainGenerator,i,j);
 if(s.x<square.x||s.x>=square.x+square.w||s.y<square.y||s.y>=square.y+square.d)continue;
 const k=s.x+','+s.y;if(s.roll<.37)previous.add(k);if(s.roll<.74*.425)expected.add(k);
}
const reduced=biomeVegetationCandidates(map,[square],origin,400,true);
assert.deepEqual(new Set(reduced.map(s=>s.x+','+s.y)),expected);
assert(reduced.every(s=>previous.has(s.x+','+s.y)));
assert(reduced.length/previous.size>.82&&reduced.length/previous.size<.88,'15% lower density over a large sample');
assert.deepEqual(biomeVegetationCandidates(map,[square],origin,400,false),reduced,'same tree sites in both render layers');
const keys=new Set(TREE_GENERATOR_PROFILES.map(p=>p.key));
for(const [biome,kind] of [['temperate_forest','deciduous'],['taiga','conifer'],['tropical_rainforest','tropical'],['savanna','savanna'],['tundra','shrub']]){
 const s={x,y,size:1,biome,kind},r=biomeTreeRecipe(s);
 assert(keys.has(r.config.key));assert.deepEqual(biomeTreeRecipe(s),r);
 const {graph}=treeVariant(r.config,r.variant),far=distantTreeGraph(graph,14);
 assert(validTreeGraph(graph)&&validTreeGraph(far));assert(far.length<=14);
 for(const n of far)assert(graph.some(o=>o.slice(0,4).every((v,i)=>v===n[i])));
}
assert.equal(biomeTreeRecipe({kind:'cactus'}),null);
const root=new T.Group(),textured=[];
const vegetation=createBiomeVegetation(root,(m,spec)=>{if(spec)textured.push(spec)});
assert(vegetation.rebuild(map,rects,origin,50,100,'near',true));
assert.equal(vegetation.stats(),sites.length);
const wood=root.children.filter(m=>m.userData.biomeVegetationPart==='wood'),leaves=root.children.filter(m=>m.userData.biomeVegetationPart==='foliage');
assert(wood.length&&leaves.length);
assert(wood.every(m=>m.isInstancedMesh&&m.geometry.attributes.uv&&m.geometry.index.count>100));
assert(leaves.every(m=>m.isInstancedMesh&&m.material.map&&m.material.alphaTest===FOLIAGE_ALPHA_TEST&&m.geometry.attributes.uv&&m.customDepthMaterial.alphaTest===FOLIAGE_ALPHA_TEST));
assert(wood.every(m=>m.castShadow)&&leaves.every(m=>m.castShadow));
assert(textured.some(s=>s.kind==='oak'&&s.face==='side'));
assert(root.children.length<sites.length*2,'shared template instances, not a mesh per tree');
const oldGeom=wood[0].geometry;
assert.equal(vegetation.rebuild(map,rects,origin,50,100,'near',true),false);
const oldMeshes=root.children.slice(),oldWrites=vegetation.details().instanceWrites;
let nearSteps=0;while(!vegetation.prepare(map,rects,origin,50,100,'edited',true,null,false,'normal','off',()=>0,2,1)){
 assert(++nearSteps<1000);assert.deepEqual(root.children,oldMeshes);assert.equal(vegetation.details().instanceWrites,oldWrites);
}
assert(nearSteps>0);assert(vegetation.rebuild(map,rects,origin,50,100,'edited',true));
assert.equal(vegetation.details().planCommits,1);assert.equal(vegetation.details().instanceWrites,oldWrites);assert.deepEqual(root.children,oldMeshes);
assert(root.children.some(m=>m.geometry===oldGeom),'geometry reused across streaming rebuild');
assert(vegetation.details().triangles<=BIOME_TREE_TRIANGLE_BUDGET.near);
const oldCount=vegetation.stats(),beforeMeshes=root.children.slice(),claimed=sites[0];
map.naturalForest={[forestChunkKey(claimed.x,claimed.y)]:[forestCellKey(claimed.x,claimed.y)]};map.forestRevision=1;
assert(vegetation.rebuild(map,rects,origin,50,100,'edited',true));
assert.equal(vegetation.stats(),oldCount-1);
assert.deepEqual(root.children,beforeMeshes,'promotion hides one instance without rebuilding the forest');
assert.equal(forestFoliageLOD(29,'high'),'low');
assert.equal(forestFoliageLOD(22,'low'),'low');
assert.equal(forestFoliageLOD(15,'low'),'high');
assert.equal(forestFoliageLOD(90,'high'),'forest-distant');
const staggered=new Set(Array.from({length:64},(_,i)=>forestFoliageLOD(28,'high',i+',32')));
assert(staggered.has('high')&&staggered.has('low'),'stable stagger prevents an entire ring switching at once');
delete map.naturalForest;map.forestRevision=2;
vegetation.rebuild(map,rects,origin,50,100,'new',true);
const farRoot=new T.Group(),far=createBiomeVegetation(farRoot);
far.rebuild(map,rects,origin,50,100,'far',false);
assert(farRoot.children.some(m=>m.userData.biomeVegetationPart==='foliage'&&m.material.alphaTest>0));
assert(far.details().triangles<vegetation.details().triangles);
assert(far.details().triangles<=BIOME_TREE_TRIANGLE_BUDGET.far);
// A dense forest must not consume its whole triangle budget on either
// detailed crowns or distant silhouettes: reserve both coverage and detail.
const dense=[{x:x-140,y:y-140,w:280,d:280,height:8,water:null,biome:'temperate_forest'}];
vegetation.rebuild(map,dense,origin,140,1000,'dense',true);
assert(vegetation.stats()>200);
assert(root.children.some(m=>m.userData.biomeVegetationLOD==='high'));
assert(root.children.some(m=>m.userData.biomeVegetationLOD==='distant'));
assert(vegetation.details().triangles<=BIOME_TREE_TRIANGLE_BUDGET.near);
// A dense landscape extends its forest past the old hard 320-unit ring,
// including the horizon corners, without creating persistent tree objects.
const landscape=[{x:x-512,y:y-512,w:1024,d:1024,height:8,water:null,biome:'temperate_forest'}];
const candidates=biomeVegetationCandidates(map,landscape,origin,512,true);
assert(candidates.some(s=>Math.abs(s.x-x)>450&&Math.abs(s.y-y)>450),'candidate coverage includes horizon corners');
const selected=filterBiomeVegetationSites(map,candidates,origin,512,600,true);
assert(selected.some(s=>Math.hypot(s.x-x,s.y-y)>600),'limited budget retains far coverage');
far.rebuild(map,landscape,origin,512,600,'full-horizon',false,candidates,true);
const remoteWood=farRoot.children.filter(m=>m.userData.biomeVegetationPart==='wood'&&m.userData.biomeVegetationLOD==='horizon');
assert(remoteWood.length&&remoteWood.every(m=>m.geometry.index.count===24),'remote crowns retain only a cheap grounded trunk');
const remoteLeaves=farRoot.children.filter(m=>m.userData.biomeVegetationPart==='foliage'&&m.userData.biomeVegetationLOD==='horizon');
assert(remoteWood.some(m=>m.userData.forestSites.some(s=>Math.hypot(s.x-x,s.y-y)>600)));
assert(remoteLeaves.every(m=>m.geometry.index.count<=72&&m.geometry.index.count>=18&&m.material.alphaTest===FOLIAGE_ALPHA_TEST&&m.material.map.name.startsWith('Brume whole canopy')));
assert(far.details().triangles<=BIOME_TREE_TRIANGLE_BUDGET.far);assert.equal(map.objects.length,0);
// Sampling reserves coverage per occupied patch and never invents trees.
const patchId=s=>Math.floor(s.x/48)+','+Math.floor(s.y/48);
const occupied=new Set(candidates.map(patchId)),sampled=sampleForestPatches(candidates,origin,600);
assert.equal(sampled.length,600);
assert(new Set(sampled.map(patchId)).size>=Math.min(occupied.size,330),'retain distributed forest coverage');
const sourceSites=new Set(candidates.map(s=>s.x+','+s.y));assert(sampled.every(s=>sourceSites.has(s.x+','+s.y)));
assert(sampled.every(s=>(s.coverageScale||1)<=1.25));
assert.deepEqual(sampleForestPatches(candidates,origin,600),sampled,'world-fixed deterministic selection');
const transition=new Set(Array.from({length:100},(_,i)=>horizonForestTier({x:x+Math.cos(i)*600,y:y+Math.sin(i)*600},origin)));
assert(transition.has('horizon')&&transition.has('silhouette'),'no single hard wood/canopy ring');
assert.equal(horizonForestTier({x:x+700,y},origin),'horizon');
// Promotion/deletion bookkeeping hides both the minimal trunk and crown.
const remote=remoteWood.find(m=>m.userData.forestSites.length).userData.forestSites[0],before=far.stats();
map.naturalForest={[forestChunkKey(remote.x,remote.y)]:[forestCellKey(remote.x,remote.y)]};map.forestRevision++;
assert(far.rebuild(map,landscape,origin,512,600,'full-horizon',false,candidates,true));
assert.equal(far.stats(),before-1);delete map.naturalForest;map.forestRevision++;
for(const profile of ['broadleaf','conifer','willow']){
 const size=128,pixels=canopyPixels(profile,size),alpha=(u,v)=>pixels[(v*size+u)*4+3];
 assert(alpha(64,64)>230&&alpha(0,127)<20&&alpha(127,127)<20);
 const coverage=pixels.filter((a,i)=>i%4===3&&a>=FOLIAGE_ALPHA_TEST*255).length/(size*size);
 assert(coverage>.20&&coverage<.90,'cutout silhouette is neither sparse branch nor opaque rectangle');
}
const recipe=biomeTreeRecipe(sites[0]),variant=treeVariant(recipe.config,recipe.variant);
const geo=canopyImpostorGeometry(T,treeFoliage({treeGraph:variant.graph,treeConfig:recipe.config,treeVariantSeed:variant.seed}),recipe.config);
assert(geo.index.count>=18&&geo.index.count<=108);assert(geo.boundingBox.max.y>geo.boundingBox.min.y);geo.dispose();
// Separate branches and canopy layers may be grouped, never collapsed into one giant silhouette.
const separated=Array.from({length:8},(_,i)=>({x:i%2?3:-3,y:0,z:2+Math.floor(i/2)*2,rx:.7,ry:.6,rz:.5,seed:i,shade:1}));
const coarse=canopyEnvelopes(separated,4),fine=canopyEnvelopes(separated,8);
assert.equal(coarse.length,4);assert.equal(fine.length,8);
assert(coarse.every(c=>c.radius[0]<2&&c.radius[2]<2));assert(fine.every(c=>Math.abs(c.radius[0]-.7)<1e-6));
const low=canopyImpostorGeometry(T,separated,recipe.config,4,true),high=canopyImpostorGeometry(T,separated,recipe.config,8);
assert.equal(low.index.count,72);assert.equal(high.index.count,144);assert.equal(low.attributes.horizonRank.count,low.attributes.position.count);
assert(low.boundingBox.min.x<0&&low.boundingBox.max.x>0&&low.boundingBox.max.y>7);low.dispose();high.dispose();
const normalCost=far.details().triangles;
assert(far.rebuild(map,landscape,origin,512,600,'full-horizon',false,candidates,true,true));
const fixedMeshes=farRoot.children.filter(m=>m.userData.biomeVegetationLOD);
assert(fixedMeshes.length&&fixedMeshes.every(m=>m.userData.biomeVegetationLOD==='extreme'));
assert(fixedMeshes.filter(m=>m.userData.biomeVegetationPart==='foliage').every(m=>m.geometry.index.count<=36));
assert(fixedMeshes.filter(m=>m.userData.biomeVegetationPart==='wood').every(m=>m.geometry.index.count===24));
assert(far.details().triangles<normalCost,'fixed forest reduces geometry');
assert(far.stats()>0);
assert.equal(far.rebuild(map,landscape,origin,512,600,'full-horizon',false,candidates,true,true),false);
assert(far.rebuild(map,landscape,origin,512,600,'full-horizon',false,candidates,true,false),'restore normal tier selection');
assert(farRoot.children.every(m=>m.userData.biomeVegetationLOD!=='extreme'));
const restoredCost=far.details().triangles,restoredCount=far.stats(),nearMeshes=root.children.slice();
assert(far.rebuild(map,landscape,origin,512,600,'full-horizon',false,candidates,true,'low'));
assert(farRoot.children.filter(m=>m.userData.biomeVegetationLOD).every(m=>m.userData.biomeVegetationLOD==='horizon'));
assert(far.details().triangles<=restoredCost);
const lowCost=far.details().triangles;
assert(far.rebuild(map,landscape,origin,512,600,'full-horizon',false,candidates,true,'high'));
assert(far.details().triangles>=lowCost&&far.details().triangles<=BIOME_TREE_TRIANGLE_BUDGET.far*2);
assert(far.rebuild(map,landscape,origin,512,600,'full-horizon',false,candidates,true,'max'));
const maxCount=far.stats(),maxCost=far.details().triangles;
assert(maxCount>=restoredCount&&maxCount>0);assert(maxCost>=restoredCost);
assert(farRoot.children.filter(m=>m.userData.biomeVegetationLOD).every(m=>m.userData.biomeVegetationLOD==='max'));
assert(farRoot.children.filter(m=>m.userData.biomeVegetationPart==='foliage').every(m=>!m.material.map.name.startsWith('Brume whole canopy')));
assert.equal(far.rebuild(map,landscape,origin,512,600,'full-horizon',false,candidates,true,'off'),false,'old off preference aliases max');
assert.equal(far.stats(),maxCount);
assert.deepEqual(root.children,nearMeshes,'independent near vegetation untouched');
const fullNear=new T.Group(),nearLayer=createBiomeVegetation(fullNear);
nearLayer.rebuild(map,landscape,origin,512,600,'full-horizon',true,candidates,false,'max');
assert(fullNear.children.filter(m=>m.userData.biomeVegetationLOD).every(m=>m.userData.biomeVegetationLOD==='max'));
nearLayer.dispose();
assert(far.rebuild(map,landscape,origin,512,600,'full-horizon',false,candidates,true,'normal'));
assert.equal(far.stats(),restoredCount);assert.equal(far.details().triangles,restoredCost);
// A sector commit with the same world sites must not recreate or rewrite
// the full instance buffers, even if candidate ordering changes.
assert(far.rebuild(map,landscape,origin,512,600,'reuse-a',false,candidates,true,'extreme'));
const retained=farRoot.children.filter(m=>m.userData.biomeVegetationLOD),writes=far.details().instanceWrites,reuses=far.details().batchReuses;
assert(far.rebuild(map,landscape,origin,512,600,'reuse-b',false,[...candidates].reverse(),true,'extreme'));
assert(retained.every(m=>farRoot.children.includes(m)),'resident forest batches stay resident');
assert.equal(far.details().instanceWrites,writes,'unchanged world sites do not rewrite transforms');
assert(far.details().batchReuses>reuses);
// Update one selected world site without recreating unrelated buffers.
const owner=retained.find(m=>m.userData.forestSites?.length),site=owner.userData.forestSites[0],changedSites=candidates.map(s=>s.x===site.x&&s.y===site.y?{...s,z:s.z+1}:s);
assert(far.rebuild(map,landscape,origin,512,600,'reuse-c',false,changedSites,true,'extreme'));
assert(farRoot.children.includes(owner));
assert.equal(far.details().instanceWrites,writes+1);
assert.equal(owner.userData.forestSites.find(s=>s.x===site.x&&s.y===site.y).z,site.z+1);
far.dispose();vegetation.dispose();assert.equal(root.children.length,0);assert.equal(farRoot.children.length,0);
console.log('PASS: biome trees use workshop species, deterministic growth graphs, real UV bark, cutout foliage, instancing, reduced distant meshes and bounded triangles.');
