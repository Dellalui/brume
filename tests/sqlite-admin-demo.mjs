import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {request,createServer} from 'node:http';
import {mkdtempSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createBrumeServer} from '../server/index.mjs';
import {createProjectAPI} from '../dist/project-api.mjs';
import {createServerAPI} from '../dist/server-storage-client.mjs';
import {defaultWorld} from '../dist/world.mjs';
import {buildCampaignBundle} from '../dist/campaign-transfer.mjs';

const cwd=mkdtempSync(join(tmpdir(),'brume-admin-demo-')),real=join(cwd,'production'),demo=join(cwd,'data','demo-admin'),entry=fileURLToPath(new URL('../server/index.mjs',import.meta.url));
let child;
async function start(){
 child=spawn(process.execPath,[entry,'--demo-admin'],{cwd,env:{...process.env,PORT:'0',BRUME_HOST:'127.0.0.1',BRUME_TOKEN:'this-production-key-is-not-used',BRUME_DATA_DIR:real},stdio:['ignore','pipe','pipe']});
 return await new Promise((resolve,reject)=>{
  let out='',err='';const timer=setTimeout(()=>reject(Error('Démarrage du serveur : '+out+' '+err)),15000);
  child.stderr.on('data',d=>err+=d);
  child.stdout.on('data',d=>{out+=d;const match=out.match(/http:\/\/127\.0\.0\.1:(\d+)/);if(match){clearTimeout(timer);resolve('http://127.0.0.1:'+match[1]);}});
  child.once('error',e=>{clearTimeout(timer);reject(e);});
  child.once('exit',code=>{clearTimeout(timer);reject(Error('Serveur arrêté : '+code+' '+err));});
 });
}
async function stop(){
 if(!child)return;const p=child;child=null;if(p.exitCode!==null||p.signalCode!==null)return;
 await new Promise(resolve=>{p.once('exit',resolve);p.kill('SIGTERM');});
}
try{
 assert.throws(()=>createBrumeServer({directory:real,token:'admin'}),/24 caractères/);
 assert(!existsSync(real));
 let baseURL=await start();
 const html=await(await fetch(baseURL+'/dist/projects.html')).text();
 assert(html.includes('name="brume-demo-admin" content="true"'));
 const forwarded=await fetch(baseURL+'/api/storage/world',{headers:{Authorization:'Bearer admin','X-Forwarded-For':'203.0.113.1'}});assert.equal(forwarded.status,403);
 // Fetch may normalize Host to the URL authority; use the raw HTTP client.
 const badHostStatus=await new Promise((resolve,reject)=>{const req=request(baseURL+'/api/storage/world',{headers:{Authorization:'Bearer admin',Host:'demo.example.invalid'}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);req.end();});assert.equal(badHostStatus,403);
 const login=createProjectAPI({baseURL});await assert.rejects(login.login('alice','demo','wrong'),/incorrecte/);
 const auth=await login.login('alice','demo','admin'),projects=createProjectAPI({baseURL,token:auth.token});
 const bundle=await buildCampaignBundle(defaultWorld(),()=>null),project=await projects.create('Test admin SQLite',bundle);
 assert(existsSync(join(demo,'projects',project.id,'brume.sqlite')));
 assert(!existsSync(real),'production directory was not opened');
 await stop();
 baseURL=await start();const reopened=await createProjectAPI({baseURL}).login('alice','demo','admin');
 const state=await createServerAPI({baseURL,token:reopened.token,projectId:project.id}).load();
 assert.deepEqual(state.world,bundle.world,'demo SQLite file persists across restart');
 assert(!existsSync(real));
 await stop();
 // Hold a real loopback socket open. The CLI must report the bind error
 // without crashing, changing ports or interfering with its owner.
 const blocker=createServer((req,res)=>res.end('existing service'));
 await new Promise((ok,fail)=>{blocker.once('error',fail);blocker.listen(0,'127.0.0.1',ok);});
 try{
  const port=blocker.address().port;
  const result=spawnSync(process.execPath,[entry,'--demo-admin'],{cwd,env:{...process.env,PORT:String(port),BRUME_HOST:'127.0.0.1',BRUME_DATA_DIR:real},encoding:'utf8',timeout:15000,windowsHide:true});
  assert(!result.error,String(result.error));assert.equal(result.status,1,result.stdout+result.stderr);
  assert.match(result.stderr,/EADDRINUSE/);assert(result.stderr.includes('127.0.0.1:'+port));
  assert.match(result.stderr,/Get-NetTCPConnection/);assert.doesNotMatch(result.stderr,/Unhandled 'error' event|at Server\.setupListenHandle/);
  assert.equal(await(await fetch('http://127.0.0.1:'+port+'/')).text(),'existing service');
  assert(!existsSync(real));
 }finally{await new Promise(ok=>blocker.close(ok));}
 const invalid=spawnSync(process.execPath,[entry,'--demo-admin'],{cwd,env:{...process.env,PORT:'65536',BRUME_HOST:'127.0.0.1'},encoding:'utf8',timeout:15000,windowsHide:true});
 assert(!invalid.error,String(invalid.error));assert.equal(invalid.status,1);assert.match(invalid.stderr,/PORT doit être un entier/);
 console.log('PASS: explicit localhost admin test code, production rejects weak keys, proxy/host rejection, isolated SQLite files and persistence after actual CLI restart.');
}finally{await stop();rmSync(cwd,{recursive:true,force:true});}
