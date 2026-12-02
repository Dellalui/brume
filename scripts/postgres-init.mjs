import {startPostgres} from '../server/postgres-runtime.mjs';
import {parseInitArgs,runInitialization} from '../server/postgres-check.mjs';
import {fileURLToPath} from 'node:url';
const args=process.argv.slice(2);
const root=fileURLToPath(new URL('../',import.meta.url));
if(args.includes('--help')||args.includes('-h')){
 console.log('Usage: node scripts/postgres-init.mjs [--local|--external] [--demo] [--offline]');
 console.log('Par defaut: PostgreSQL local. --demo isole et redemarre le cluster de test. --external utilise DATABASE_URL.');
}else try{
 if(Number(process.versions.node.split('.')[0])<24)throw Error('Node.js 24 LTS minimum est requis.');
 const options=parseInitArgs(args,{root});
 console.log('Initialisation PostgreSQL '+(options.demo?'DEMO (isolee)':options.mode==='postgres-local'?'locale':'externe'));
 await runInitialization(options,{start:startPostgres});
 console.log('SUCCES - Initialisation et verification PostgreSQL terminees.');
 console.log('Les campagnes Brume restent dans SQLite.');
}catch(error){console.error('ECHEC - Initialisation PostgreSQL : '+error.message);process.exitCode=1;}
