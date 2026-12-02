import {resolve} from 'node:path';

export function parseInitArgs(args,{root=process.cwd(),env=process.env}={}){
 const known=new Set(['--local','--external','--demo','--offline']);
 if(args.some(a=>!known.has(a))||new Set(args).size!==args.length||args.includes('--local')&&args.includes('--external'))throw Error('Options invalides. Utilisez --help.');
 const demo=args.includes('--demo'),external=args.includes('--external');
 if(demo&&external)throw Error('La demo PostgreSQL utilise uniquement un cluster local isole.');
 return {demo,mode:external?'postgres-external':'postgres-local',directory:demo?resolve(root,'data','demo-admin','postgresql'):resolve(root,env.BRUME_DATA_DIR||'data','postgresql'),connectionString:external?env.DATABASE_URL:undefined,allowInstall:!args.includes('--offline')};
}

// One connection, one temporary table; no permanent objects or campaign data.
// Closing this connection also discards a transaction left open by an error.
export async function verifyPostgres(pool,{log=()=>{}}={}){
 log('  > Ouverture de la connexion de verification');
 const client=await pool.connect();
 try{
  const version=(await client.query('SHOW server_version')).rows[0]?.server_version;
  if(!version)throw Error('Version PostgreSQL non recue.');
  log('  > Creation de la table temporaire, ecriture et COMMIT');
  await client.query('BEGIN');
  await client.query('CREATE TEMP TABLE brume_init_probe (value text NOT NULL) ON COMMIT PRESERVE ROWS');
  await client.query('INSERT INTO pg_temp.brume_init_probe(value) VALUES ($1)',['brume-ok']);
  await client.query('COMMIT');
  const read=async()=> (await client.query('SELECT value FROM pg_temp.brume_init_probe')).rows;
  const check=rows=>{if(rows.length!==1||rows[0].value!=='brume-ok')throw Error('Verification de transaction PostgreSQL incorrecte.');};
  check(await read());
  log('  OK - ecriture et lecture apres COMMIT');
  log('  > Modification temporaire et ROLLBACK');
  await client.query('BEGIN');
  await client.query('UPDATE pg_temp.brume_init_probe SET value=$1',['rollback']);
  await client.query('ROLLBACK');
  check(await read());
  log('  OK - ROLLBACK verifie');
  return version;
 }finally{client.release(true);}
}

export async function runInitialization(options,{start,verify=verifyPostgres,log=console.log}){
 async function attempt(config){
  let runtime,failed=false;
  try{
   runtime=await start(config);
   log('OK - connexion PostgreSQL');
   log('[4/5] Verification des transactions SQL...');
   const version=await verify(runtime.pool,{log});
   log('OK - lecture, ecriture, COMMIT et ROLLBACK (PostgreSQL '+version+')');
   return {version,reusedExisting:runtime.reusedExisting===true};
  }catch(error){failed=true;throw error;}
  finally{
   if(runtime)try{log('[5/5] Fermeture de la connexion et nettoyage...');await runtime.close();log('OK - connexion fermee'+(runtime.reusedExisting?' ; instance deja active conservee':config.mode==='postgres-local'?' et instance locale arretee':''));}
   catch(error){if(failed)throw Error('Verification echouee et fermeture PostgreSQL impossible. Consultez le journal local.');throw error;}
  }
 }
 const first=await attempt(options);
 if(options.demo){
  if(first.reusedExisting){
   log('INFO - redemarrage non teste : cluster de demo deja actif, conserve par securite.');
  }else{
   log('Verification du redemarrage du cluster de demo...');
   const second=await attempt({...options,allowInstall:false});
   if(second.reusedExisting)log('INFO - redemarrage non confirme : instance demarree par un autre processus.');
   else log('OK - redemarrage du cluster existant sans reinstallation');
  }
 }
 return first.version;
}
