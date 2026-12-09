import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join,relative} from 'node:path';
import {PAGES,staticImports,moduleGraph,preloadBlock,applyBlock} from '../scripts/modulepreload.mjs';
// The specifier scanner ignores imports written inside comments, strings and templates.
assert.deepEqual(staticImports(`import a from './a.mjs';import {b} from "./b.mjs";
import './side.mjs';export * from './star.mjs';export {c} from './c.mjs';
// import x from './comment.mjs'
/* import y from './block.mjs' */ const s='import z from "./string.mjs"';const t=\`import w from './tpl.mjs'\`;
const d=await import('./dynamic.mjs');`).sort(),['./a.mjs','./b.mjs','./c.mjs','./side.mjs','./star.mjs']);
assert.equal(applyBlock(applyBlock('<head></head>','X'),'Y').match(/Y/g).length,1);
// Every page is up to date: each module in its static graph is preloaded once.
for(const spec of PAGES){
 const html=readFileSync(join('dist',spec.page),'utf8'),links=[...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(m=>m[1]);
 assert.equal(applyBlock(html,preloadBlock(spec).block),html,spec.page+' : lancez node scripts/modulepreload.mjs');
 assert.equal(new Set(links).size,links.length,spec.page+' : préchargement en double');
 const graph=moduleGraph([...spec.entries,...spec.lazy]).files.map(f=>relative('dist',f).split('\\').join('/'));
 for(const f of graph)if(f!==spec.entries[0])assert(links.includes(f),spec.page+' ne précharge pas '+f);
 for(const l of links)assert(graph.includes(l),spec.page+' précharge un module hors graphe : '+l);
}
console.log('PASS: modulepreload lists match the static import graph of every page.');
// Pages build: preloads are versioned like the import map and placed after it.
{
 const {mkdtempSync,writeFileSync,rmSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{spawnSync}=await import('node:child_process');
 const temp=mkdtempSync(join(tmpdir(),'brume-preload-pages-')),rev='0123456789abcdef';
 try{
  for(const f of ['bootstrap.mjs','editor.mjs','canvas-hud.mjs','workspace-ui.mjs','a.mjs','play-guest.mjs'])writeFileSync(join(temp,f),'// '+f);
  const block=applyBlock('<head></head>','<!-- modulepreload:start (scripts/modulepreload.mjs) -->\n<link rel="modulepreload" href="editor.mjs">\n<link rel="modulepreload" href="a.mjs">\n<!-- modulepreload:end -->');
  writeFileSync(join(temp,'index.html'),block.replace('</head>','<link href="editor.css"><link href="workspace.css"><link href="play-session.css"></head><body><script type="module" src="bootstrap.mjs"></script></body>'));
  const run=spawnSync('python3',['scripts/version-pages.py',temp,rev],{encoding:'utf8'});assert.equal(run.status,0,run.stderr);
  const out=readFileSync(join(temp,'index.html'),'utf8');
  assert.equal(out.match(/type="importmap"/g).length,1);assert(out.indexOf('type="importmap"')<out.indexOf('rel="modulepreload"'),'import map before preloads');
  assert(out.includes('href="editor.mjs?v='+rev+'"')&&out.includes('href="a.mjs?v='+rev+'"'));assert(out.includes('src="bootstrap.mjs?v='+rev+'"'));
 }finally{rmSync(temp,{recursive:true,force:true});}
}
console.log('PASS: Pages build versions generated preloads after the import map.');
