import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {blockLightSources,lightSpace,blockEmitterStats} from '../dist/block-tools.mjs';
import {beginImpactJournal,finishImpactJournal} from '../dist/impact-edit-journal.mjs';
const m=W.newMap('v19-lights','Lights',64,64);W.prepareBlocks(m);m.ground={};m.objects=[];
for(let x=5;x<25;x++)W.setBlock(m,x,5,0,'stone');
assert.deepEqual(blockLightSources(m),[]);const before=blockEmitterStats();let epoch=0;
function impact(material,x){
 const token=beginImpactJournal(m,epoch);assert(W.setBlock(m,x,5,0,material));m.buildRevision=(m.buildRevision||0)+1;
 const edit=finishImpactJournal(m,++epoch,token,{objects:[],voxels:material?[]:[x+',5,0'],addedVoxels:material?[x+',5,0']:[],ground:0,groundColumns:[]});assert(edit);return edit;
}
assert.deepEqual(blockLightSources(m,lightSpace(m),impact(null,5)),[]);assert.equal(blockEmitterStats().emitterFullScans,before.emitterFullScans);assert.equal(blockEmitterStats().emitterEmptyReuses,before.emitterEmptyReuses+1);
const luminous=Object.keys(W.BLOCKS).find(k=>W.BLOCKS[k].emissive);assert(luminous);const actual=blockLightSources(m,lightSpace(m),impact(luminous,5));assert(actual.length>0);assert(blockEmitterStats().emitterFullScans>before.emitterFullScans);
const copy=structuredClone(m);assert.deepEqual(actual,blockLightSources(copy));const old=blockEmitterStats().emitterEmptyReuses;
impact(null,6);blockLightSources(m);assert.equal(blockEmitterStats().emitterEmptyReuses,old);
console.log('PASS: only a complete empty-emitter proof skips scans; new emissive voxel restores the full exact lighting path.');
