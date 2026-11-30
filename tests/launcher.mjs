import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync,rmSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const source=fileURLToPath(new URL('../',import.meta.url)),temp=mkdtempSync(join(tmpdir(),'brume launcher '));
const upstream=join(temp,'upstream'),clone=join(temp,'my brume'),outside=join(temp,'archive');
const git=(cwd,...args)=>{
 const r=spawnSync('git',args,{cwd,encoding:'utf8',timeout:20000,windowsHide:true});assert.equal(r.status,0,r.stderr||String(r.error));return r.stdout.trim();
};
function fixture(dir){
 mkdirSync(join(dir,'scripts'),{recursive:true});mkdirSync(join(dir,'server'),{recursive:true});
 for(const p of ['lancer.cmd','lancer.sh','scripts/launch.mjs'])copyFileSync(join(source,p),join(dir,p));
 if(process.platform!=='win32')chmodSync(join(dir,'lancer.sh'),0o755);
 writeFileSync(join(dir,'.gitignore'),'/data/\n');
}
function entry(dir,version){writeFileSync(join(dir,'server','index.mjs'),"console.log('SERVER "+version+" '+(process.argv.includes('--demo-admin')?'DEMO':'NORMAL'));");}
function launch(dir,...args){
 const command=process.platform==='win32'?'cmd.exe':'sh',argv=process.platform==='win32'?['/d','/c','lancer.cmd',...args]:['./lancer.sh',...args];
 const r=spawnSync(command,argv,{cwd:dir,encoding:'utf8',timeout:25000,env:{...process.env,CI:'true'},windowsHide:true});assert(!r.error,String(r.error));return {status:r.status,log:r.stdout+r.stderr};
}
function ok(r,match){assert.equal(r.status,0,r.log);assert.match(r.log,match);}
function refused(r,match){assert.notEqual(r.status,0,r.log);assert.match(r.log,match);assert(!r.log.includes('SERVER '),r.log);}
try{
 mkdirSync(upstream);git(upstream,'init','-b','main');git(upstream,'config','user.email','launcher@example.invalid');git(upstream,'config','user.name','Launcher test');
 fixture(upstream);entry(upstream,'v1');git(upstream,'add','.');git(upstream,'commit','-m','Initial version');
 git(temp,'clone',upstream,clone);git(clone,'config','user.email','launcher@example.invalid');git(clone,'config','user.name','Launcher test');
 mkdirSync(join(clone,'data'));writeFileSync(join(clone,'data','campaign.sqlite'),'personal data');
 ok(launch(clone,'--help'),/--offline/);ok(launch(clone),/SERVER v1 NORMAL/);
 entry(upstream,'v2');git(upstream,'commit','-am','Update');
 ok(launch(clone,'--demo'),/SERVER v2 DEMO/);assert.equal(git(clone,'rev-parse','HEAD'),git(upstream,'rev-parse','HEAD'));
 assert.equal(readFileSync(join(clone,'data','campaign.sqlite'),'utf8'),'personal data');
 entry(clone,'local');refused(launch(clone),/Modifications locales/);ok(launch(clone,'--offline','--demo'),/SERVER local DEMO/);assert.equal(readFileSync(join(clone,'data','campaign.sqlite'),'utf8'),'personal data');
 // Deliberate cleanup only inside this synthetic Git fixture.
 git(clone,'restore','server/index.mjs');writeFileSync(join(clone,'untracked.txt'),'keep me');refused(launch(clone),/Modifications locales/);assert.equal(readFileSync(join(clone,'untracked.txt'),'utf8'),'keep me');rmSync(join(clone,'untracked.txt'));
 git(clone,'switch','-c','feature');refused(launch(clone),/branche active/);ok(launch(clone,'--offline'),/SERVER v2 NORMAL/);git(clone,'switch','main');
 entry(clone,'ahead');git(clone,'commit','-am','Local commit');const ahead=git(clone,'rev-parse','HEAD');refused(launch(clone),/commits locaux|diverge/);assert.equal(git(clone,'rev-parse','HEAD'),ahead);
 // Independent clean clone checks failure to fetch and protects ignored data.
 const fresh=join(temp,'fresh');git(temp,'clone',upstream,fresh);git(fresh,'remote','set-url','origin',join(temp,'missing-remote'));refused(launch(fresh),/Git fetch a echoue/);ok(launch(fresh,'--offline'),/SERVER v2 NORMAL/);git(fresh,'remote','set-url','origin',upstream);
 mkdirSync(join(upstream,'data'));writeFileSync(join(upstream,'data','forbidden'),'not allowed');git(upstream,'add','-f','data/forbidden');git(upstream,'commit','-m','Forbidden remote data');
 refused(launch(fresh),/version distante contient des fichiers dans data/);assert.notEqual(git(fresh,'rev-parse','HEAD'),git(upstream,'rev-parse','HEAD'));
 fixture(outside);entry(outside,'archive');refused(launch(outside),/pas un clone Git/);ok(launch(outside,'--offline'),/SERVER archive NORMAL/);
 console.log('PASS: native platform launcher, safe Git fast-forward, dirty tree/branch/ahead checks, data preservation, failed fetch and offline launch.');
}finally{rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
