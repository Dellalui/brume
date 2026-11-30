import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {moduleWorkerURL} from '../dist/module-worker-url.mjs';
const temp=mkdtempSync(join(tmpdir(),'brume-worker-build-')),revision='0123456789abcdef';
try{
 mkdirSync(join(temp,'vendor'));
 writeFileSync(join(temp,'index.html'),'<html><head><link href="editor.css"><link href="workspace.css"><link href="play-session.css"></head><body><script type="module" src="bootstrap.mjs"></script></body></html>');
 writeFileSync(join(temp,'jouer.html'),'<html><head><link href="play-session.css"></head><body><script type="module" src="play-guest.mjs"></script></body></html>');
 const modules=['play-guest.mjs','bootstrap.mjs','editor.mjs','canvas-hud.mjs','workspace-ui.mjs','module-worker-url.mjs','horizon-worker.mjs','horizon-lod.mjs','terrain-generator.mjs','vendor/three.module.min.js','vendor/three.core.min.js'];
 for(const f of modules)writeFileSync(join(temp,f),f==='horizon-worker.mjs'?"import './horizon-lod.mjs';":f==='horizon-lod.mjs'?"import './terrain-generator.mjs';":'// '+f);
 const run=spawnSync('python3',[fileURLToPath(new URL('../scripts/version-pages.py',import.meta.url)),temp,revision],{encoding:'utf8'});
 assert.equal(run.status,0,run.stderr||String(run.error));
 const html=readFileSync(join(temp,'index.html'),'utf8');
 assert(html.includes('bootstrap.mjs?v='+revision));
 assert(html.includes('play-session.css?v='+revision));const guest=readFileSync(join(temp,'jouer.html'),'utf8');assert(guest.includes('play-guest.mjs?v='+revision));assert(guest.includes('play-session.css?v='+revision));
 const base=pathToFileURL(join(temp,'module-worker-url.mjs')).href;
 const worker=moduleWorkerURL('horizon-worker.mjs',base+'?v='+revision);
 assert.equal(fileURLToPath(worker),join(temp,'_workers',revision,'horizon-worker.mjs'));
 for(const f of modules)assert.equal(readFileSync(join(temp,'_workers',revision,f),'utf8'),readFileSync(join(temp,f),'utf8'));
 assert(existsSync(fileURLToPath(new URL('./terrain-generator.mjs',worker))));
 assert.equal(fileURLToPath(moduleWorkerURL('horizon-worker.mjs',base)),join(temp,'horizon-worker.mjs'));
 assert(!html.includes('"_workers/'));
}finally{rmSync(temp,{recursive:true,force:true});}
console.log('PASS: immutable worker entry and all transitive module URLs share the Pages revision.');
