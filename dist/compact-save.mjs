// A versioned, lossless transport codec. The disk and public JSON formats
// stay unchanged. Never regenerate a tree from its seed: it may be damaged
// or created by an older generator. Preserve all four IEEE754 numbers.
export const SAVE_CODEC='tree-f64-v1';
export const SAVE_CODEC_PAGED='tree-f64-paged-v2';
const STRIDE=34,tips=['round','broken','taper'];
function dense(a){return Array.isArray(a)&&Object.keys(a).length===a.length;}
export function packTreeGraph(graph){
 if(!dense(graph)||!graph.length||graph.length>120)return null;
 for(let i=0;i<graph.length;i++){
  const n=graph[i];
  if(!Object.hasOwn(graph,i)||!dense(n)||(n.length!==6&&n.length!==7)||n.length===7&&n[6]!=='root')return null;
  for(let j=0;j<4;j++)if(!Object.hasOwn(n,j)||!Number.isFinite(n[j]))return null;
  if(!Object.hasOwn(n,4)||!Object.hasOwn(n,5)||n.length===7&&!Object.hasOwn(n,6)||!Number.isInteger(n[4])||Object.is(n[4],-0)||n[4]<-1||n[4]>119||!tips.includes(n[5]))return null;
 }
 const buffer=new ArrayBuffer(graph.length*STRIDE),v=new DataView(buffer);
 for(let i=0;i<graph.length;i++){
  const n=graph[i],at=i*STRIDE;
  for(let j=0;j<4;j++)v.setFloat64(at+j*8,n[j],true);
  v.setUint8(at+32,n[4]+1);v.setUint8(at+33,tips.indexOf(n[5])+(n.length===7?4:0));
 }
 return buffer;
}
export function unpackTreeGraph(buffer){
 if(!(buffer instanceof ArrayBuffer)||!buffer.byteLength||buffer.byteLength%STRIDE||buffer.byteLength/STRIDE>120)throw Error('Invalid compact tree graph length');
 const v=new DataView(buffer),out=[];
 for(let at=0;at<buffer.byteLength;at+=STRIDE){
  const parent=v.getUint8(at+32)-1,flags=v.getUint8(at+33),tip=tips[flags&3];
  if(parent>119||!tip||flags>6)throw Error('Invalid compact tree graph flags');
  const n=[v.getFloat64(at,true),v.getFloat64(at+8,true),v.getFloat64(at+16,true),v.getFloat64(at+24,true),parent,tip];
  if(!n.slice(0,4).every(Number.isFinite))throw Error('Invalid compact tree graph number');
  if(flags&4)n.push('root');out.push(n);
 }
 return out;
}
// Both sides operate on owned immutable snapshots. Cache transformations
// by identity so unchanged trees are neither packed nor expanded again.
// Preserve array holes, additional own properties and unfamiliar graphs.
export function createCompactSaveCodec({decode=false}={}){
 const graphCache=new WeakMap(),objectCache=new WeakMap(),mapCache=new WeakMap(),worldCache=new WeakMap();
 let packedGraphs=0,packedGraphBytes=0;
 function mapArray(list,fn){
  if(!Array.isArray(list))return list;
  let next=null;
  for(let i=0;i<list.length;i++){
   if(!Object.hasOwn(list,i))continue;
   const value=fn(list[i]);
   if(value!==list[i]){if(!next)next=Object.assign(list.slice(),list);next[i]=value;}
  }
  return next||list;
 }
 function tree(o){
  if(!o||typeof o!=='object'||o.type!=='tree')return o;
  if(objectCache.has(o))return objectCache.get(o);
  const graph=o.treeGraph;let replacement=graph;
  if(decode?graph instanceof ArrayBuffer:Array.isArray(graph)){
   if(graphCache.has(graph))replacement=graphCache.get(graph);
   else{
    replacement=decode?unpackTreeGraph(graph):packTreeGraph(graph)||graph;
    graphCache.set(graph,replacement);
    if(!decode&&replacement!==graph){packedGraphs++;packedGraphBytes+=replacement.byteLength;}
   }
  }
  const result=replacement===graph?o:{...o,treeGraph:replacement};
  objectCache.set(o,result);return result;
 }
 function map(m){
  if(!m||typeof m!=='object')return m;
  if(mapCache.has(m))return mapCache.get(m);
  const objects=mapArray(m.objects,tree),result=objects===m.objects?m:{...m,objects};
  mapCache.set(m,result);return result;
 }
 function transform(world){
  if(!world||typeof world!=='object')return world;
  if(worldCache.has(world))return worldCache.get(world);
  const maps=mapArray(world.maps,map),result=maps===world.maps?world:{...world,maps};
  worldCache.set(world,result);return result;
 }
 return {transform,stats:()=>({packedGraphs,packedGraphBytes})};
}
