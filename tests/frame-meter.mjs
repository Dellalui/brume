import assert from 'node:assert/strict';
import {createFrameMeter} from '../dist/frame-meter.mjs';
let m=createFrameMeter();assert(m.read(0).idle);for(let i=0;i<61;i++)m.record(i*1000/60,5,{triangles:8000,calls:48});
let s=m.read(1000);assert(Math.abs(s.fps-60)<.01);assert.equal(s.cpu,5);assert.equal(s.triangles,8000);assert.equal(s.calls,48);assert(m.read(1700).idle);m.record(1900,10);assert.equal(m.read(1900).fps,null);
const phases=createFrameMeter();phases.record(0,2,{phaseMs:{relief:.2,visée:.4}});phases.record(4,12,{phaseMs:{relief:8,visée:1}});phases.record(8,3,{phaseMs:{relief:.5,visée:2}});const peak=phases.read(8);assert.equal(peak.cpuPeak,12);assert.equal(peak.peakPhase,'relief');assert.equal(peak.peakPhaseMs,8);
console.log('PASS: measured FPS, CPU, rolling phase peaks and idle state.');

// Real freezes, including a queued frame blocked outside paint, must not
// disappear from either the HUD or its low-FPS diagnostics.
const stalled=createFrameMeter();
stalled.record(0,3);stalled.record(10,4);stalled.record(777,607);
assert.equal(stalled.read(777).worst,767);
assert(stalled.read(777).fps<3);assert(stalled.read(777).low1<2);
stalled.record(1508,10,{},780);assert.equal(stalled.read(1508).worst,767);
stalled.record(3000,5);assert.equal(stalled.read(3000).fps,null);
const veryLong=createFrameMeter();veryLong.record(0,4);veryLong.record(1450,1400);assert.equal(veryLong.read(1450).worst,1450);assert(Math.abs(veryLong.read(1450).fps-1000/1450)<.001);
veryLong.reset();assert(veryLong.read(1450).idle);
