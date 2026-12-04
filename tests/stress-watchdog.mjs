import assert from 'node:assert/strict';
import {budgets, bounded, monitorStress, expectedStageIds, assertCoverage} from '../scripts/stress-watchdog.cjs';
const limits = {totalMs: 20000, idleMs: 10000, stageMs: 15000, probeMs: 1000};
const sample = (frames, stage='one', status='running') => ({frames, stage, status});
async function run(sequence, overrides = {}) {
  let t = 0, index = 0, pending = 0;
  const state = {};
  const result = await monitorStress(async () => {
    assert.equal(++pending, 1);
    const p = sequence[Math.min(index++, sequence.length-1)];
    await Promise.resolve();
    pending--;
    return p;
  }, {...limits,...overrides}, state, {now:()=>t,pause:async ms=>{t+=ms;}});
  return {result,state};
}
assert.equal((await run([sample(1),sample(2),sample(3,'two'),sample(4,'two','passed')])).result.status,'passed');
await assert.rejects(run([sample(1)]), /STRESS_IDLE_TIMEOUT/);
await assert.rejects(run([1,2,3,4,5].map(n=>sample(n))), /STRESS_STAGE_TIMEOUT/);
await assert.rejects(run([1,2,3,4,5].map(n=>sample(n,String(n)))), /STRESS_GLOBAL_TIMEOUT/);
await assert.rejects(run([sample(1,'one','running'),{...sample(2),editorError:'boom'}]), /STRESS_EDITOR_ERROR/);
for (const status of ['failed','stopped']) assert.equal((await run([sample(1,'one',status)])).result.status,status);
await assert.rejects(monitorStress(()=>new Promise(()=>{}),{...limits,probeMs:10},{}), /STRESS_PROBE_TIMEOUT/);
await assert.rejects(bounded(()=>new Promise(()=>{}),10,'STRESS_REPORT_TIMEOUT'), /STRESS_REPORT_TIMEOUT/);
await assert.rejects(bounded(()=>{throw Error('renderer crashed');},100,'unused'), /renderer crashed/);
assert.equal(budgets('quick','high',{}).totalMs,5400000);
assert.equal(budgets('standard','high',{}).totalMs,18000000);
assert.equal(budgets('quick','low',{BRUME_STRESS_TIMEOUT_SEC:'10'}).totalMs,10000);
for(const bad of ['0','-1','NaN','1.2','Infinity','']) assert.throws(()=>budgets('quick','low',{BRUME_STRESS_TIMEOUT_SEC:bad}));
for(const workload of ['quick','standard']) {
  const ids = expectedStageIds(workload), count = workload==='quick'?49:54;
  assert.equal(ids.length,count);assert.equal(new Set(ids).size,count);
  const report={loops:1,expectedStages:count,steps:ids.map(id=>({id,state:'passed'}))};
  assertCoverage(report,workload);
  assert.throws(()=>assertCoverage({...report,expectedStages:count-1,steps:report.steps.slice(1)},workload));
  assert.throws(()=>assertCoverage({...report,steps:[...report.steps.slice(1),report.steps[1]]},workload));
  assert.throws(()=>assertCoverage({...report,steps:[{...report.steps[0],state:'failed'},...report.steps.slice(1)]},workload));
}
console.log('PASS: stress watchdog deadlines, slow progress, renderer failures and exact macro coverage.');
