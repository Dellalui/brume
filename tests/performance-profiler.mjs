import assert from 'node:assert/strict';
import {createPerformanceTrace,summarizeFrames,percentile} from '../dist/performance-trace.mjs';
import {createGpuTimer} from '../dist/gpu-timer.mjs';
let now=0;
const trace=createPerformanceTrace({limit:4,clock:()=>now,observe:null});
assert.equal(trace.enabled(),false);assert.equal(trace.record(0,3),undefined);assert.equal(trace.frames().length,0);
trace.configure(true);
const stats=(frame,count,ms)=>({profileFrame:frame,terrainBuilds:count,chunkWorkerBusy:true,phaseMs:{relief:ms,invalid:NaN},unknown:{private:'not retained'}});
trace.record(0,4,stats(1,1,3));
trace.record(16,5,stats(2,1,2));
trace.record(80,52,stats(3,4,48),{objects:20,forestAdded:1,version:5,forestLOD:'max',forestClusters:'adaptive',blockMesh:'greedy',terrainMesh:'greedy',terrainOcclusion:'on',horizon:'128',waterReflection:'150'});
trace.gpuSamples([{frame:2,ms:8,shadows:false},{frame:3,ms:44,shadows:true}]);
assert.equal(trace.frames()[1].gpu,8);
assert.equal(trace.frames()[2].interval,64);
assert.deepEqual(trace.frames()[2].delta,{terrainBuilds:3});
assert.equal(trace.frames()[2].context.forestAdded,1);assert.equal(trace.frames()[2].context.forestLOD,'max');assert.equal(trace.frames()[2].context.forestClusters,'adaptive');assert.equal(trace.frames()[2].context.blockMesh,'greedy');
assert.equal(trace.frames()[2].counters.chunkWorkerBusy,1);
assert.equal(trace.frames()[2].counters.unknown,undefined);
assert.equal(trace.frames()[2].phases.invalid,undefined);
let report=trace.report({threshold:33.3});assert.equal(report.summary.p95,64);assert.equal(report.summary.gpuCount,2);assert.equal(report.spikes.length,1);assert.equal(report.spikes[0].gpuShadows,true);assert.equal(report.segments.length,2);assert.equal(report.segments[1].forestClusters,'adaptive');assert.equal(report.segments[1].blockMesh,'greedy');assert.equal(report.segments[1].terrainMesh,'greedy');assert.equal(report.segments[1].terrainOcclusion,'on');assert.equal(report.segments[1].horizon,'128');assert.equal(report.segments[1].waterReflection,'150');assert.equal(report.segments[1].summary.count,1);assert.equal(report.summaryWindow.startFrame,1);assert.equal(report.summaryWindow.endFrame,3);
assert.equal(percentile([],0.95),null);
const lowSample=summarizeFrames([...Array.from({length:998},()=>({interval:16})),{interval:100},{interval:1000}]);assert.equal(lowSample.low01Fps,1);assert.equal(lowSample.low1Fps,1000/((8*16+100+1000)/10));assert.equal(lowSample.intervalCount,1000);assert.equal(summarizeFrames([]).low1Fps,null);
trace.record(96,3,stats(4,4,1));
trace.record(900,3,stats(5,4,1));assert.equal(trace.frames().length,4);assert.equal(trace.frames()[0].frame,2);
assert.equal(trace.frames().at(-1).interval,null);assert.equal(trace.events().at(-1).duration,804);
trace.gpuSamples([{frame:1,ms:99},{frame:5,ms:7}]);assert.equal(trace.frames().at(-1).gpu,7);
trace.pause(true);trace.record(920,2,stats(6,5,1));assert.equal(trace.frames().at(-1).frame,5);
trace.pause(false);trace.record(940,2,stats(7,5,1));assert.equal(trace.frames().at(-1).interval,null);
trace.configure(false);const retained=trace.count();assert(retained>0);assert.equal(trace.record(960,2),undefined);assert.equal(trace.count(),retained);assert.equal(trace.report().frames.length,retained);trace.configure(true);trace.record(1000,4,stats(8,6,2));assert.equal(trace.frames().at(-1).interval,null);trace.configure(false);trace.reset();assert.equal(trace.frames().length,0);assert.equal(trace.events().length,0);
assert.equal(trace.record(1020,2),undefined);assert.equal(summarizeFrames([]).fps,null);
// Long CPU stalls must count as frames; an equally long idle gap must not.
const stalls=createPerformanceTrace({observe:null});stalls.configure(true);
stalls.record(100,4);stalls.record(1550,1450);stalls.record(1566,4);stalls.record(2500,3);
assert.equal(stalls.frames()[1].interval,1450);
assert.equal(stalls.frames()[3].interval,null);
assert.equal(stalls.report().summary.worst,1450);
assert(stalls.report().summary.fps<2);
let calls=0,deleted=0,read=0,active=null,disjoint=false,qs=[];
const ext={TIME_ELAPSED_EXT:35007,GPU_DISJOINT_EXT:36795};
const gl={QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,getExtension(name){calls++;assert.equal(name,'EXT_disjoint_timer_query_webgl2');return ext},createQuery(){const q={ready:false,ns:8000000};qs.push(q);return q},deleteQuery(q){assert(!q.deleted);q.deleted=true;deleted++},beginQuery(target,q){assert.equal(target,ext.TIME_ELAPSED_EXT);assert.equal(active,null);active=q},endQuery(){assert(active);active=null},getParameter(p){assert.equal(p,ext.GPU_DISJOINT_EXT);return disjoint},getQueryParameter(q,p){if(p===1)return q.ready;assert(q.ready,'never request unready GPU result');read++;return q.ns}};
const timer=createGpuTimer({getContext:()=>gl},{maxPending:2});
assert.equal(timer.stats().gpuTimerStatus,'off');timer.poll();assert.equal(calls,0);
timer.setEnabled(true);assert.equal(calls,1);assert.equal(timer.stats().gpuTimerStatus,'ready');
assert(timer.begin(11,true));timer.end();assert(timer.begin(12,false));timer.end();
assert.equal(timer.begin(13),false);assert.equal(timer.stats().gpuQueriesDropped,1);
timer.poll();assert.equal(read,0);assert.equal(timer.take().length,0);
qs[0].ready=true;timer.poll();assert.deepEqual(timer.take(),[{frame:11,ms:8,shadows:true}]);assert.equal(read,1);
disjoint=true;timer.poll();assert.equal(timer.take().length,0);assert.equal(deleted,2);
disjoint=false;assert(timer.begin(14));timer.end();timer.setEnabled(false);assert.equal(deleted,3);assert.equal(timer.stats().gpuTimerStatus,'off');
timer.setEnabled(true);timer.begin(15);timer.dispose();assert.equal(active,null);assert.equal(deleted,4);
const unsupported=createGpuTimer({getContext:()=>({getExtension:()=>null})});unsupported.setEnabled(true);assert.equal(unsupported.stats().gpuTimerStatus,'unsupported');assert.equal(unsupported.begin(1),false);unsupported.dispose();
console.log('PASS: opt-in bounded profiling history, late GPU samples, frame spikes, idle gaps, pause/reset, asynchronous GPU queries, disjoint and unsupported fallback.');

const reflectionTrace=createPerformanceTrace({observe:null});reflectionTrace.configure(true);
reflectionTrace.record(10,4,{profileFrame:1},{waterReflection:'50'});
reflectionTrace.record(20,4,{profileFrame:2},{waterReflection:'100'});
reflectionTrace.record(30,4,{profileFrame:3},{waterReflection:'100'});
assert.deepEqual(reflectionTrace.report().segments.map(s=>[s.waterReflection,s.summary.count]),[['50',1],['100',2]]);

reflectionTrace.record(40,4,{profileFrame:4},{waterReflection:'100',waterDecor:'soft'});
reflectionTrace.record(50,4,{profileFrame:5},{waterReflection:'100',waterDecor:'balanced'});
assert.deepEqual(reflectionTrace.report().segments.slice(-2).map(s=>s.waterDecor),['soft','balanced']);

reflectionTrace.record(60,4,{profileFrame:6},{waterReflection:'100',waterDecor:'mirror',waterReflectionRate:'screen',waterReflectionSharpness:'auto'});
reflectionTrace.record(70,4,{profileFrame:7},{waterReflection:'100',waterDecor:'mirror',waterReflectionRate:'30',waterReflectionSharpness:'auto'});
reflectionTrace.record(80,4,{profileFrame:8},{waterReflection:'100',waterDecor:'mirror',waterReflectionRate:'30',waterReflectionSharpness:'crisp'});
assert.deepEqual(reflectionTrace.report().segments.slice(-3).map(s=>[s.waterReflectionRate,s.waterReflectionSharpness]),[['screen','auto'],['30','auto'],['30','crisp']]);

reflectionTrace.record(90,4,{profileFrame:9},{waterReflection:'100',waterDecor:'mirror',waterReflectionRate:'30',waterReflectionSharpness:'crisp',waterReflectionCrop:'on'});
reflectionTrace.record(100,4,{profileFrame:10},{waterReflection:'100',waterDecor:'mirror',waterReflectionRate:'30',waterReflectionSharpness:'crisp',waterReflectionCrop:'off'});
assert.deepEqual(reflectionTrace.report().segments.slice(-2).map(s=>s.waterReflectionCrop),['on','off']);

reflectionTrace.record(110,4,{profileFrame:11},{waterReflectionMethod:'ssr-ray'});reflectionTrace.record(120,4,{profileFrame:12},{waterReflectionMethod:'sspr'});assert.deepEqual(reflectionTrace.report().segments.slice(-2).map(s=>s.waterReflectionMethod),['ssr-ray','sspr']);

assert.equal(reflectionTrace.latest().frame,12);assert.deepEqual(reflectionTrace.window(.015).map(f=>f.frame),[11,12]);

// Query availability may block in real drivers even without requesting an
// unavailable result. Back off capture-only sampling after an expensive poll.
let tick=0;const slowGL={...gl,getParameter(p){tick+=40;return false;}};
const throttled=createGpuTimer({getContext:()=>slowGL},{clock:()=>tick,maxPending:2});
throttled.setEnabled(true);assert(throttled.begin(100));throttled.end();qs.at(-1).ready=true;
throttled.poll();assert.equal(throttled.stats().gpuPollMs,40);assert.equal(throttled.stats().gpuPollSlow,1);assert.equal(throttled.begin(101),false);
for(let i=0;i<8;i++){throttled.poll();assert.equal(throttled.begin(102+i),false);}
assert.equal(throttled.stats().gpuPollSkipped,8);throttled.poll();assert(throttled.begin(110));throttled.end();throttled.dispose();

const queued=createPerformanceTrace({observe:null});queued.configure(true);queued.record(0,4);queued.record(767,5,{}, {},10);assert.equal(queued.frames().at(-1).interval,767);queued.breakFrame();queued.record(2000,3,{}, {},11);assert.equal(queued.frames().at(-1).interval,null);

// Exact numeric storage with bounded retention, schema changes, JSON and structured clone export.
const packed=createPerformanceTrace({limit:256,observe:null});packed.configure(true);
for(let i=0;i<400;i++){const c=Object.fromEntries(Array.from({length:300},(_,j)=>['c'+j,i+j/7]));if(i%2)c.flag=true;packed.record(i*16,2,{...c,profileFrame:i});}
const packedReport=packed.report(),packedSummary=packed.report({includeFrames:false});
assert.equal(packedReport.traceStorage.recordedCount,400);assert.equal(packedReport.traceStorage.retainedCount,256);assert(packedReport.traceStorage.truncated);assert.equal(packedReport.traceStorage.counterStorageBytes,(301*256+128)*8);
assert.equal(packedReport.frames[0].frame,144);assert.equal(packedReport.frames.at(-1).counters.c299,399+299/7);assert.equal(packedReport.frames.at(-1).counters.flag,1);assert.equal(packedReport.frames.at(-2).counters.flag,undefined);
assert.deepEqual(structuredClone(packedReport),packedReport);assert.deepEqual(JSON.parse(JSON.stringify(packedReport)),packedReport);assert.equal(packedSummary.frames.length,0);assert.deepEqual(packedSummary.summary,packedReport.summary);packed.reset();assert.equal(packed.report().traceStorage.counterStorageBytes,0);
console.log('PASS: bounded numeric profiler storage, unchanged plain JSON export and schema transitions.');
