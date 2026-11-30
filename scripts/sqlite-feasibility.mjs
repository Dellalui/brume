// Isolated feasibility test. Not a production storage adapter or HTTP API.
// Only synthetic data in temporary files, never a campaign from the browser.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { serialize, deserialize } from 'node:v8';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { partition, assemble, equalStorageValue } from '../dist/world-storage.mjs';

const dir=mkdtempSync(join(tmpdir(),'brume-sqlite-'));
const paths=[join(dir,'source.sqlite'),join(dir,'destination.sqlite')];
let db, target;
function open(path){
 const conn=new DatabaseSync(path);
 conn.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
 CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, payload BLOB NOT NULL) STRICT;
 CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL);
 INSERT OR IGNORE INTO state(id,revision) VALUES(1,0);`);
 return conn;
}
const revision=conn=>conn.prepare('SELECT revision FROM state WHERE id=1').get().revision;
function loadRecords(conn){
 return new Map(conn.prepare('SELECT id,payload FROM records').all().map(row=>[row.id,deserialize(row.payload)]));
}
const load=conn=>assemble([...loadRecords(conn).values()]);
function save(conn,world,expected,{failBeforeCommit=false}={}){
 const next=partition(world);
 conn.exec('BEGIN IMMEDIATE');
 try{
  if(revision(conn)!==expected)throw Error('revision conflict');
  const previous=loadRecords(conn);
  const put=conn.prepare('INSERT INTO records(id,payload) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload');
  const drop=conn.prepare('DELETE FROM records WHERE id=?');
  let changed=0,removed=0;
  for(const [id,record] of next){
   if(!previous.has(id)||!equalStorageValue(previous.get(id),record)){
    // V8 serialization is only a local proof for typed arrays in records.
    // The portable interchange format must not depend on this encoding.
    put.run(id,serialize(record));changed++;
   }
  }
  for(const id of previous.keys())if(!next.has(id)){drop.run(id);removed++;}
  conn.prepare('UPDATE state SET revision=revision+1 WHERE id=1').run();
  if(failBeforeCommit)throw Error('injected failure');
  conn.exec('COMMIT');
  return {changed,removed,revision:expected+1};
 }catch(error){conn.exec('ROLLBACK');throw error;}
}
const fixture={version:4,name:'SQLite proof (synthetic)',activeMapId:'forest',maps:[
 {id:'forest',name:'Forêt',width:512,height:512,terrainGenerator:{version:5,seed:12345,treeMode:'blocks'},
 objects:[{id:'hero',type:'hero',x:3,y:7,z:1,hp:12},{id:'tree',type:'tree',x:4,y:7,z:1,naturalTreeSite:'test-site'}],
 blocks:{},blockHeights:{},blockGroups:{},ground:{},terrain:{},floor:{},naturalForest:{'test-site':{removed:true}}},
 {id:'village',name:'Village',width:64,height:64,objects:[{id:'npc',type:'npc',x:2,y:4,z:0}],blocks:{'2,2':{'0':'stone'}},blockHeights:{}}
]};
// Multiple sectors, full blocks, adjacent half blocks, negative vertical coordinate.
for(let x=0;x<64;x++)for(let y=0;y<64;y++){
 fixture.maps[0].blocks[x+','+y]={'-1':'stone','0':'grass','1':'wood','1.5':'treeleaves'};
 fixture.maps[0].blockHeights[x+','+y+',1']=.5;
 fixture.maps[0].blockHeights[x+','+y+',1.5']=.5;
}
try{
 const originalRecords=partition(fixture);
 const packed=[...originalRecords.values()].find(r=>r.field==='voxelChunks');
 assert(packed&&packed.value.refs instanceof Uint16Array,'real Brume voxel packing is required');
 db=open(paths[0]);
 const started=performance.now(),first=save(db,fixture,0),initialMs=performance.now()-started;
 assert.equal(first.changed,originalRecords.size);assert.equal(first.removed,0);
 db.close();db=open(paths[0]);
 assert.deepEqual(load(db),fixture,'file persistence after closing connection');
 assert.equal(revision(db),1);
 assert([...loadRecords(db).values()].some(r=>r.field==='voxelChunks'&&r.value.refs instanceof Uint16Array));
 console.log('PASS: real Brume partition/assemble, packed voxels and half blocks, two maps, persisted and reopened.');
 const edited=structuredClone(fixture);
 edited.maps[0].objects[0].hp=8;
 delete edited.maps[0].objects[1];
 edited.maps[0].objects=edited.maps[0].objects.filter(Boolean);
 delete edited.maps[0].blocks['0,0']['1.5'];delete edited.maps[0].blockHeights['0,0,1.5'];
 const t=performance.now(),delta=save(db,edited,1),deltaMs=performance.now()-t;
 assert(delta.changed>0&&delta.changed<first.changed,'unchanged records should not be written');
 assert.equal(delta.removed,1);
 assert.deepEqual(load(db),edited);
 assert.throws(()=>save(db,fixture,1),/revision conflict/);
 assert.throws(()=>save(db,fixture,2,{failBeforeCommit:true}),/injected failure/);
 assert.equal(revision(db),2);assert.deepEqual(load(db),edited);
 db.close();db=open(paths[0]);assert.deepEqual(load(db),edited);
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 console.log('PASS: incremental writes/deletes, stale revision rejection and rollback, integrity after reopen.');
 // An independent file and portable JSON fixture, not a copy of the SQLite DB.
 const exported=JSON.stringify(load(db));target=open(paths[1]);
 save(target,JSON.parse(exported),0);target.close();target=open(paths[1]);
 assert.deepEqual(load(target),edited);
 assert.equal(target.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 console.log('PASS: portable synthetic campaign JSON transferred to a separate SQLite database and reopened.');
 db.exec('PRAGMA wal_checkpoint(TRUNCATE)');target.exec('PRAGMA wal_checkpoint(TRUNCATE)');
 console.log(JSON.stringify({fixture:'synthetic, 4096 voxel columns, 2 maps',node:process.version,initialRecords:first.changed,changedRecords:delta.changed,deletedRecords:delta.removed,dbBytes:statSync(paths[0]).size,jsonBytes:Buffer.byteLength(exported),initialMs:+initialMs.toFixed(2),deltaMs:+deltaMs.toFixed(2)}));
 console.log('PASS: SQLite feasibility only; no real user data, network API, images or FPS benchmark.');
}finally{
 try{target?.close();}finally{try{db?.close();}finally{rmSync(dir,{recursive:true,force:true});}}
}
