// An existing postmaster belongs to its original owner. Attach only to the
// exact Brume data directory, never to an arbitrary local PostgreSQL service.
import {readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';

export function sameClusterDirectory(a,b){
 if(typeof a!=='string'||typeof b!=='string'||!isAbsolute(a)||!isAbsolute(b))return false;
 try{
  const left=realpathSync(a),right=realpathSync(b);
  return process.platform==='win32'?left.toLowerCase()===right.toLowerCase():left===right;
 }catch{return false;}
}
export function readActiveCluster(cluster){
 let lines;
 try{lines=readFileSync(join(cluster,'postmaster.pid'),'utf8').split(/\r?\n/);}
 catch{throw Error('Cluster actif mais postmaster.pid illisible. Consultez postgres.log.');}
 // PostgreSQL postmaster.pid: PID, data directory, start timestamp, port.
 const pid=Number(lines[0]),port=Number(lines[3]);
 if(!/^[1-9]\d*$/.test(lines[0]||'')||!Number.isSafeInteger(pid)||!sameClusterDirectory(lines[1],cluster)||
    !/^[1-9]\d*$/.test(lines[3]||'')||!Number.isInteger(port)||port>65535)
  throw Error('Identite ou port du cluster PostgreSQL actif invalide. Aucun arret automatique.');
 return {pid,port};
}
export function attachActiveCluster(cluster,password){
 const {pid,port}=readActiveCluster(cluster);
 return {cluster,reusedExisting:true,pid,config:{host:'127.0.0.1',port,user:'brume',password,database:'postgres',ssl:false},
  async stop(){/* This invocation does not own the postmaster. */}};
}
export async function verifyLocalIdentity(pool,instance){
 const row=(await pool.query("SELECT current_setting('data_directory') AS directory, current_setting('port') AS port")).rows[0];
 if(!row||!sameClusterDirectory(row.directory,instance.cluster)||Number(row.port)!==instance.config.port)
  throw Error('Le serveur SQL ne correspond pas au cluster Brume attendu. Connexion refusee.');
}
