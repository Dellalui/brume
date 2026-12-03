import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createBiomeVegetation,registerNearVegetationChunks,biomeVegetationSites,forestCellKey,forestChunkKey} from '../dist/biome-vegetation.mjs';
const origin={x:64,y:64},radius=48,maxSites=100,entries=[];
for(let y=2;y<6;y++)for(let x=2;x<6;x++)entries.push([x+','+y,{rects:[{x:x*16,y:y*16,w:16,d:16,height:2,biome:'taiga'}]}]);
const source=registerNearVegetationChunks(entries.flatMap(([,e])=>e.rects),entries,null);
const map={terrainGenerator:{version:5,seed:'near-resume',vegetation:100},objects:[],blocks:{},ground:{},floor:{},naturalForest:{},forestRevision:0,blockRevision:0,buildRevision:0};
const root=new T.Group(),layer=createBiomeVegetation(root),freshRoot=new T.Group(),fresh=createBiomeVegetation(freshRoot);
const sites=biomeVegetationSites(map,source,origin,radius,maxSites);
assert(sites.length>0);
const prep=signature=>layer.prepare(map,source,origin,radius,maxSites,signature,true,null,false,'normal','off',()=>0,2,1);
const render=(l,signature)=>l.rebuild(map,source,origin,radius,maxSites,signature,true);
assert(!prep('cold'),'one slice must leave a pending exact plan');
assert.equal(root.children.length,0);
assert(render(layer,'cold'));assert.equal(layer.details().planResumes,1);assert.equal(layer.details().planFallbacks,0);
assert(render(fresh,'fresh'));
// Slot order is an internal optimization. Compare the rendered instances,
// LODs, triangles and transforms, not incidental array ordering.
const state=(group,l)=>({count:l.stats(),triangles:l.details().triangles,meshes:group.children.map(m=>JSON.stringify({count:m.count,lod:m.userData.biomeVegetationLOD,part:m.userData.biomeVegetationPart,triangles:m.geometry.index?.count,matrices:Array.from({length:m.count},(_,i)=>JSON.stringify(Array.from(m.instanceMatrix.array.slice(i*16,i*16+16)))).sort()})).sort()});
assert.deepEqual(state(root,layer),state(freshRoot,fresh),'resumed plan and full solve publish identical instances');
assert.equal(layer.details().candidateChunkBuilds,16);
const firstMeshes=root.children.slice();
assert(!prep('next'));assert.deepEqual(root.children,firstMeshes,'preparation stays detached');
const hitsBefore=layer.details().candidateChunkHits;
// A revision change between slices must discard the unfinished plan.
const claimed=sites[0];map.naturalForest[forestChunkKey(claimed.x,claimed.y)]=[forestCellKey(claimed.x,claimed.y)];map.forestRevision++;
assert(render(layer,'next'));assert.equal(layer.details().planResumes,1);
assert.equal(layer.details().planFallbacks,1);
assert(render(fresh,'fresh-edited'));assert.deepEqual(state(root,layer),state(freshRoot,fresh));
assert(layer.stats()<sites.length);
assert.equal(layer.details().candidateChunkBuilds,16);assert.equal(layer.details().candidateChunkHits-hitsBefore,16,'live claims rechecked without resampling ground');
// A completed plan may mask late promotions, but a removed claim must
// force an exact rebuild so the previously excluded tree reappears.
let slices=0;while(!prep('undo-claim'))assert(++slices<1000);
const beforeUndo=layer.details().planFallbacks;
delete map.naturalForest[forestChunkKey(claimed.x,claimed.y)];map.forestRevision++;
assert(render(layer,'undo-claim'));
assert.equal(layer.details().planFallbacks,beforeUndo+1);
assert(render(fresh,'fresh-restored'));assert.deepEqual(state(root,layer),state(freshRoot,fresh));
assert.equal(layer.stats(),sites.length);
layer.dispose();fresh.dispose();
console.log('PASS: partial forest plan resumes exactly, stale claims invalidate preparation, identical geometry and chunk candidate reuse.');
