import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {normalizeGeneration,primeNaturalTerrain} from '../dist/terrain-generator.mjs';
import {beginImpactJournal,finishImpactJournal} from '../dist/impact-edit-journal.mjs';
import {horizonTerrainKey,horizonKeyStats} from '../dist/horizon-revisions.mjs';
const map=W.newMap('horizon-journal','Horizon journal',128,128);W.prepareBlocks(map);map.ground={};
map.terrainGenerator=normalizeGeneration({version:5,seed:'journal',vegetation:0});
primeNaturalTerrain(map,0,0,128,128,()=>({height:4,water:null,material:'grass',biome:'plains',tint:'#ffffff'}));
const region={key:'resident',origin:{x:32,y:32},cell:(x,y)=>x>=16&&x<48&&y>=16&&y<48};
const opts={map,terrainEpoch:0,localVideo:{lod:'max',terrainMesh:'greedy'}};
const initial=horizonTerrainKey(opts,region,64),before=horizonKeyStats();
function edit(x,y){const token=beginImpactJournal(map,opts.terrainEpoch);assert(W.digGround(map,x,y));map.buildRevision=(map.buildRevision||0)+1;opts.terrainEpoch++;opts.impactEdit=finishImpactJournal(map,opts.terrainEpoch,token,{ground:1,groundColumns:[x+','+y],objects:[],voxels:[],addedVoxels:[],treesCut:[],treesRemoved:[]});assert(opts.impactEdit);return horizonTerrainKey(opts,region,64);}
assert.equal(edit(25,25),initial);assert.equal(edit(26,26),initial);assert.equal(horizonKeyStats().horizonTerrainJournalHits,before.horizonTerrainJournalHits+2);assert.equal(horizonKeyStats().horizonTerrainKeyScans,before.horizonTerrainKeyScans);
const seam=edit(47,30);assert.notEqual(seam,initial);assert.equal(seam,horizonTerrainKey({...opts,impactEdit:null},{...region},64),'local key matches full seam scan');
const distant=edit(51,31);assert.notEqual(distant,seam);assert.equal(distant,horizonTerrainKey({...opts,impactEdit:null},{...region},64));
opts.terrainEpoch++;map.floor['70,70']='red';opts.impactEdit=null;assert.notEqual(horizonTerrainKey(opts,region,64),distant);
console.log('PASS: exact horizon key retention for resident edits; seam, distant edits and paint invalidate normally.');
