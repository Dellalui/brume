import {startPostgres} from '../server/postgres-runtime.mjs';
import {resolve} from 'node:path';
const args=process.argv.slice(2);
const modes=args.filter(x=>['--local','--external'].includes(x));
if(modes.length!==1||args.some(x=>!['--local','--external','--offline'].includes(x))){
 console.error('Usage: node scripts/postgres-init.mjs --local|--external [--offline]');
 process.exitCode=1;
}else{
 let runtime;
 try{
  runtime=await startPostgres({mode:modes[0]==='--local'?'postgres-local':'postgres-external',directory:resolve(process.env.BRUME_DATA_DIR||'data','postgresql'),connectionString:process.env.DATABASE_URL,allowInstall:!args.includes('--offline')});
  const result=await runtime.pool.query('SHOW server_version');
  console.log('Connexion PostgreSQL valide : '+result.rows[0].server_version);
  console.log('Initialisation uniquement : les campagnes Brume restent dans SQLite.');
 }catch(error){console.error('Initialisation PostgreSQL : '+error.message);process.exitCode=1;}
 finally{if(runtime)try{await runtime.close();}catch{console.error('Arret PostgreSQL a verifier.');process.exitCode=1;}}
}
