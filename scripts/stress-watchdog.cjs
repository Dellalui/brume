const assert = require('node:assert/strict');
const {performance} = require('node:perf_hooks');
const {setTimeout: sleep} = require('node:timers/promises');

// Seconds, not performance targets. Standard includes 90 vs 12 frames
// per camera sequence and 1536 vs 192 cells per procedural flight.
const BUDGETS = {
  quick: {low: 2400, medium: 3300, high: 5400, custom: 2400},
  standard: {low: 10800, medium: 14400, high: 18000, custom: 10800}
};
function timeout(env, key, fallback) {
  const n = Number(env[key] ?? fallback);
  assert(Number.isSafeInteger(n) && n > 0 && n <= 86400, 'Invalid '+key);
  return n * 1000;
}
function budgets(workload, graphics, env = process.env) {
  assert(Object.hasOwn(BUDGETS, workload) && Object.hasOwn(BUDGETS[workload], graphics));
  return {
    totalMs: timeout(env, 'BRUME_STRESS_TIMEOUT_SEC', BUDGETS[workload][graphics]),
    idleMs: timeout(env, 'BRUME_STRESS_IDLE_SEC', 180),
    stageMs: timeout(env, 'BRUME_STRESS_STAGE_SEC', workload === 'standard' ? 1800 : 600),
    probeMs: timeout(env, 'BRUME_STRESS_PROBE_SEC', 60)
  };
}
async function bounded(operation, ms, label) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(operation),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(label)), ms);
      })
    ]);
  } finally { clearTimeout(timer); }
}

// At most one outstanding progress probe; frames are liveness, not completion.
async function monitorStress(probe, limits, state, {
  now = () => performance.now(), pause = sleep, onSample = () => {}
} = {}) {
  const started = now();
  let activity = started, stageStarted = started, previous;
  state.budgets = limits;
  while (true) {
    const remaining = limits.totalMs - (now() - started);
    if (remaining <= 0) throw new Error('STRESS_GLOBAL_TIMEOUT');
    const p = await bounded(probe, Math.min(remaining, limits.probeMs),
      remaining <= limits.probeMs ? 'STRESS_GLOBAL_TIMEOUT' : 'STRESS_PROBE_TIMEOUT');
    const t = now();
    // Status changes alone must not extend an in-progress stage indefinitely.
    if (!previous || p.stage !== previous.stage) stageStarted = activity = t;
    if (previous && p.frames > previous.frames) activity = t;
    Object.assign(state, {lastProgress: p, elapsedMs: Math.round(t-started),
      idleMs: Math.round(t-activity), stageElapsedMs: Math.round(t-stageStarted)});
    onSample(p, state);
    if (t-started >= limits.totalMs) throw new Error('STRESS_GLOBAL_TIMEOUT');
    if (p.editorError) throw new Error('STRESS_EDITOR_ERROR: '+p.editorError);
    if (['passed','failed','stopped'].includes(p.status)) return p;
    if (t-activity >= limits.idleMs) throw new Error('STRESS_IDLE_TIMEOUT: '+p.stage);
    if (t-stageStarted >= limits.stageMs) throw new Error('STRESS_STAGE_TIMEOUT: '+p.stage);
    previous = p;
    await pause(Math.min(5000, Math.max(0, limits.totalMs-(now()-started))));
  }
}

// Independent, ordered brume-macro-6 contract for one portal cycle.
function expectedStageIds(workload,shield=false,volume=false) {
  assert(['quick','standard'].includes(workload));
  return [
    ...'01-demarrage 02-portails-multiples 03-portail-local-aller-retour 04-projectile-portail 05-foret-chargement 06-foret-streaming 07-foret-destructions 08-foret-retour 09-chantier-chargement 10-chantier-orbite 11-construction-annuler-refaire 12-chantier-impacts 13-chantier-retour 14-eau-chargement 15-eau-digue-reflets 16-eau-tempete 17-eau-retour 17a-arene-entree'.split(' '),
    ...Array.from({length: workload === 'quick' ? 1 : 6}, (_, i) => '17b-arene-salve-'+(i+1)),
    '17c-arene-verification','17c1-arene-vfx-point-fixe','17c2-arene-destruction-reconstruction',
    ...Array.from({length: 5}, (_, i) => '17c3-catalogue-'+(i+1)),
    ...['none','impact','linked','map','coordinates'].map(k => '17c4-faille-'+k),
    ...(shield?['17c5-sphere-tp']:[]),...(volume?['17c6-portail-spherique']:[]),'17d-arene-retour','18-portails-repetition-1',
    ...['18a-foret-vierge','18b-atlas'].flatMap(prefix =>
      ['entree','vol-rapide','retour-chunks','sauts-lointains','publication','construction-impact'].map(s => prefix+'-'+s)),
    '18b-atlas-eau-naturelle-tempete','19-sauvegarde-integrite','20-verification-finale'
  ];
}
function assertCoverage(stress, workload) {
  const count = (workload === 'quick' ? 49 : 54)+Number(stress.shield===true)+Number(stress.volume===true);
  assert.equal(stress.loops, 1);
  assert.equal(stress.expectedStages, count);
  assert.equal(stress.steps.length, count);
  assert.deepEqual(stress.steps.map(s => s.id), expectedStageIds(workload,stress.shield===true,stress.volume===true));
  for (const step of stress.steps) assert.equal(step.state, 'passed', step.id+': '+(step.error || step.state));
}
module.exports = {budgets, bounded, monitorStress, expectedStageIds, assertCoverage};
