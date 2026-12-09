// Shared local launcher: update safely before starting, never during a session.
import {spawn,spawnSync} from 'node:child_process';
import {realpathSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const args=process.argv.slice(2);
const help=()=>console.log([
 'Les Brumes - lancement local',
 'Windows : lancer.cmd [--demo] [--offline]',
 'Linux   : ./lancer.sh [--demo] [--offline]',
 '  --demo     SQLite de test, code admin, localhost:8081',
 '  --offline  ne pas interroger Git, lancer les fichiers presents',
 'Sans option : serveur SQLite normal, localhost:8080, cle forte.',
 'La variable PORT permet de choisir un autre port HTTP libre (ex. 8082).',
 'Arretez le serveur precedent et sauvegardez vos campagnes avant une mise a jour.'
].join('\n'));
function git(argv,{allowFailure=false,quiet=false}={}){
 const result=spawnSync('git',argv,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:120000,env:{...process.env,GIT_TERMINAL_PROMPT:'0'},windowsHide:true});
 if(result.error){if(result.error.code==='ENOENT')throw Error('Git introuvable. Installez Git ou utilisez --offline.');throw Error('Git : '+result.error.message);}
 if(result.status!==0&&!allowFailure)throw Error('Git '+argv[0]+' a echoue : '+(result.stderr||result.stdout||'code '+result.status).trim());
 if(!quiet&&result.stderr&&result.status===0)process.stderr.write(result.stderr);
 return {status:result.status,out:(result.stdout||'').trim()};
}
function assertClean(){
 if(git(['status','--porcelain=v1','--untracked-files=normal']).out)throw Error('Modifications locales detectees. Committez-les ou sauvegardez-les vous-meme avant la mise a jour. --offline permet de lancer sans modifier les sources.');
}
function update(){
 // Git's own relative prefix is empty at its root, independent of drive
 // letters, 8.3 paths, case, or MSYS/native pathname conversions.
 const top=git(['rev-parse','--is-inside-work-tree','--show-prefix'],{allowFailure:true,quiet:true});
 if(top.status!==0||top.out!=='true')throw Error('Ce dossier n’est pas un clone Git de Brume. Clonez le depot ou lancez avec --offline.');
 if(git(['branch','--show-current']).out!=='main')throw Error('La branche active doit etre main pour une mise a jour automatique. Utilisez --offline pour une autre branche.');
 assertClean();
 console.log('Recherche des mises a jour de origin/main...');
 git(['fetch','--no-tags','origin','refs/heads/main']);
 const remote=git(['rev-parse','--verify','FETCH_HEAD^{commit}']).out;
 const local=git(['rev-parse','HEAD']).out;
 if(git(['merge-base','--is-ancestor',local,remote],{allowFailure:true,quiet:true}).status!==0)throw Error('main contient des commits locaux ou diverge de origin/main. Aucune fusion automatique. Utilisez --offline ou resolvez la divergence manuellement.');
 // data/ is reserved for personal campaigns; never accept tracked data there.
 if(git(['ls-tree','-r','--name-only',remote,'--','data/']).out)throw Error('La version distante contient des fichiers dans data/. Mise a jour refusee.');
 assertClean();
 if(local!==remote){
  const merged=git(['merge','--ff-only','--no-autostash','--no-overwrite-ignore',remote]);
  if(merged.out)console.log(merged.out);
 }
 if(git(['rev-parse','HEAD']).out!==remote)throw Error('La revision attendue n’a pas ete atteinte.');
 console.log((local===remote?'Deja a jour : ':'Version mise a jour : ')+remote.slice(0,12));
}
async function main(){
 if(args.includes('--help')||args.includes('-h')){help();return;}
 if(args.some(a=>!['--demo','--offline'].includes(a)))throw Error('Option inconnue. Utilisez --help.');
 const major=Number(process.versions.node.split('.')[0]);
 if(major<24)throw Error('Node.js 24 LTS minimum est requis (actuellement '+process.version+'). Installez une version recente sur https://nodejs.org/.');
 try{await import('node:sqlite');}catch{throw Error('Module node:sqlite indisponible. Installez Node.js 24 LTS.');}
 if(args.includes('--offline'))console.log('Mode hors ligne : aucune mise a jour Git.');
 else update();
 if(!existsSync(join(root,'server','index.mjs')))throw Error('Serveur absent des sources.');
 const demo=args.includes('--demo');
 console.log('Demarrage '+(demo?'SQLite de test (admin)':'SQLite normal')+' ; Ctrl+C pour arreter.');
 // Run the just-updated entrypoint using the same verified Node executable.
 const child=spawn(process.execPath,[join(root,'server','index.mjs'),...(demo?['--demo-admin']:[])],{cwd:root,stdio:'inherit',windowsHide:false});
 const relay=signal=>{if(child.exitCode!==null||child.signalCode!==null)return;if(process.platform!=='win32'||signal!=='SIGINT')child.kill(signal);};
 const interrupt=()=>relay('SIGINT'),terminate=()=>relay('SIGTERM');
 process.on('SIGINT',interrupt);process.on('SIGTERM',terminate);
 try{const result=await new Promise((ok,fail)=>{child.once('error',fail);child.once('exit',(code,signal)=>ok({code,signal}));});process.exitCode=result.code??(result.signal==='SIGINT'?130:1);}
 finally{process.removeListener('SIGINT',interrupt);process.removeListener('SIGTERM',terminate);}
}
main().catch(error=>{console.error('\nBrume : '+error.message);console.error('Aucune reinitialisation forcee. --offline permet de lancer la version locale sans mise a jour.');process.exitCode=1;});
