import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
// The actual WebGLRenderer (and fixture) update matrices in render(). Brume
// must not force a second traversal of the same hierarchy before that call.
const {r,gpu}=fixture();
const map=W.newMap('matrix-pass','Matrix pass',48,48);W.prepareBlocks(map);
const hero=W.newObject('hero',20,20,'hero');hero.voxelZ=0;map.objects=[hero,W.newObject('tree',23,23,'tree')];
W.setBlock(map,22,20,0,'stone');
const opts={map,mode:'mj',selection:hero.id,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[]};
Object.assign(map.camera,{followId:hero.id,fly:{x:24,y:8,z:24}});
const scene=r.debug().scene,update=scene.updateMatrixWorld;
let passes=0;scene.updateMatrixWorld=function(force){passes++;return update.call(this,force)};
const portalKeys=["portalGpuCaptureReady","portalGpuCompileBatches","portalGpuHandoffReady","portalGpuUploadBatches","portalGpuWarmFailures","portalGpuWarmMaxMs","portalGpuWarmMs","portalGpuWarmProgress","portalGpuWarmSlices","portalInitialWaiting","portalLiquidWorkerColdFallbacks","portalLiquidWorkerColdPublished","portalLiquidWorkerColdRequests","portalLiquidWorkerFrontierAdopted","portalLiquidWorkerFrontierRejected","portalLiquidWorkerFrontierAdoptMaxMs","portalLiquidWorkerPending","portalLiquidWorkerPostMaxMs","portalPrepCameraMs","portalPrepDisposeMs","portalPrepEntryMs","portalPrepEnvironmentMs","portalPrepGroundMs","portalPrepHorizonMs","portalPrepLightBuildMs","portalPrepLightsMs","portalPrepLiquidMs","portalPrepObjectsMs","portalPrepOcclusionMs","portalPrepOtherMs","portalPrepReliefIndexMs","portalPrepReliefMs","portalPrepRenderMs","portalPrepSetupMs","portalPrepStreamMs","portalPrepareCalls","portalPrepareMaxMs","portalPrepareMs","portalPrepareWaitingCalls","portalRetainedHits","portalSecondaryChunks","portalSecondaryReady","portalSecondaryScenes"],liquidKeys=["liquidWorkerColdFallbacks","liquidWorkerColdPublished","liquidWorkerColdRequests","liquidWorkerCompleted","liquidWorkerDropped","liquidWorkerFallbacks","liquidWorkerFrontierAdopted","liquidWorkerFrontierRejected","liquidWorkerFrontierAdoptMaxMs","liquidWorkerPending","liquidWorkerPostMaxMs","liquidWorkerPostMs","liquidWorkerProofReuses","liquidWorkerPublished","liquidWorkerSubmitted"];
const workKeys=["chunkWorkCompleted","chunkWorkLatencyMs","chunkWorkLocalMaxMs","chunkWorkLocalMeasured","chunkWorkLocalMs","chunkWorkRemoteMeasured","chunkWorkRemoteMs","chunkWorkSampleCells","chunkWorkSampleChunkLookups","chunkWorkSubmitted","nexusAdmissionColdCandidates","nexusAdmissionHistoryEntries","nexusAdmissionMs","nexusAdmissionRepeated","nexusAdmissionRotated","nexusAdmissionSkipped","nexusBudgetAged","nexusBudgetAllowed","nexusBudgetDebts","nexusBudgetDeferred","nexusBudgetFrameWorkMs","nexusBudgetMaxMs","nexusBudgetTargetMs","nexusBudgetUrgent","nexusBudgetWaitMaxMs","nexusBudgetWorkMs","nexusCacheEntries","nexusCacheEstimatedBytes","nexusCachePeakEstimatedBytes","nexusCoalesced","nexusEvictions","nexusFlightPeak","nexusFlights","nexusHits","nexusJoinFailures","nexusJoined","nexusLeaseReads","nexusLookupMaxMs","nexusLookupMs","nexusMisses","nexusPackedSampleBytes","nexusProbationEntries","nexusRawSampleMismatches","nexusRawSamplePages","nexusRawSampleShares","nexusRejected","nexusRequests","nexusSampleBytesSaved","nexusSampleCopies","nexusSavedBuilds","nexusSeedCopies","nexusSeedTransferBytes","nexusStoreMaxMs","nexusStoreMs","nexusStores","nexusTrinity","nexusUnpackedSampleBytes","nexusVictimChecks","nexusWorkerCompleted","nexusWorkerElapsedMs"];
const volumeKeys=['riftVolumeActive','riftVolumeSpatialReady','riftVolumePixels','riftVolumeBoundaryBuilds','riftVolumeBoundaryBlocked','riftVolumeBoundaryCpuMs','riftVolumeBoundaryCpuMaxMs','riftVolumeCaptures','riftVolumeCached','riftVolumeCaptureCpuMs','riftVolumeCaptureCpuMaxMs'];
// Descriptive sphere capture fields (status text, last error, horizon and
// effect counts) added with spherical observation (#148); numeric ones stay 0.
const volumeStateKeys=['riftVolumeCaptureError','riftVolumeCaptureStatus','riftVolumeEffectEntries','riftVolumeEffectEvents','riftVolumeHorizon','riftVolumeRemoteFar'];
const basicKeys=['calls','phaseMs','triangles',...portalKeys,...liquidKeys,...workKeys,...volumeKeys,...volumeStateKeys].sort();
for(const mode of ['fly','third','first','tactical','fly']){
 map.camera.mode=mode;hero.x+=.25;hero.facing+=.15;const last=passes,draws=gpu.calls;
 r.render(opts);
 assert.equal(gpu.calls,draws+1);
 const basic=r.frameStats(),full=r.stats();assert.equal(basic.triangles,full.triangles);assert.equal(basic.calls,full.calls);assert.equal(basic.phaseMs,full.phaseMs);assert.deepEqual(Object.keys(basic).sort(),basicKeys);
 for(const key of [...portalKeys,...liquidKeys]){assert.equal(basic[key],full[key]);assert.equal(basic[key],0,'no portal or liquid worker work in this fixture: '+key);}
 for(const key of workKeys){assert.equal(basic[key],full[key]);if(!['nexusTrinity','nexusBudgetTargetMs'].includes(key))assert.equal(basic[key],0,'no chunk work in finite fixture: '+key);}
 for(const key of volumeKeys){assert.equal(basic[key],full[key]);assert.equal(full[key],0,'inactive spherical portal: '+key);}
 assert.equal(passes,last+1,'one scene-wide matrix pass per ordinary render');
 const root=r.debug().cache.get(hero.id).root;
 assert.equal(root.matrixWorld.elements[12],W.center(hero).x);
 assert.equal(root.matrixWorld.elements[14],W.center(hero).y);
 scene.traverse(o=>{
  if(!o.matrixWorldAutoUpdate)return;
  const expected=o.parent?new T.Matrix4().multiplyMatrices(o.parent.matrixWorld,o.matrix):o.matrix;
  assert.deepEqual(o.matrixWorld.elements,expected.elements,'world transform remains current');
 });
}
r.dispose();
console.log('PASS: single matrix traversal with current transforms across camera modes.');
