import {createServer} from 'node:http';
import {createReadStream,readFileSync,writeFileSync,mkdirSync,statSync,realpathSync,existsSync} from 'node:fs';
import {resolve,join,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {createSQLiteStorage,StorageError} from './storage.mjs';
import {createProjectService} from './projects.mjs';
import {createPlayService} from './play-sessions.mjs';
import {createTerrainChunkService} from './terrain-cache-service.mjs';
import {CHUNK_CACHE_FORMAT,CHUNK_REQUEST_MAX,validateChunkRequest} from '../dist/chunk-cache-protocol.mjs';
import {PLAY_HOST_POLL_MS} from '../dist/play-protocol.mjs';
import {assertSafeJSON,MAX_CAMPAIGN_BYTES} from '../dist/campaign-transfer.mjs';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav','.woff2':'font/woff2'};
function json(res,status,body){if(res.destroyed)return;res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body));}
function authenticate(req,token){
 const expected=Buffer.from('Bearer '+token),actual=Buffer.from(req.headers.authorization||'');
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))throw new StorageError(401,'Clé d’accès serveur incorrecte');
 if(req.headers['sec-fetch-site']==='cross-site')throw new StorageError(403,'Origine interdite');
 if(req.headers.origin){let origin;try{origin=new URL(req.headers.origin);}catch{throw new StorageError(403,'Origine interdite');}if(origin.host!==req.headers.host||!['http:','https:'].includes(origin.protocol))throw new StorageError(403,'Origine interdite');}
}
async function body(req,maxBytes=MAX_CAMPAIGN_BYTES){
 const sizeError=()=>new StorageError(413,maxBytes===MAX_CAMPAIGN_BYTES?'Requête supérieure à 128 Mio':'Requête chunk trop grande');
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw new StorageError(415,'JSON requis');
 if(Number(req.headers['content-length'])>maxBytes)throw sizeError();
 let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>maxBytes)throw sizeError();chunks.push(chunk);}
 return assertSafeJSON(JSON.parse(Buffer.concat(chunks).toString('utf8')));
}
// Deliberately weak test code, permitted only in an explicitly selected,
// loopback-only demo instance with its own data directory.
export function createBrumeServer({directory,token,dist=root,demoAdmin=false}){
 if(demoAdmin?token!=='admin':typeof token!=='string'||token.length<24)throw Error(demoAdmin?'Code de démonstration invalide':'Clé serveur de 24 caractères minimum');
 const store=createSQLiteStorage(directory),projects=createProjectService(directory),play=createPlayService(directory,projects),terrain=createTerrainChunkService(directory),publicRoot=realpathSync(dist);
 const server=createServer({requestTimeout:120000,headersTimeout:30000,maxHeaderSize:16384},async(req,res)=>{
  try{
   if(demoAdmin&&(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host||'')||Object.keys(req.headers).some(k=>k==='forwarded'||k.startsWith('x-forwarded-'))))throw new StorageError(403,'Mode admin de test réservé au localhost, sans proxy');
   const url=new URL(req.url,'http://localhost'),path=url.pathname,method=req.method;
   async function storageRoute(route,getStore,allowImport,scope){
    if(route==='terrain-chunk'&&method==='POST'){
     getStore(); // same project authorization as all existing storage routes
     if(req.headers['x-brume-chunk-format']!==String(CHUNK_CACHE_FORMAT))throw new StorageError(400,'Format chunk incompatible');
     const input=validateChunkRequest(await body(req,CHUNK_REQUEST_MAX));getStore();
     const {bytes,hit}=await terrain.compute(scope,input);getStore();if(res.destroyed)return;
     res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':bytes.byteLength,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Brume-Chunk-Cache':hit?'hit':'miss'});return res.end(bytes);
    }
    if(route==='world'&&method==='GET')return json(res,200,getStore().load());
    if(route==='world'&&method==='PUT'){const input=await body(req);return json(res,200,getStore().save(input));}
    if(route==='camera'&&method==='PATCH'){const input=await body(req);return json(res,200,getStore().camera(input));}
    if(route==='forest'&&method==='PATCH'){const input=await body(req);return json(res,200,getStore().forest(input));}
    if(route==='import'&&method==='POST'&&allowImport){const input=await body(req);return json(res,200,await getStore().importCampaign(input.bundle,input.expected));}
    if(route.startsWith('image/')){const id=decodeURIComponent(route.slice(6));if(method==='GET')return json(res,200,{data:getStore().getImage(id)});if(method==='PUT'){const input=await body(req);return json(res,200,getStore().saveImage(id,input.data));}}
    return json(res,404,{error:'Route inconnue'});
   }
   if(path.startsWith('/api/storage/')){authenticate(req,token);return await storageRoute(path.slice('/api/storage/'.length),()=>store,true,'legacy');}
   if(path.startsWith('/api/guest/')){
    const action=path.slice('/api/guest/'.length),auth=req.headers.authorization||'',guestToken=auth.startsWith('Bearer ')?auth.slice(7):'';
    authenticate(req,guestToken);
    if((action==='state'||action==='action')&&method==='POST')return json(res,200,play.guest(guestToken,action,await body(req)));
    if(action.startsWith('image/')&&method==='GET')return json(res,200,play.guest(guestToken,action,null));
    return json(res,404,{error:'Route joueur inconnue'});
   }
   if(path.startsWith('/api/projects/')){
    const route=path.slice('/api/projects/'.length);
    if(route==='login'&&method==='POST'){authenticate(req,token);const input=await body(req);return json(res,200,projects.login(input.profile,input.password));}
    const session=()=>{const s=projects.session(req.headers.authorization);authenticate(req,s.token);return s;};
    const s=session();
    if(route==='logout'&&method==='POST')return json(res,200,projects.logout(s.token));
    if(route==='list'&&method==='GET')return json(res,200,projects.list(s.profile));
    if(route==='create'&&method==='POST'){const input=await body(req);return json(res,201,await projects.create(session().profile,input.name,input.bundle));}
    const [id,action,...rest]=route.split('/');
    if(!action&&method==='GET')return json(res,200,projects.get(s.profile,id));
    if(action==='share'&&!rest.length&&method==='POST'){const input=await body(req);return json(res,200,projects.share(session().profile,id,input.target,input.enabled));}
    if(action==='play'&&rest.length===1&&method==='POST'){const input=await body(req);if(rest[0]==='sync'&&input.paced===true)await play.waitForSync(id,input,s.token,PLAY_HOST_POLL_MS);const current=session();return json(res,200,play.manage(current.profile,id,rest[0],input,current.token));}
    if(action==='storage')return await storageRoute(rest.join('/'),()=>projects.storage(session().profile,id),false,'project:'+id);
    return json(res,404,{error:'Route inconnue'});
   }
   if(!['GET','HEAD'].includes(method))return json(res,405,{error:'Méthode interdite'});
   if(path==='/'){res.writeHead(302,{Location:'/dist/projects.html'});return res.end();}if(path==='/dist'){res.writeHead(302,{Location:'/dist/'});return res.end();}
   if(!path.startsWith('/dist/'))return json(res,404,{error:'Ressource inconnue'});
   const relative=decodeURIComponent(path.slice(6))||'index.html',file=resolve(publicRoot,relative);
   if(!file.startsWith(publicRoot+sep)||!existsSync(file)||!statSync(file).isFile()||!realpathSync(file).startsWith(publicRoot+sep))return json(res,404,{error:'Ressource inconnue'});
   res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-cache');res.setHeader('Referrer-Policy','no-referrer');
   if(file===join(publicRoot,'index.html')||file===join(publicRoot,'projects.html')||file===join(publicRoot,'jouer.html')){const html=readFileSync(file,'utf8').replace('</head>','<meta name="brume-storage" content="server">'+(demoAdmin?'<meta name="brume-demo-admin" content="true">':'')+'</head>');res.setHeader('Cache-Control','no-store');return res.end(method==='HEAD'?undefined:html);}
   if(method==='HEAD')return res.end();
   const stream=createReadStream(file);stream.on('error',()=>res.destroy());stream.pipe(res);
  }catch(error){const status=error.status||((error instanceof SyntaxError||error.message&&/invalide|interdite|inconnu|complexe|manquante|nécessaire|absente|prise en charge|trop grande/i.test(error.message))?400:500);if(status===500)console.error('Stockage Brume :',error.message);if(!res.headersSent)json(res,status,{error:status===500?'Erreur de stockage serveur':error.message});else res.destroy();}
 });
 server.on('close',()=>{terrain.close();play.close();projects.close();store.close();});
 return server;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const demoAdmin=process.argv.includes('--demo-admin');
 // Do not honor the production data directory or token in test mode.
 const directory=demoAdmin?resolve('data','demo-admin'):resolve(process.env.BRUME_DATA_DIR||'data'),host=demoAdmin?'127.0.0.1':process.env.BRUME_HOST||'127.0.0.1',port=Number(process.env.PORT||(demoAdmin?8081:8080));
 if(!Number.isInteger(port)||port<0||port>65535){console.error('Brume : PORT doit être un entier entre 0 et 65535.');process.exit(1);}
 if(demoAdmin&&process.env.BRUME_HOST&&!['127.0.0.1','localhost','::1'].includes(process.env.BRUME_HOST))throw Error('Le mode admin de test ne peut pas être exposé au réseau.');
 mkdirSync(directory,{recursive:true,mode:0o700});
 const tokenPath=join(directory,'access-token');let token=demoAdmin?'admin':process.env.BRUME_TOKEN;
 if(!token){try{writeFileSync(tokenPath,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600,flush:true});}catch(error){if(error.code!=='EEXIST')throw error;}token=readFileSync(tokenPath,'utf8').trim();}
 const server=createBrumeServer({directory,token,demoAdmin});
 // Handle the real bind failure, not a racy preflight port probe. A busy
 // port can belong to another Brume instance or an unrelated service.
 server.once('error',error=>{
  const address=host.includes(':')?'['+host+']':host;
  if(error.code==='EADDRINUSE'){
   console.error('Brume : adresse '+address+':'+port+' déjà utilisée (EADDRINUSE).');
   console.error('Un serveur peut être déjà actif. Vérifiez http://'+address+':'+port+'/ et arrêtez uniquement le processus identifié si nécessaire.');
   console.error('Windows (PowerShell) : Get-NetTCPConnection -LocalPort '+port+' -State Listen | Select-Object LocalAddress,OwningProcess');
   console.error('Si le port appartient à un autre service, choisissez un port libre avec PORT (par exemple 8082). Ne lancez pas deux instances sur le même dossier de données.');
  }else if(error.code==='EACCES'){
   console.error('Brume : accès refusé à '+address+':'+port+' (EACCES). Choisissez un port autorisé avec PORT.');
  }else{
   console.error('Brume : démarrage HTTP impossible ('+(error.code||'erreur')+') : '+error.message);
  }
  process.exitCode=1;
  server.close();
 });
 server.listen(port,host,()=>console.log('Brume SQLite'+(demoAdmin?' [DÉMO ADMIN LOCALE]':'')+' : http://'+host+':'+server.address().port+' ; clé : '+(demoAdmin?'admin (test uniquement)':process.env.BRUME_TOKEN?'variable BRUME_TOKEN':tokenPath)+' ; données : '+directory));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));
}
