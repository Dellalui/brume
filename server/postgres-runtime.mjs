// Optional native PostgreSQL runtime. No changes to the SQLite path.
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {createServer as createTCPServer} from 'node:net';
import {randomBytes} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {attachActiveCluster,verifyLocalIdentity} from './postgres-local.mjs';

const PG_VERSION='8.23.1', BIN_VERSION='18.7.0-beta.19', MAJOR='18';
export function binaryPackage(platform=process.platform,arch=process.arch){
 const os=platform==='win32'?'windows':platform;
 if(!({windows:['x64'],linux:['x64','arm64','arm','ia32','ppc64'],darwin:['x64','arm64']}[os]||[]).includes(arch))
  throw Error('PostgreSQL local non disponible sur cette plateforme. Utilisez le mode externe.');
 return '@embedded-postgres/'+os+'-'+arch;
}
export function externalConnection(value){
 let url;try{url=new URL(value);}catch{throw Error('DATABASE_URL PostgreSQL requise et invalide ou absente.');}
 if(!['postgres:','postgresql:'].includes(url.protocol)||!url.hostname||url.pathname.length<2||url.hash)
  throw Error('DATABASE_URL PostgreSQL invalide (hote et base requis).');
 // A remote connection verifies the certificate by default. Explicit provider
 // SSL options remain under the administrator's control.
 if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname)&&!url.searchParams.has('sslmode')&&!url.searchParams.has('ssl'))
  url.searchParams.set('sslmode','verify-full');
 return url.toString();
}
function childEnv(){
 const env={...process.env};for(const k of Object.keys(env))if(/^(DATABASE_URL|BRUME_DATABASE_URL|BRUME_TOKEN|PGPASSWORD|PGPASSFILE)$/i.test(k))delete env[k];
 return env;
}
export function run(command,args,{accept=[0],cwd,label,heartbeatMs=5000,stdout=process.stdout,stderr=process.stderr,log=console.log}={}){
 return new Promise((ok,fail)=>{
  const child=spawn(command,args,{cwd,windowsHide:true,env:childEnv(),stdio:['ignore','pipe','pipe']});let output='';
  const start=Date.now();
  const elapsed=()=>Math.floor((Date.now()-start)/1000)+' s';
  let timer;
  if(label){
   log('  > '+label);
   timer=setInterval(()=>log('  ... '+label+' en cours ('+elapsed()+')'),heartbeatMs);
  }
  const append=(d,stream)=>{output=(output+d.toString()).slice(-16000);if(label)stream.write(d);};
  child.stdout.on('data',d=>append(d,stdout));child.stderr.on('data',d=>append(d,stderr));
  child.once('error',error=>{clearInterval(timer);fail(error);});
  child.once('close',code=>{
   clearInterval(timer);
   if(accept.includes(code)){if(label)log('  OK - '+label+' ('+elapsed()+')');ok({code,output});}
   else fail(Error((label||'Commande PostgreSQL/runtime')+' : echec (code '+code+').'+(label?' Voir les messages ci-dessus.':' '+output.trim())));
  });
 });
}
function npmCommand(args){
 if(process.platform!=='win32')return ['npm',args];
 const cli=join(dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
 if(!existsSync(cli))throw Error('npm introuvable a cote de Node.js. Installez Node.js LTS avec npm.');
 return [process.execPath,[cli,...args]];
}
async function packages(directory,mode,allowInstall){
 const runtime=join(directory,'runtime'),required={'pg':PG_VERSION};
 if(mode==='postgres-local')required[binaryPackage()]=BIN_VERSION;
 mkdirSync(runtime,{recursive:true,mode:0o700});
 const manifest=join(runtime,'package.json');
 if(!existsSync(manifest))writeFileSync(manifest,JSON.stringify({name:'brume-postgresql-runtime',private:true}),{flag:'wx',mode:0o600});
 const present=()=>Object.entries(required).every(([name,version])=>{
  try{return JSON.parse(readFileSync(join(runtime,'node_modules',name,'package.json'),'utf8')).version===version;}catch{return false;}
 });
 console.log('[1/5] Verification des dependances PostgreSQL...');
 if(!present()){
  if(!allowInstall)throw Error('Runtime PostgreSQL absent. Relancez une fois sans --offline.');
  console.log('Dependances manquantes : '+Object.entries(required).map(([name,v])=>name+'@'+v).join(', '));
  console.log('Telechargement npm : les messages reseau et les scripts d installation sont affiches.');
  const [cmd,args]=npmCommand(['install','--prefix',runtime,'--save-exact','--no-audit','--no-fund','--omit=dev','--loglevel=http','--foreground-scripts','--progress=true',...Object.entries(required).map(([name,v])=>name+'@'+v)]);
  await run(cmd,args,{label:'Telechargement et installation npm'});
  if(!present())throw Error('Installation PostgreSQL incomplete.');
 }else console.log('  OK - dependances deja installees (aucun telechargement).');
 console.log('  Chargement du client SQL'+(mode==='postgres-local'?' et des binaires natifs':'')+'...');
 const require=createRequire(manifest);
 const load=name=>import(pathToFileURL(require.resolve(name)).href);
 return {pg:await load('pg'),binaries:mode==='postgres-local'?await load(binaryPackage()):null};
}
async function freePort(){
 const server=createTCPServer();
 return new Promise((ok,fail)=>{
  server.once('error',fail);server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(error=>error?fail(error):ok(port));});
 });
}
function localPassword(directory,cluster){
 const file=join(directory,'cluster-password');
 if(!existsSync(file)){
  if(existsSync(join(cluster,'PG_VERSION')))throw Error('Mot de passe du cluster PostgreSQL absent. Restaurez-le; aucune reinitialisation automatique.');
  writeFileSync(file,randomBytes(32).toString('hex')+'\n',{flag:'wx',mode:0o600,flush:true});
 }
 const password=readFileSync(file,'utf8').trim();
 if(!/^[a-f0-9]{64}$/.test(password))throw Error('Mot de passe local PostgreSQL invalide.');
 return {file,password};
}
async function localCluster(directory,bins){
 const cluster=join(directory,'cluster'),version=join(cluster,'PG_VERSION'),log=join(directory,'postgres.log');
 console.log('[2/5] Verification du cluster local...');
 const {file,password}=localPassword(directory,cluster);
 if(!existsSync(version)){
  if(existsSync(cluster)&&readdirSync(cluster).length)throw Error('Cluster PostgreSQL incomplet. Sauvegardez le dossier avant toute reparation.');
  await run(bins.initdb,['-D',cluster,'--username=brume','--pwfile='+file,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'],{label:'Creation du cluster PostgreSQL (initdb)'});
 }else if(readFileSync(version,'utf8').trim()!==MAJOR)throw Error('Version majeure du cluster PostgreSQL incompatible. Migration explicite requise.');
 else console.log('  OK - cluster existant, conserve sans reinitialisation.');
 const status=await run(bins.pg_ctl,['-D',cluster,'status'],{accept:[0,3]});
 if(status.code===0){
  const existing=attachActiveCluster(cluster,password);
  console.log('  OK - cluster deja actif (PID '+existing.pid+', port '+existing.config.port+').');
  console.log('  Reutilisation sans reinitialisation ni arret du processus existant.');
  return existing;
 }
 const port=await freePort();
 // pg_ctl performs a real graceful fast shutdown, including on Windows.
 // Never bind a local cluster on all interfaces.
 const options='-h 127.0.0.1 -p '+port+(process.platform==='win32'?'':' -c unix_socket_directories=');
 console.log('  Demarrage sur 127.0.0.1:'+port+' (journal : '+log+')');
 await run(bins.pg_ctl,['-D',cluster,'-l',log,'-o',options,'-w','-t','60','start'],{label:'Demarrage de PostgreSQL'});
 return {cluster,reusedExisting:false,config:{host:'127.0.0.1',port,user:'brume',password,database:'postgres',ssl:false},
  stop:async()=>{await run(bins.pg_ctl,['-D',cluster,'-m','fast','-w','-t','60','stop'],{label:'Arret de PostgreSQL'});const stopped=await run(bins.pg_ctl,['-D',cluster,'status'],{accept:[0,3]});if(stopped.code!==3)throw Error('Le cluster PostgreSQL est encore actif.');}};
}
export async function startPostgres({mode,directory,connectionString,allowInstall=true}){
 if(!['postgres-local','postgres-external'].includes(mode))throw Error('Mode PostgreSQL inconnu.');
 const base=resolve(directory),local=mode==='postgres-local';
 if(local&&typeof process.getuid==='function'&&process.getuid()===0)throw Error('PostgreSQL local doit tourner avec un utilisateur non-root.');
 const external=local?null:externalConnection(connectionString);
 mkdirSync(base,{recursive:true,mode:0o700});
 const {pg,binaries}=await packages(base,mode,allowInstall);
 const Pool=pg.Pool||pg.default?.Pool;
 let instance=null,pool=null,closed=false;
 async function close(){
  if(closed)return;closed=true;
  try{if(pool)await pool.end();}finally{if(instance)await instance.stop();}
 }
 try{
  if(local)instance=await localCluster(base,binaries);
  else console.log('[2/5] Mode externe : aucun cluster local a demarrer.');
  console.log('[3/5] Connexion au serveur SQL...');
  pool=new Pool({...(local?instance.config:{connectionString:external}),max:4,connectionTimeoutMillis:5000,query_timeout:15000,idleTimeoutMillis:30000,application_name:'Brume'});
  pool.on('error',()=>console.error('Brume : connexion PostgreSQL inactive interrompue.'));
  try{await pool.query('SELECT 1');}catch{throw Error('Connexion PostgreSQL impossible. Verifiez serveur, identifiants, base et TLS.');}
  if(instance){
   await verifyLocalIdentity(pool,instance);
   console.log('  OK - identite du cluster local confirmee.');
  }
  return {pool,close,reusedExisting:instance?.reusedExisting===true};
 }catch(error){try{await close();}catch{console.error('Brume : arret PostgreSQL a verifier.');}throw error;}
}
