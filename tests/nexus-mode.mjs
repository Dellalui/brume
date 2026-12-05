import assert from 'node:assert/strict';
import {nexusMode,resolveNexusMode} from '../dist/nexus-mode.mjs';
for(const value of [undefined,null,'','on','invalid','OFF'])assert.equal(nexusMode(value),'on');
assert.equal(nexusMode('off'),'off');
for(const search of ['','?stress=1','?graphics=low','?nexus=on','?nexus=invalid'])assert.equal(resolveNexusMode({search}),'on');
assert.equal(resolveNexusMode({search:'?nexus=off'}),'off');
assert.equal(resolveNexusMode({stressMode:'off',search:'?nexus=on'}),'off');
assert.equal(resolveNexusMode({override:'off',stressMode:'on',search:'?nexus=on'}),'off');
assert.equal(resolveNexusMode({override:'on',search:'?nexus=off'}),'on');
console.log('PASS: Nexus defaults to ON, explicit OFF and isolated stress policy preserved.');

import {resolveTrinityMode} from '../dist/nexus-mode.mjs';
assert.equal(resolveTrinityMode(''),'on');assert.equal(resolveTrinityMode('?trinity=off'),'off');assert.equal(resolveTrinityMode('?nexus=off'),'on');

import {resolveFlowMode} from '../dist/nexus-mode.mjs';assert.equal(resolveFlowMode(''),'on');assert.equal(resolveFlowMode('?flow=off'),'off');

import {resolveFlow3Mode} from '../dist/nexus-mode.mjs';assert.equal(resolveFlow3Mode(''),'on');assert.equal(resolveFlow3Mode('?flow3=off'),'off');
