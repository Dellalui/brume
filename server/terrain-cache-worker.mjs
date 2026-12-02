import {parentPort,workerData} from 'node:worker_threads';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildNaturalChunk} from '../dist/chunk-worker-data.mjs';
import {CHUNK_CACHE_FORMAT,encodeChunkResult} from '../dist/chunk-cache-protocol.mjs';
// Exact engine version fingerprint. Invalidate conservatively after any
// runtime module update, even if the public generation version is unchanged.
const dist=fileURLToPath(new URL('../dist/',import.meta.url)),hash=createHash('sha256');
for(const name of readdirSync(dist).filter(x=>x.endsWith('.mjs')).sort()){hash.update(name+'\0');hash.update(readFileSync(join(dist,name)));}
hash.update(readFileSync(join(dist,'vendor','fast-noise-lite.mjs')));
const revision=hash.digest('hex'),MAX_BYTES=128*1024*1024,MAX_ENTRIES=2048;
mkdirSync(workerData.directory,{recursive:true,mode:0o700});
const db=new DatabaseSync(join(workerData.directory,'terrain-cache.sqlite'));
// This database is disposable derived data, not the campaign. Do not
// change FULL durability in the existing campaign databases.
db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=1000; CREATE TABLE IF NOT EXISTS chunks_v1(id INTEGER PRIMARY KEY, cache_key TEXT UNIQUE NOT NULL, payload BLOB NOT NULL, size INTEGER NOT NULL) STRICT;');
const get=db.prepare('SELECT payload FROM chunks_v1 WHERE cache_key=?'),put=db.prepare('INSERT OR IGNORE INTO chunks_v1(cache_key,payload,size) VALUES(?,?,?)'),totals=db.prepare('SELECT count(*) AS n,coalesce(sum(size),0) AS bytes FROM chunks_v1'),oldest=db.prepare('SELECT id,size FROM chunks_v1 ORDER BY id LIMIT 1'),drop=db.prepare('DELETE FROM chunks_v1 WHERE id=?');
let generatorKey='',generator=null;
parentPort.on('message',({id,scope,payload})=>{
 try{
  const key=createHash('sha256').update(JSON.stringify([CHUNK_CACHE_FORMAT,revision,scope,payload])).digest('hex'),row=get.get(key);
  if(row){const bytes=Uint8Array.from(row.payload);parentPort.postMessage({id,hit:true,bytes},[bytes.buffer]);return;}
  const g=JSON.stringify(payload.map.terrainGenerator);if(g===generatorKey)payload.map.terrainGenerator=generator;else{generatorKey=g;generator=payload.map.terrainGenerator;}
  const bytes=encodeChunkResult(buildNaturalChunk(payload));
  db.exec('BEGIN IMMEDIATE');
  try{put.run(key,bytes,bytes.byteLength);let {n,bytes:used}=totals.get();while(n>MAX_ENTRIES||used>MAX_BYTES){const r=oldest.get();if(!r)break;drop.run(r.id);n--;used-=r.size;}db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
  parentPort.postMessage({id,hit:false,bytes},[bytes.buffer]);
 }catch{parentPort.postMessage({id,error:true});}
});
