import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {attachActiveCluster,readActiveCluster,verifyLocalIdentity} from '../server/postgres-local.mjs';
import {runInitialization} from '../server/postgres-check.mjs';
const root=mkdtempSync(join(tmpdir(),'brume-pg-reuse-'));
try{
 const cluster=join(root,'cluster'),other=join(root,'other');
 mkdirSync(cluster);mkdirSync(other);
 const pidFile=join(cluster,'postmaster.pid'),write=(dir=cluster,port='49152',pid='1234')=>writeFileSync(pidFile,[pid,dir,'1700000000',port,'','127.0.0.1','','ready'].join('\r\n'));
 write();
 assert.deepEqual(readActiveCluster(cluster),{pid:1234,port:49152});
 const existing=attachActiveCluster(cluster,'test-password');
 assert.equal(existing.reusedExisting,true);assert.equal(existing.config.host,'127.0.0.1');assert.equal(existing.config.port,49152);
 await existing.stop();assert.deepEqual(readActiveCluster(cluster),{pid:1234,port:49152});
 const pool=(directory,port)=>({async query(){return {rows:[{directory,port}]};}});
 await verifyLocalIdentity(pool(cluster,'49152'),existing);
 await assert.rejects(verifyLocalIdentity(pool(other,'49152'),existing),/correspond pas/);
 await assert.rejects(verifyLocalIdentity(pool(cluster,'49153'),existing),/correspond pas/);
 for(const args of [[other], [cluster,'65536'],[cluster,'0'],[cluster,'49152','-1'],[cluster,'abc']]){
  write(...args);assert.throws(()=>readActiveCluster(cluster),/invalide/);
 }
 rmSync(pidFile);assert.throws(()=>readActiveCluster(cluster),/illisible/);
 const messages=[];let starts=0,closes=0;
 const options={demo:true,mode:'postgres-local'};
 const version=await runInitialization(options,{start:async()=>{starts++;return {reusedExisting:true,pool:{},close:async()=>{closes++;}};},verify:async()=> '18.7',log:s=>messages.push(s)});
 assert.equal(version,'18.7');assert.equal(starts,1);assert.equal(closes,1);
 assert(messages.some(s=>s.includes('instance deja active conservee')));
 assert(messages.some(s=>s.includes('redemarrage non teste')));
 assert(!messages.some(s=>s.includes('instance locale arretee')));
 assert(!messages.some(s=>s.startsWith('OK - redemarrage')));
 console.log('PostgreSQL : reprise du cluster actif, identite et absence de redemarrage force OK (simulation)');
}finally{rmSync(root,{recursive:true,force:true});}
