// Static files for /dist without a build step: validators (ETag and
// Last-Modified) so a warm reload answers 304 instead of re-sending 3 Mo of
// modules, and gzip/brotli for text, computed once per file version and kept
// in memory. Every response stays "no-cache": the browser always revalidates,
// so an edited module is picked up on the next load, exactly as before.
import {readFile,stat} from 'node:fs/promises';
import {extname} from 'node:path';
import {createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {gzip,brotliCompress,constants} from 'node:zlib';
const gzipAsync=promisify(gzip),brotliAsync=promisify(brotliCompress);
const COMPRESSIBLE=new Set(['.html','.mjs','.js','.css','.json','.svg','.txt','.md','.glsl','.wgsl']);
const MIN_COMPRESS_BYTES=1024;
// Brotli quality 5 compresses the 3 Mo editor graph in well under a second on
// first request and lands within ~8 % of quality 11; results are cached.
const BROTLI={params:{[constants.BROTLI_PARAM_QUALITY]:5}};

export function negotiateEncoding(header=''){
 const accepted=new Map();
 for(const part of String(header).toLowerCase().split(',')){
  const [name,...params]=part.trim().split(';');if(!name)continue;
  const q=params.map(p=>p.trim()).find(p=>p.startsWith('q='));accepted.set(name,q?Number(q.slice(2)):1);
 }
 const ok=name=>{const q=accepted.has(name)?accepted.get(name):accepted.get('*');return Number.isFinite(q)&&q>0};
 return ok('br')?'br':ok('gzip')?'gzip':null;
}
function fresh(req,etag,mtime){
 const none=req.headers['if-none-match'];
 if(none!==undefined)return none.split(',').some(t=>{t=t.trim();return t==='*'||t===etag||t.replace(/^W\//,'')===etag.replace(/^W\//,'')});
 const since=Date.parse(req.headers['if-modified-since']||'');
 return Number.isFinite(since)&&Math.floor(mtime/1000)*1000<=since;
}

export function createStaticFiles({types={},maxCacheBytes=96*1024*1024}={}){
 // path -> {key, body, etag, mtime, gzip?, br?}
 const cache=new Map();let cachedBytes=0;
 const forget=path=>{const e=cache.get(path);if(!e)return;cachedBytes-=e.bytes;cache.delete(path)};
 const remember=(path,entry)=>{forget(path);entry.bytes=entry.body.length;cache.set(path,entry);cachedBytes+=entry.bytes;
  for(const key of cache.keys()){if(cachedBytes<=maxCacheBytes)break;if(key!==path)forget(key)}};
 async function load(path,transform){
  const info=await stat(path),key=info.size+':'+info.mtimeMs+(transform?':t':'');
  let entry=cache.get(path);
  if(entry?.key===key){cache.delete(path);cache.set(path,entry);return entry} // LRU touch
  let body=await readFile(path);if(transform)body=Buffer.from(transform(body.toString('utf8')),'utf8');
  const etag='"'+createHash('sha1').update(body).digest('base64url').slice(0,22)+'"';
  entry={key,body,etag,mtime:info.mtimeMs,encoded:{}};
  remember(path,entry);return entry;
 }
 async function encoded(entry,encoding){
  if(!entry.encoded[encoding])entry.encoded[encoding]=(encoding==='br'?brotliAsync(entry.body,BROTLI):gzipAsync(entry.body,{level:6})).then(buffer=>{entry.bytes+=buffer.length;cachedBytes+=buffer.length;return buffer});
  return entry.encoded[encoding];
 }
 async function serve(req,res,path,{transform=null}={}){
  const entry=await load(path,transform),ext=extname(path).toLowerCase();
  const compressible=COMPRESSIBLE.has(ext)&&entry.body.length>=MIN_COMPRESS_BYTES,encoding=compressible?negotiateEncoding(req.headers['accept-encoding']):null;
  // One ETag per representation: a shared cache must never serve a brotli body
  // to a client that validated a gzip one.
  const etag=encoding?entry.etag.slice(0,-1)+'-'+encoding+'"':entry.etag;
  res.setHeader('Content-Type',types[ext]||'application/octet-stream');
  res.setHeader('Cache-Control','no-cache');
  res.setHeader('ETag',etag);res.setHeader('Last-Modified',new Date(entry.mtime).toUTCString());
  if(compressible)res.setHeader('Vary','Accept-Encoding');
  if(fresh(req,etag,entry.mtime)){res.statusCode=304;res.removeHeader('Content-Type');return res.end()}
  const body=encoding?await encoded(entry,encoding):entry.body;
  if(res.destroyed)return;
  if(encoding)res.setHeader('Content-Encoding',encoding);
  res.setHeader('Content-Length',body.length);res.statusCode=200;
  return res.end(req.method==='HEAD'?undefined:body);
 }
 return {serve,stats:()=>({files:cache.size,bytes:cachedBytes})};
}
