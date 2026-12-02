import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {join,resolve,dirname,relative,isAbsolute} from 'node:path';
// These are the two entrypoints determining the bytes of a cached chunk.
// Follow the project's ordinary one-line ESM imports/reexports. If a
// dependency is not a local file or uses an unrecognized import form,
// fall back to hashing the entire runtime tree rather than reuse stale data.
export function terrainCacheRevision(directory){
 const root=resolve(directory),seen=new Map(),roots=['chunk-worker-data.mjs','chunk-cache-protocol.mjs'];
 function visit(name){
  if(seen.has(name))return;
  const source=readFileSync(join(root,name),'utf8');seen.set(name,source);
  if(/\bimport\s*\(/.test(source))throw Error('dynamic import');
  let comment=false;
  for(const line of source.split(/\r?\n/)){
   // Vendor documentation contains literal import examples. Only skip
   // block comments that begin at the start of a trimmed source line.
   let s=line.trim();
   if(comment||s.startsWith('/*')){const end=s.indexOf('*/');if(end<0){comment=true;continue;}comment=false;s=s.slice(end+2).trim();}
   if(/^export\s*\{/.test(s)&&!s.includes('}'))throw Error('multiline re-export');
   if(!/^import\b/.test(s)&&!/^export\s*(?:\*|\{).*\bfrom\b/.test(s))continue;
   const match=s.match(/(?:^import\s+|\bfrom\s*)['"]([^'"]+)['"]\s*;?\s*(?:\/\/.*)?$/);
   if(!match||!match[1].startsWith('.'))throw Error('unsupported module reference');
   const path=relative(root,resolve(root,dirname(name),match[1]));if(path.startsWith('..')||isAbsolute(path))throw Error('external module');
   visit(path);
  }
 }
 function all(dir,prefix=''){for(const e of readdirSync(dir,{withFileTypes:true})){const name=prefix+e.name;if(e.isDirectory())all(join(dir,e.name),name+'/');else if(/\.(?:mjs|js|json|wasm)$/.test(e.name))seen.set(name,readFileSync(join(dir,e.name)));}}
 let mode='dependencies';try{for(const r of roots)visit(r);}catch{mode='full';seen.clear();all(root);}
 const hash=createHash('sha256');hash.update('terrain-cache-revision-v2\0'+mode+'\0');
 for(const name of [...seen.keys()].sort()){hash.update(name+'\0');hash.update(seen.get(name));hash.update('\0');}
 return {revision:hash.digest('hex'),mode,files:[...seen.keys()].sort()};
}
