import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,utimesSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gunzipSync,brotliDecompressSync} from 'node:zlib';
import {createBrumeServer} from '../server/index.mjs';
import {negotiateEncoding} from '../server/static-files.mjs';
assert.equal(negotiateEncoding('gzip, deflate, br'),'br');assert.equal(negotiateEncoding('gzip;q=1, br;q=0'),'gzip');assert.equal(negotiateEncoding('identity'),null);assert.equal(negotiateEncoding('*'),'br');assert.equal(negotiateEncoding(''),null);
const dir=mkdtempSync(join(tmpdir(),'brume-static-')),server=createBrumeServer({directory:dir,token:'s'.repeat(32)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const get=(path,headers={})=>fetch(base+path,{headers:{'accept-encoding':'identity',...headers}});
try{
 // Uncompressed module: validators present, always revalidated.
 let r=await get('/dist/world.mjs');const plain=Buffer.from(await r.arrayBuffer());
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-cache');assert.match(r.headers.get('content-type'),/javascript/);
 const etag=r.headers.get('etag'),modified=r.headers.get('last-modified');assert.match(etag,/^"[\w-]+"$/);assert(modified);assert.equal(r.headers.get('x-content-type-options'),'nosniff');
 r=await get('/dist/world.mjs',{'if-none-match':etag});assert.equal(r.status,304);assert.equal((await r.arrayBuffer()).byteLength,0);
 r=await get('/dist/world.mjs',{'if-modified-since':modified});assert.equal(r.status,304);
 r=await get('/dist/world.mjs',{'if-none-match':'"autre"'});assert.equal(r.status,200);
 // Compressed bodies decode to the same bytes, each with its own ETag.
 r=await fetch(base+'/dist/world.mjs',{headers:{'accept-encoding':'br'}});
 // fetch decodes transparently: compare content and inspect headers.
 assert.equal(r.headers.get('content-encoding'),'br');assert.equal(r.headers.get('vary'),'Accept-Encoding');const brTag=r.headers.get('etag');assert.notEqual(brTag,etag);
 assert(Buffer.from(await r.arrayBuffer()).equals(plain));
 const raw=(enc)=>new Promise((resolve,reject)=>{import('node:http').then(({get})=>get(base+'/dist/world.mjs',{headers:{'accept-encoding':enc}},res=>{const c=[];res.on('data',d=>c.push(d));res.on('end',()=>resolve({res,body:Buffer.concat(c)}))}).on('error',reject))});
 let {res,body}=await raw('gzip');assert.equal(res.headers['content-encoding'],'gzip');assert(gunzipSync(body).equals(plain));assert(body.length<plain.length/2);assert.equal(Number(res.headers['content-length']),body.length);
 ({res,body}=await raw('br'));assert(brotliDecompressSync(body).equals(plain));
 r=await fetch(base+'/dist/world.mjs',{headers:{'accept-encoding':'br','if-none-match':brTag}});assert.equal(r.status,304);
 // HTML: server meta still injected, revalidated by ETag, never a stale page after an edit.
 r=await get('/dist/index.html');const html=await r.text();assert(html.includes('name="brume-storage" content="server"'));assert.equal(r.headers.get('cache-control'),'no-cache');
 r=await get('/dist/index.html',{'if-none-match':r.headers.get('etag')});assert.equal(r.status,304);
 r=await fetch(base+'/dist/',{method:'HEAD',headers:{'accept-encoding':'identity'}});assert.equal(r.status,200);assert.equal((await r.arrayBuffer()).byteLength,0);
 // Traversal and missing files still refused.
 assert.equal((await get('/dist/../server/index.mjs')).status,404);assert.equal((await get('/dist/%2e%2e/package.json')).status,404);assert.equal((await get('/dist/absent.mjs')).status,404);
 // Binary assets are not recompressed.
 r=await fetch(base+'/dist/assets/kenney/kenney_bear.png',{headers:{'accept-encoding':'br'}});assert.equal(r.headers.get('content-encoding'),null);assert(r.headers.get('etag'));
}finally{await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true});}
// A changed file gets a new validator (fixture dist).
const fake=mkdtempSync(join(tmpdir(),'brume-static-dist-')),data=mkdtempSync(join(tmpdir(),'brume-static-data-'));
writeFileSync(join(fake,'a.mjs'),'export const a=1;'.repeat(200));
const s2=createBrumeServer({directory:data,token:'s'.repeat(32),dist:fake});await new Promise(r=>s2.listen(0,'127.0.0.1',r));const b2='http://127.0.0.1:'+s2.address().port;
try{
 const first=(await fetch(b2+'/dist/a.mjs')).headers.get('etag');
 writeFileSync(join(fake,'a.mjs'),'export const a=2;'.repeat(200));utimesSync(join(fake,'a.mjs'),new Date(),new Date(Date.now()+5000));
 const r=await fetch(b2+'/dist/a.mjs',{headers:{'if-none-match':first}});assert.equal(r.status,200);assert((await r.text()).startsWith('export const a=2'));
}finally{await new Promise(r=>s2.close(r));rmSync(fake,{recursive:true,force:true});rmSync(data,{recursive:true,force:true});}
console.log('PASS: static files answer 304 on ETag/Last-Modified, compress text with gzip/brotli, keep HTML revalidated and refuse traversal.');
