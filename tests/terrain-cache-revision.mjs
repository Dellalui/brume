import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {terrainCacheRevision} from '../server/terrain-cache-revision.mjs';
const actual=terrainCacheRevision(fileURLToPath(new URL('../dist/',import.meta.url)));
assert.equal(actual.mode,'dependencies');for(const f of ['terrain-generator.mjs','terrain-biomes.mjs','vendor/fast-noise-lite.mjs','ground-rectangles.mjs','chunk-cache-protocol.mjs','blocks.mjs','vertical-limits.mjs','chunk-index.mjs'])assert(actual.files.includes(f),f);
assert(!actual.files.includes('scene.mjs'));
const dir=mkdtempSync(join(tmpdir(),'brume-cache-revision-'));
try{
 const write=(name,body)=>writeFileSync(join(dir,name),body);write('chunk-worker-data.mjs',"import {g} from './generator.mjs';");write('chunk-cache-protocol.mjs','export const version=1;');write('generator.mjs','export const g=1;');write('scene.mjs','export const x=1;');
 const a=terrainCacheRevision(dir);assert.equal(a.mode,'dependencies');write('scene.mjs','export const x=2;');assert.equal(terrainCacheRevision(dir).revision,a.revision);
 write('generator.mjs','export const g=2;');assert.notEqual(terrainCacheRevision(dir).revision,a.revision);
 write('generator.mjs',"export const g=()=>import('./scene.mjs');");const b=terrainCacheRevision(dir);assert.equal(b.mode,'full');write('scene.mjs','export const x=3;');assert.notEqual(terrainCacheRevision(dir).revision,b.revision);
}finally{rmSync(dir,{recursive:true,force:true});}
console.log('PASS: terrain cache revision follows transitive generator dependencies, ignores unrelated UI changes and falls back conservatively.');
