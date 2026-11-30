import assert from 'node:assert/strict';
import {createTerrainGenerator,normalizeGeneration,sampleGeneratedTerrain,sampleSmoothHeight,GENERATION_DEBUG_KEYS} from '../dist/terrain-generator.mjs';
import {biomeVegetationCandidates} from '../dist/biome-vegetation.mjs';
import {advanceNaturalForest} from '../dist/natural-forest.mjs';
const input={seed:'atlas',vegetation:100,lakes:100,rivers:100},g=createTerrainGenerator(input,131072,131072);
const off=Object.fromEntries(GENERATION_DEBUG_KEYS.map(k=>[k,false]));
const empty=createTerrainGenerator({...input,debug:off},131072,131072);
assert.deepEqual(normalizeGeneration(empty),empty);
assert.equal(g.offsetX,empty.offsetX);assert.equal(g.offsetY,empty.offsetY);
assert.equal(normalizeGeneration({...g,debug:{trees:true,unknown:false}}).debug,undefined);
const mixed={...g,debug:{terrain:false}},dry={...g,debug:{ocean:false,lakes:false,rivers:false}};
for(let j=-5000;j<=5000;j+=250)for(let i=-5000;i<=5000;i+=250){
 const x=131072+i,y=131072+j,p=sampleGeneratedTerrain(empty,x,y),m=sampleGeneratedTerrain(mixed,x,y);
 assert.equal(p.height,2);assert.equal(p.water,null);assert.equal(sampleSmoothHeight(empty,x,y),2);
 assert.equal(m.height,m.water===null?2:m.water-2);assert.equal(sampleGeneratedTerrain(dry,x,y).water,null);
 for(const [key,kind] of [['ocean','ocean'],['lakes','lake'],['rivers','river']])assert.notEqual(sampleGeneratedTerrain({...g,debug:{[key]:false}},x,y).waterKind,kind);
}
const origin={x:131072,y:131072},rects=[{x:131000,y:131000,w:72,d:144,height:2,water:null,biome:'temperate_forest'},{x:131072,y:131000,w:72,d:144,height:2,water:null,biome:'prairie'}];
const map={terrainGenerator:g,objects:[],blocks:{},ground:{},floor:{}};
const sites=biomeVegetationCandidates(map,rects,origin,150,true);
const onlyTrees=biomeVegetationCandidates({...map,terrainGenerator:{...g,debug:{vegetation:false}}},rects,origin,150,true);
const onlyOther=biomeVegetationCandidates({...map,terrainGenerator:{...g,debug:{trees:false}}},rects,origin,150,true);
assert(onlyTrees.length>0&&onlyOther.length>0);
assert.deepEqual(onlyTrees,sites.filter(s=>s.kind==='deciduous'));assert.deepEqual(onlyOther,sites.filter(s=>s.kind==='shrub'));
assert.deepEqual(biomeVegetationCandidates({...map,terrainGenerator:empty},rects,origin,150,true),[]);
assert.deepEqual(advanceNaturalForest({...map,terrainGenerator:{...g,debug:{trees:false}}},[origin]),{added:0,changed:false,pending:false});
console.log('PASS: independent world-generation debug switches and stable spawn.');
