import assert from 'node:assert/strict';
import {biomeVegetationCandidates,createNearVegetationCandidateCache,registerNearVegetationChunks,filterBiomeVegetationSites} from '../dist/biome-vegetation.mjs';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
const map={terrainGenerator:normalizeGeneration({seed:'near-candidate-parity',treeMode:'blocks',vegetation:100}),objects:[],ground:{},floor:{},blocks:{},naturalForest:{}};
const origin={x:64,y:64},radius=96;
const entries=[];
for(let y=0;y<8;y++)for(let x=0;x<8;x++)entries.push([x+','+y,{rects:[{x:x*16,y:y*16,w:16,d:16,height:2,biome:'taiga'}]}]);
const cache=createNearVegetationCandidateCache(),rects=()=>registerNearVegetationChunks(entries.flatMap(([,e])=>e.rects),entries,null);
function finish(it){let n;do{n=it.next();}while(!n.done);return n.value;}
function compare(rects,origin,radius){
 const cached=finish(cache.steps(map,rects,origin,radius)),full=biomeVegetationCandidates(map,rects,origin,radius);
 assert.deepEqual(cached,full);return cached;
}
let first=compare(rects(),origin,radius);assert(first.length>0);assert.equal(cache.stats().packedInputCandidateChunkBuilds,64);
entries[19]=[entries[19][0],{rects:[{...entries[19][1].rects[0],height:-2,water:0}]}];
let second=compare(rects(),origin,radius);
assert.equal(cache.stats().packedInputCandidateChunkBuilds,65,'one changed descriptor is the only one resampled');assert.equal(cache.stats().packedInputCandidateChunkHits,63);
const site=second[0];map.ground[Math.floor(site.x)+','+Math.floor(site.y)]=-2;
assert(filterBiomeVegetationSites(map,second,origin,radius,1000).length<second.length,'occupancy and claims are always checked against live map');
delete map.ground[Math.floor(site.x)+','+Math.floor(site.y)];
const region={terrainView:{chunks:new Set(['0,0','1,0','2,0'])}};
const selected=entries.filter(([k])=>region.terrainView.chunks.has(k));
compare(registerNearVegetationChunks(selected.flatMap(([,e])=>e.rects),entries,region),origin,radius);
compare(rects(),{x:48,y:70},64);
compare(rects(),origin,radius);
map.terrainGenerator=normalizeGeneration({...map.terrainGenerator,seed:'other-seed'});
compare(rects(),origin,radius);
const arbitrary=entries.flatMap(([,e])=>e.rects);
compare(arbitrary,origin,radius);
console.log('PASS: exact near vegetation chunk candidate reuse, live suppression, camera/seed changes and unregistered input fallback.');
