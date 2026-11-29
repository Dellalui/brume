import assert from 'node:assert/strict';
import {canRetainChunkPreparation,chunkWorkerPayload,buildNaturalChunk} from '../dist/chunk-worker-data.mjs';
import {indexGroundEdits,patchGroundEditIndex} from '../dist/ground-rectangles.mjs';
const map={width:128,height:128,worldType:'infinite',chunks:[],ground:{'1,1':3},floor:{'1,1':'red'},blockRevision:1,buildRevision:1};
const job={map,epoch:1,blockRevision:1,buildRevision:1,ids:['4,4','5,4'],edits:indexGroundEdits(map)};
const initial=chunkWorkerPayload(map,'4,4',job.edits);
function cut(column){
 map.ground[column]=0;map.blockRevision++;map.buildRevision++;
 return {map,manualRemoval:true,from:job.epoch,to:job.epoch+1,previousBlockRevision:job.blockRevision,previousBuildRevision:job.buildRevision,blockRevision:map.blockRevision,buildRevision:map.buildRevision,changes:{objects:[],ground:1,groundColumns:[column],voxels:[],addedVoxels:[]}};
}
const edit=cut('1,1');assert(canRetainChunkPreparation(job,map,2,edit));patchGroundEditIndex(map,job.edits,edit.changes.groundColumns);assert.deepEqual(chunkWorkerPayload(map,'4,4',job.edits),initial);
assert.deepEqual(job.edits,indexGroundEdits(map));delete map.ground['1,1'];patchGroundEditIndex(map,job.edits,['1,1']);assert(job.edits.get('0,0').has('1,1'));
Object.assign(job,{epoch:2,blockRevision:map.blockRevision,buildRevision:map.buildRevision});
const halo=cut('63,64');assert(!canRetainChunkPreparation(job,map,3,halo),'one-cell halo must invalidate incoming sample');
assert(!canRetainChunkPreparation(job,map,3,{...halo,changes:{...halo.changes,objects:['tree'],ground:0,groundColumns:[]}}),'object removals use conservative fallback');
console.log('PASS: unrelated excavation retains incoming worker payload; edited halo and object changes remain conservative.');
