// Generate the README dashboard from the single source of truth ROADMAP.md.
// No external dependency, network access, date inference or runtime changes.
export function renderRoadmap(roadmap){
 const groups=[];const ids=new Set();const tasks=new Set();let group=null;
 for(const line of roadmap.split(/\r?\n/)){
  const heading=/^### (R\d+) \| (.+)$/.exec(line);
  if(heading){
   if(ids.has(heading[1]))throw Error('Duplicate workstream '+heading[1]);ids.add(heading[1]);
   group={id:heading[1],title:heading[2],priority:null,tasks:[]};groups.push(group);continue;
  }
  if(/^## /.test(line)){group=null;continue;}
  if(!group)continue;
  const priority=/^Priorité : (P[0123])$/.exec(line);
  if(priority){group.priority=priority[1];continue;}
  const task=/^- \[([ xX])\] \*\*(R\d+-\d+)\*\* (.+)$/.exec(line);
  if(!task){if(/^- \[/.test(line))throw Error('Invalid task: '+line);continue;}
  if(!task[2].startsWith(group.id+'-')||tasks.has(task[2]))throw Error('Invalid or duplicate task '+task[2]);
  tasks.add(task[2]);group.tasks.push({id:task[2],done:task[1].toLowerCase()==='x',text:task[3]});
 }
 if(!groups.length||groups.some(g=>!g.priority||!g.tasks.length))throw Error('Missing workstreams, priorities or tasks');
 const count=g=>g.tasks.filter(t=>t.done).length;
 const pct=(d,n)=>Math.round(100*d/n);
 const bar=(d,n)=>{const k=Math.floor(10*d/n);return '`'+'■'.repeat(k)+'□'.repeat(10-k)+'`';};
 const total=groups.reduce((n,g)=>n+g.tasks.length,0),done=groups.reduce((n,g)=>n+count(g),0);
 const rows=groups.map(g=>{
  const d=count(g),n=g.tasks.length;
  const open=g.tasks.filter(t=>!t.done);
  const next=open.find(t=>t.text.includes('[EN COURS]'))||open[0];
  const status=d===n?'Terminé':open.some(t=>t.text.includes('[EN COURS]'))?'En cours':open.length&&open.every(t=>t.text.includes('[BLOQUÉ]'))?'Bloqué':d?'Partiel':'À faire';
  const label=next?next.text.replace(/\s*\[Preuve\]\([^)]+\)/g,'').replace(/\|/g,'\\|'):'—';
  return '| ['+g.title+'](ROADMAP.md#'+g.id.toLowerCase()+') | '+g.priority+' | '+bar(d,n)+' **'+pct(d,n)+' %** | '+d+'/'+n+' | '+status+' | '+label+' |';
 });
 return ['**'+done+' / '+total+' tâches cochées · '+pct(done,total)+' % du périmètre listé.** '+bar(done,total),'',
 'Les pourcentages comptent les livrables cochés, à poids égal : ni estimation du temps restant, ni taux de finition global du produit. Le périmètre évolue. « Partiel » indique un socle existant, pas un travail actuellement en cours.','',
 '| Chantier | Priorité | Avancement | Tâches | État | Prochain livrable ouvert |','| --- | --- | --- | ---: | --- | --- |',...rows].join('\n');
}
export function updateReadme(readme,roadmap){
 const start='<!-- ROADMAP:START -->',end='<!-- ROADMAP:END -->';
 const a=readme.indexOf(start),b=readme.indexOf(end);
 if(a<0||b<a||readme.indexOf(start,a+start.length)>=0||readme.indexOf(end,b+end.length)>=0)throw Error('README roadmap markers missing, duplicated or reversed');
 return readme.slice(0,a+start.length)+'\n\n'+renderRoadmap(roadmap)+'\n\n'+readme.slice(b);
}

import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const readmePath=fileURLToPath(new URL('../README.md',import.meta.url));
 const roadmapPath=fileURLToPath(new URL('../ROADMAP.md',import.meta.url));
 const original=readFileSync(readmePath,'utf8'),next=updateReadme(original,readFileSync(roadmapPath,'utf8'));
 if(process.argv.includes('--check')){if(original!==next){console.error('README obsolète : lancer node scripts/update-roadmap.mjs puis commiter README.md.');process.exitCode=1;}else console.log('Roadmap et README cohérents.');}
 else{if(original!==next)writeFileSync(readmePath,next);console.log('Avancement README actualisé.');}
}
