import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {foliageConfig,foliageClusters,foliageGeometry,foliageShadowClusters,foliageLOD,treeFoliage,fitFoliage} from '../dist/tree-foliage.mjs';
import {treeTypeConfig,treeVariant} from '../dist/tree-types.mjs';
import {TREE_GENERATOR_PROFILES} from '../dist/organic-trees.mjs';
import {foliagePixels,foliageMipmaps,FOLIAGE_ALPHA_TEST,foliageTextureKind,foliageMaterial,foliageAlphaHit,MAX_FOLIAGE_CARDS,FOLIAGE_TEXTURE_SIZE} from '../dist/foliage-cards.mjs';
import {cutTreeGraph} from '../dist/tree-damage.mjs';
const graph=[[0,0,.5,.3,-1,'round'],[0,0,3,.2,0,'round'],[2,0,4,.09,1,'round'],[3,0,5,.04,2,'taper'],[-2,0,4,.05,1,'taper']];
const config=treeTypeConfig({key:'oak',foliageDensity:1});
const clusters=foliageClusters(graph,config,42);
assert(clusters.length>0&&clusters.length<=48);
assert.deepEqual(clusters,foliageClusters(graph,config,42));
assert.equal(foliageClusters(graph,{...config,foliageStyle:'none'},42).length,0);
assert.equal(foliageConfig(treeTypeConfig({key:'stump'})).resolved,'none');
assert.equal(foliageConfig(treeTypeConfig({key:'fir'})).resolved,'conifer');
assert.equal(treeFoliage({treeGraph:graph,treeConfig:{key:'oak'}}).length,0);
const hi=foliageGeometry(T,clusters,config,'high'),lo=foliageGeometry(T,clusters,config,'low'),sh=foliageGeometry(T,foliageShadowClusters(clusters),config,'shadow');
assert(hi.index.count>lo.index.count);assert(sh.index.count<=240);assert(hi.attributes.position.array.every(Number.isFinite));assert(hi.attributes.color.array.every(Number.isFinite));
assert.equal(hi.attributes.uv.count,hi.attributes.position.count);
assert(hi.attributes.normal.array.every(Number.isFinite));
assert(lo.index.count<=48*Math.ceil(MAX_FOLIAGE_CARDS/4)*6);
for(let i=0;i<hi.attributes.normal.count;i++){const n=hi.attributes.normal;assert(Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)<1e-5);}
assert(hi.index.count<=48*MAX_FOLIAGE_CARDS*6);
const duplicate=foliageGeometry(T,clusters,config,'high');
assert.deepEqual(hi.attributes.position.array,duplicate.attributes.position.array);
duplicate.dispose();
for(const kind of ['oak','broad','fine','needle','willow','spruce','pine','scale']){
 const pixels=foliagePixels(kind);
 assert.equal(pixels.length,128*128*4);
 const alpha=pixels.filter((_,i)=>i%4===3);
 assert(alpha.some(a=>a===0)&&alpha.some(a=>a===255));
 const cut=Math.ceil(FOLIAGE_ALPHA_TEST*255),cover=a=>a.filter((v,i)=>i%4===3&&v>=cut).length/(a.length/4);
 const base=cover(pixels),mips=foliageMipmaps(pixels,128);
 assert(base>.10&&base<.72,kind+' must remain a perforated canopy');
 assert.equal(mips.length,8);assert.equal(mips[0].data,pixels);
 for(let i=1;i<mips.length;i++){
  const m=mips[i];assert.equal(m.width,128>>i);assert.equal(m.data.length,m.width*m.width*4);
  if(m.width>=8)assert(cover(m.data)>=base-.07,kind+' loses alpha coverage at '+m.width);
 }
 assert(mips.at(-1).data[3]>=cut,kind+' vanishes at coarsest mip');
 assert.deepEqual(mips,foliageMipmaps(pixels,128));
}
assert.equal(foliageTextureKind(treeTypeConfig({key:'scots-pine'})),'pine');
assert.equal(foliageTextureKind(treeTypeConfig({key:'cypress'})),'scale');
assert.equal(foliageTextureKind(treeTypeConfig({key:'spruce'})),'spruce');
const leaf=foliageMaterial(T,config),leaf2=foliageMaterial(T,config);
assert.equal(leaf.map,leaf2.map);assert.equal(leaf.map.image.width,FOLIAGE_TEXTURE_SIZE);assert.equal(leaf.map.generateMipmaps,false);assert.equal(leaf.map.mipmaps.length,9);assert(leaf.alphaTest>0);assert.equal(leaf.transparent,false);assert.equal(leaf.side,T.DoubleSide);
assert.equal(foliageAlphaHit(leaf.map,{x:0,y:0}),false);
const shader={fragmentShader:'#include <normal_fragment_begin>'};leaf.onBeforeCompile(shader);assert(shader.fragmentShader.includes('normal *= faceDirection'));
for(const c of clusters){
 const g=foliageGeometry(T,[c],config,'high'),p=g.attributes.position,co=Math.cos(c.angle),si=Math.sin(c.angle);
 for(let i=0;i<p.count;i+=4){const len=(a,b)=>Math.hypot(p.getX(a)-p.getX(b),p.getY(a)-p.getY(b),p.getZ(a)-p.getZ(b));assert(len(i,i+1)<1.1&&len(i+1,i+2)<1.4,'individual spray size capped in world units');}
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)-c.x,z=p.getZ(i)-c.y;
  assert(Math.abs(x*co+z*si)<=c.rx+1e-5);
  assert(Math.abs(-x*si+z*co)<=c.ry+1e-5);
  assert(Math.abs(p.getY(i)-c.z)<=c.rz+1e-5);
  assert(Math.hypot(x,z)<=Math.max(c.rx,c.ry)+1e-5,'within collision disk');
 }
 g.dispose();
}
leaf.dispose();leaf2.dispose();
hi.dispose();lo.dispose();sh.dispose();
assert.equal(foliageLOD(36,'auto','high'),'low');assert.equal(foliageLOD(32,'auto','low'),'low');assert.equal(foliageLOD(28,'auto','low'),'high');
assert.equal(fitFoliage(clusters,()=>true).length,0);
const tree={treeGraph:graph,treeConfig:config,treeVariantSeed:42,foliageMask:clusters.map(c=>[c.seed,1])};
const damaged=cutTreeGraph(graph,[{edge:2,t:.5,vital:false}]);assert(damaged);assert(treeFoliage({...tree,treeGraph:damaged}).every(c=>c.x<2));
for(const profile of TREE_GENERATOR_PROFILES){
 const c=treeTypeConfig(profile);
 assert.equal(c.foliageLayout,2);
 for(const seq of [0,1,9]){
  const {graph:g,seed}=treeVariant(c,seq),cs=foliageClusters(g,c,seed);
  assert(cs.length<=48,profile.key);
  assert.deepEqual(cs,foliageClusters(g,c,seed));
  if(foliageConfig(c).resolved==='none'){assert.equal(cs.length,0);continue;}
  const o={treeGraph:g,treeConfig:c,treeVariantSeed:seed,foliageMask:cs.map(q=>[q.seed,.58])};
  const rendered=treeFoliage(o),map=new Map(cs.map(q=>[q.seed,q]));
  assert.equal(rendered.length,cs.length);
  for(const q of rendered){const old=map.get(q.seed);assert.equal(q.rx,old.rx*.58);assert.equal(q.x,old.x);assert.notEqual(g[q.node][6],'root');}
  const geo=foliageGeometry(T,rendered,c,'high');assert(geo.index.count<=48*MAX_FOLIAGE_CARDS*6);assert(geo.attributes.position.array.every(Number.isFinite));geo.dispose();
  assert.deepEqual(treeFoliage(JSON.parse(JSON.stringify(o))),rendered);
  const cut=g.findIndex((n,i)=>i>0&&n[6]!=='root'&&n[3]<.10&&n[2]>2);
  if(cut>0){const next=cutTreeGraph(g,[{edge:cut,t:.5,vital:false}]);if(next){
   const before=new Map(rendered.map(q=>[q.seed,q]));
   for(const q of treeFoliage({...o,treeGraph:next})){const old=before.get(q.seed);assert(old);for(const k of ['x','y','z','rx','ry','rz'])assert.equal(q[k],old[k],profile.key+' '+k);}
  }}
 }
}
const legacy={...config};delete legacy.foliageLayout;
const oldClusters=foliageClusters(graph,legacy,42);
assert.deepEqual(treeFoliage({treeGraph:graph,treeConfig:legacy,treeVariantSeed:42,foliageMask:oldClusters.map(q=>[q.seed,1])}),oldClusters);
console.log('PASS: deterministic foliage, species, LOD, shadow budget, legacy masks and stable branch damage');
