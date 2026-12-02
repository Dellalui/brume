import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createBrumeServer} from '../server/index.mjs';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
import {buildNaturalChunk,chunkWorkerPayload} from '../dist/chunk-worker-data.mjs';
import {indexGroundEdits} from '../dist/ground-rectangles.mjs';
import {fetchNaturalChunk,encodeChunkResult,decodeChunkResult,validateChunkRequest} from '../dist/chunk-cache-protocol.mjs';
const dir=mkdtempSync(join(tmpdir(),'brume-chunks-')),token='test-token-long-enough-123456789';
let server,remote;
async function start(){server=createBrumeServer({directory:dir,token});await new Promise(r=>server.listen(0,'127.0.0.1',r));remote={token,baseURL:'http://127.0.0.1:'+server.address().port};}
async function stop(){if(server){await new Promise(r=>server.close(r));server=null;}}
const map={width:262144,height:262144,worldType:'infinite',chunks:[],ground:{'131071,131072':-3},floor:{'131073,131072':'#884422'},environment:{season:'winter'},terrainGenerator:normalizeGeneration({seed:'chunk-cache-parity',originX:131072,originY:131072})},id='8192,8192';
const payload=()=>chunkWorkerPayload(map,id,indexGroundEdits(map));
try{
 const original=payload(),expected=buildNaturalChunk(structuredClone(original));validateChunkRequest(original);assert.deepEqual(decodeChunkResult(encodeChunkResult(expected).buffer,id),expected);
 await start();const path=remote.baseURL+'/api/storage/terrain-chunk',headers={Authorization:'Bearer '+token,'Content-Type':'application/json','X-Brume-Chunk-Format':'1'};
 assert.equal((await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,401);
 assert.equal((await fetch(path,{method:'POST',headers:{...headers,Origin:'https://elsewhere.invalid'},body:JSON.stringify(original)})).status,403);
 assert.equal((await fetch(path,{method:'POST',headers,body:JSON.stringify({...original,id:'999999,999999'})})).status,400);
 const one=await fetchNaturalChunk(remote,original,{timeout:15000});assert.equal(one.source,'server-miss');assert.deepEqual(one.result,expected);
 const two=await fetchNaturalChunk(remote,original,{timeout:15000});assert.equal(two.source,'server-hit');assert.deepEqual(two.result,expected);
 assert(existsSync(join(dir,'terrain-cache.sqlite')));
 map.ground['131071,131072']=-6;const edited=payload(),three=await fetchNaturalChunk(remote,edited,{timeout:15000});assert.equal(three.source,'server-miss');assert.deepEqual(three.result,buildNaturalChunk(structuredClone(edited)));
 assert.equal((await fetchNaturalChunk(remote,original,{timeout:15000})).source,'server-hit');
 await stop();await start();const restarted=await fetchNaturalChunk(remote,original,{timeout:15000});assert.equal(restarted.source,'server-hit');assert.deepEqual(restarted.result,expected);
 const world=await (await fetch(remote.baseURL+'/api/storage/world',{headers:{Authorization:'Bearer '+token}})).json();assert.deepEqual(world,{world:null,revision:0});
 console.log('PASS: authenticated binary terrain cache, exact worker parity, halo invalidation, persistence after restart, campaign unchanged.');
}finally{await stop();rmSync(dir,{recursive:true,force:true});}
