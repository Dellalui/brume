import assert from 'node:assert/strict';
import {createFrameObjectIndex} from '../dist/frame-object-index.mjs';
import {createRenderRegion} from '../dist/render-region.mjs';
const index=createFrameObjectIndex({character:o=>o.type==='hero',hasBlockForm:o=>!!o.form,isLiquid:m=>m==='water'}),images=new Map();
const actor={id:'actor',type:'hero',x:32,y:32},trees=Array.from({length:10000},(_,i)=>({id:'tree:'+i,type:'tree',naturalTreeSite:String(i),x:i%100*20,y:Math.floor(i/100)*20,w:2,d:3}));
const large={id:'large',type:'tree',naturalTreeSite:'large',x:100,y:100,w:250,d:250};
const map={width:2048,height:2048,renderSettings:{far:80},objects:[...trees.slice(0,50),actor,...trees.slice(50),large],buildRevision:0,forestBuildRevision:0};
let epoch=0,region=createRenderRegion({position:{x:32,z:32}},map);
function check(){
 index.reset(map.objects,images,{map,epoch});
 const actual=index.modelsFor(region).filter(o=>region.object(o)),expected=map.objects.filter(o=>region.object(o));
 assert.deepEqual(actual,expected);assert.equal(index.byId.get(actor.id),actor);assert.deepEqual(index.actors,[actor]);
}
check();const first=index.stats();assert.equal(first.objectIndexBuilds,1);assert.equal(first.objectIndexStaticTrees,10001);assert.equal(first.objectIndexDynamicVisits,1);assert(first.objectIndexTreeCandidates<500);
for(let i=0;i<100;i++){actor.x+=.1;check();}
assert.equal(index.stats().objectIndexBuilds,1,'movement cannot rebuild the static index');
const extra={id:'appended',type:'tree',naturalTreeSite:'appended',x:20,y:25,w:2,d:2};map.objects.push(extra);map.buildRevision++;map.forestBuildRevision++;check();assert.equal(index.stats().objectIndexForestAppends,1);
const prevBuild=map.buildRevision,prevBlock=map.blockRevision||0;map.buildRevision++;map.blockRevision=prevBlock+1;epoch++;
const impactEdit={impactOnly:true,map,previousObjects:map.objects,from:epoch-1,to:epoch,previousBuildRevision:prevBuild,buildRevision:map.buildRevision,previousBlockRevision:prevBlock,blockRevision:map.blockRevision,changes:{objects:[],treesCut:[]}};
index.reset(map.objects,images,{map,epoch,impactEdit});assert.deepEqual(index.modelsFor(region).filter(o=>region.object(o)),map.objects.filter(o=>region.object(o)));assert.equal(index.stats().objectIndexBuilds,1);assert.equal(index.stats().objectIndexImpactReuses,1);
for(const [x,z]of [[2040,2040],[1000,1000],[10,2000],[500,32]]){region=createRenderRegion({position:{x,z}},map);check();}
extra.x=500;extra.y=32;map.buildRevision++;epoch++;check();assert.equal(index.stats().objectIndexBuilds,2);
extra.effect={kind:'fire'};map.buildRevision++;epoch++;check();assert(index.effects.includes(extra));
map.objects=map.objects.filter(o=>o!==extra);map.buildRevision++;epoch++;check();assert(!index.byId.has(extra.id));
map.objects=[];index.reset(map.objects,images,{map,epoch});assert.equal(index.byId.size,0);assert.deepEqual(index.modelsFor(region),[]);
console.log('PASS: persistent natural forest spatial bins, exact region membership, dynamic movement, append-only promotion, real edits, deletion and map replacement.');
