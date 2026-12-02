import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {parseInitArgs,verifyPostgres,runInitialization} from '../server/postgres-check.mjs';
const root=resolve('fixture'),env={BRUME_DATA_DIR:'production',DATABASE_URL:'postgresql://secret@example.com/db'};
const config=args=>parseInitArgs(args,{root,env});
assert.equal(config([]).mode,'postgres-local');
assert.equal(config([]).directory,resolve(root,'production','postgresql'));
assert.equal(config(['--external']).connectionString,env.DATABASE_URL);
assert.equal(config(['--demo']).directory,resolve(root,'data','demo-admin','postgresql'));
assert.equal(config(['--demo']).connectionString,undefined);
assert.equal(config(['--demo','--offline']).allowInstall,false);
assert.throws(()=>config(['--demo','--external']),/isole/);
assert.throws(()=>config(['--external','--local']),/invalides/);
assert.throws(()=>config(['--demo','--demo']),/invalides/);
assert.throws(()=>config(['--unknown']),/invalides/);
function mockPool({failure=false,badRollback=false}={}){
 const calls=[];let value,previous,released=false;
 const pool={async connect(){return {async query(sql,params){
  calls.push(sql);
  if(failure&&sql.startsWith('INSERT'))throw Error('write failed');
  if(sql==='SHOW server_version')return {rows:[{server_version:'18.7'}]};
  if(sql==='BEGIN')previous=value;
  if(sql.startsWith('INSERT')||sql.startsWith('UPDATE'))value=params[0];
  if(sql==='ROLLBACK'&&!badRollback)value=previous;
  return {rows:[{value}]};
 },release(destroy){assert.equal(destroy,true);released=true;}};}};
 return {pool,calls,released:()=>released};
}
const good=mockPool();assert.equal(await verifyPostgres(good.pool),'18.7');assert(good.released());
assert.deepEqual(good.calls,['SHOW server_version','BEGIN','CREATE TEMP TABLE brume_init_probe (value text NOT NULL) ON COMMIT PRESERVE ROWS','INSERT INTO pg_temp.brume_init_probe(value) VALUES ($1)','COMMIT','SELECT value FROM pg_temp.brume_init_probe','BEGIN','UPDATE pg_temp.brume_init_probe SET value=$1','ROLLBACK','SELECT value FROM pg_temp.brume_init_probe']);
for(const opts of [{failure:true},{badRollback:true}]){const bad=mockPool(opts);await assert.rejects(verifyPostgres(bad.pool));assert(bad.released());}
let starts=[],closes=0;const deps={start:async options=>{starts.push(options);return {pool:mockPool().pool,close:async()=>{closes++;}};},log:()=>{}};
assert.equal(await runInitialization(config(['--demo']),deps),'18.7');assert.equal(starts.length,2);assert.equal(closes,2);assert.equal(starts[1].allowInstall,false);assert.equal(starts[0].directory,starts[1].directory);
starts=[];closes=0;await assert.rejects(runInitialization(config(['--demo']),{...deps,verify:async()=>{throw Error('test failed');}}),/test failed/);assert.equal(starts.length,1);assert.equal(closes,1);
await assert.rejects(runInitialization(config([]),{...deps,start:async()=>({pool:mockPool().pool,close:async()=>{throw Error('stop failed');}})}),/stop failed/);
console.log('Initialisation PostgreSQL : options, transactions, redemarrage et erreurs OK (simulation)');
