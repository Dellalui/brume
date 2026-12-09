// Writes the <link rel="modulepreload"> list of each page from its real
// static import graph, so the browser fetches the ~200 modules in one wave
// instead of discovering them five levels deep. No bundler: the files stay
// as they are, only the HTML gains a generated block between two markers.
//
//   node scripts/modulepreload.mjs          rewrite the pages
//   node scripts/modulepreload.mjs --check  fail if a page is out of date (CI)
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {dirname,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),dist=join(root,'dist');
const START='<!-- modulepreload:start (scripts/modulepreload.mjs) -->',END='<!-- modulepreload:end -->';
// entries: modules the page always evaluates on its normal path. index.html
// loads editor.mjs through bootstrap's import() after storage is ready; it
// is preloaded too so that wait overlaps the download. lazy: modules a page
// imports on demand (import()) on its normal path, preloaded but evaluated
// only when used.
export const PAGES=[
 {page:'index.html',entries:['bootstrap.mjs','editor.mjs'],lazy:[]},
 {page:'jouer.html',entries:['play-guest.mjs'],lazy:[]},
 {page:'projects.html',entries:['projects.mjs'],lazy:[]}
];

// Static import / re-export specifiers of an ES module. Comments and string
// contents are blanked first so text inside them is never taken for an import.
export function staticImports(source){
 let out='',i=0;const n=source.length;
 while(i<n){
  const c=source[i],d=source[i+1];
  if(c==='/'&&d==='/'){while(i<n&&source[i]!=='\n'){out+=' ';i++}continue}
  if(c==='/'&&d==='*'){const e=source.indexOf('*/',i+2),stop=e<0?n:e+2;out+=source.slice(i,stop).replace(/[^\n]/g,' ');i=stop;continue}
  if(c==='`'){ // template literal: keep only its delimiters
   out+='`';i++;while(i<n&&source[i]!=='`'){if(source[i]==='\\'){out+='  ';i+=2;continue}out+=source[i]==='\n'?'\n':' ';i++}out+='`';i++;continue}
  if(c==='"'||c==="'"){ // keep string text: specifiers live in strings
   let j=i+1;while(j<n&&source[j]!==c&&source[j]!=='\n'){if(source[j]==='\\')j++;j++}
   out+=source.slice(i,j+1);i=j+1;continue}
  out+=c;i++;
 }
 const found=new Set(),re=/(?:^|[;}\n\r)])\s*(?:import\s*(?:[\w$*{},\s]+?\s*from\s*)?|export\s*(?:\*\s*(?:as\s+[\w$]+\s*)?|\{[^}]*\}\s*)from\s*)(['"])([^'"\n]+)\1/g;
 for(const m of out.matchAll(re))found.add(m[2]);
 return [...found];
}

export function moduleGraph(entries,base=dist){
 const seen=new Map(),order=[];
 const visit=(file,depth)=>{
  if(seen.has(file)){seen.set(file,Math.max(seen.get(file),depth));return}
  if(!existsSync(file))throw Error('Module importé introuvable : '+relative(root,file));
  seen.set(file,depth);order.push(file);
  for(const spec of staticImports(readFileSync(file,'utf8')))if(spec.startsWith('./')||spec.startsWith('../'))visit(resolve(dirname(file),spec),depth+1);
 };
 for(const entry of entries)visit(join(base,entry),0);
 return {files:order,depth:Math.max(0,...seen.values())+1};
}

export function preloadBlock({page,entries,lazy=[]},base=dist){
 const eager=moduleGraph(entries,base),later=moduleGraph(lazy,base);
 const files=[...eager.files,...later.files.filter(f=>!eager.files.includes(f))];
 // The page's own <script type=module src> is already discovered by the parser.
 const ownScript=join(base,entries[0]);
 const links=files.filter(f=>f!==ownScript).map(f=>'<link rel="modulepreload" href="'+relative(base,f).split('\\').join('/')+'">');
 return {block:START+'\n'+links.join('\n')+'\n'+END,count:links.length,depth:eager.depth};
}

export function applyBlock(html,block){
 const a=html.indexOf(START),b=html.indexOf(END);
 if(a>=0&&b>a){
  let end=b+END.length;if(html[end]==='\n')end++;
  return html.slice(0,a)+block+'\n'+html.slice(end);
 }
 const head=html.indexOf('</head>');if(head<0)throw Error('</head> absent');
 return html.slice(0,head)+'\n'+block+'\n'+html.slice(head);
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const check=process.argv.includes('--check');let stale=[];
 for(const spec of PAGES){
  const path=join(dist,spec.page),html=readFileSync(path,'utf8'),{block,count,depth}=preloadBlock(spec),next=applyBlock(html,block);
  if(next!==html){if(check)stale.push(spec.page);else writeFileSync(path,next)}
  console.log(spec.page+' : '+count+' modules préchargés (cascade statique de '+depth+' niveaux)'+(check?(next===html?' — à jour':' — PÉRIMÉ'):''));
 }
 if(stale.length){console.error('Préchargements périmés : '+stale.join(', ')+'. Lancez node scripts/modulepreload.mjs');process.exitCode=1}
}
