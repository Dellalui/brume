import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as W from '../dist/world.mjs';
import {deriveLiquids} from '../dist/liquid-flow.mjs';
import {blockObject} from '../dist/construction.mjs';

const map=W.newMap('critical','Critical paths',128,128);W.prepareBlocks(map);
for(let i=0;i<8000;i++)map.objects.push(blockObject('stone',i%80,Math.floor(i/80),0,1,1,1,0,'b'+i));
let bounds=0,elevations=0;
const counted={...W,bounds(o){bounds++;return W.bounds(o)},elevation(o,m){elevations++;return W.elevation(o,m)}};
const before=JSON.stringify(map),dependencies=new Set();
assert.deepEqual(deriveLiquids(map,counted,'mj',12000,dependencies),{cells:[],irregular:[],generated:0,limited:false,sourceCount:0,activeSources:0,passiveSources:0,queueVisits:0});
assert.equal(bounds,0,'dry solves must not construct placed-object obstacle bins');
assert.equal(elevations,0,'dry solves must not sample placed-object elevations');
assert.equal(dependencies.size,0);
assert.equal(JSON.stringify(map),before,'dry solve is read-only');

// A real liquid query must still build the obstacle index and honor solids.
W.setBlock(map,110,110,0,'water');
map.objects.push(blockObject('stone',111,110,0,1,1,1,0,'wall'));
const wet=deriveLiquids(map,counted);
assert(bounds>0&&elevations>0);
assert(wet.cells.some(c=>c.x===110&&c.y===110&&c.source));
assert(!wet.cells.some(c=>c.x===111&&c.y===110));
assert.deepEqual(wet,deriveLiquids(map,W),'instrumented and normal exact paths agree');

// Source contract: remote and local transfers each request a single save.
// Runtime portal behavior and persistence remain covered by their own tests.
const editor=readFileSync(new URL('../dist/editor.mjs',import.meta.url),'utf8');
const transit=editor.slice(editor.indexOf('function transit('),editor.indexOf('function resumePortalRoute('));
assert.equal((transit.match(/\bsave\(\)/g)||[]).length,1,'only the remote branch explicitly saves');
assert.match(transit,/log\(o\.name\+' rejoint '\+result\.target\.name\+'\.'\)/);
assert.match(editor,/function log\(text\)\{[^\n]*save\(\);renderJournal\(\)/);
console.log('PASS: dry hydraulic solves skip structural geometry; wet occupancy and single portal save contract.');
