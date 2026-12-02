import assert from 'node:assert/strict';
import {horizonTerrainKey,horizonKeyStats} from '../dist/horizon-revisions.mjs';
import {createRenderRegion} from '../dist/render-region.mjs';
const m={width:262144,height:262144,worldType:'infinite',chunks:[],ground:{},floor:{},terrainGenerator:{version:5},environment:{season:'summer'},blockRevision:1,buildRevision:1};
for(let y=900;y<1100;y++)for(let x=900;x<1100;x++)if((x+y)%3===0)m.ground[x+','+y]=-(x%4);
m.floor['1050,1050']='red';
const opts={map:m,terrainEpoch:1,localVideo:{lod:'max',terrainMesh:'greedy'}};
const at=(x,y)=>createRenderRegion({position:{x,z:y}},m);
let r=at(1024,1024),a=horizonTerrainKey(opts,r,1024),before=horizonKeyStats();
// Different region objects must not rescan or sort the whole dictionary.
for(let i=0;i<20;i++){r=at(1024+i*16,1024);const fast=horizonTerrainKey(opts,r,1024),slow=horizonTerrainKey(opts,{...r,chunkAligned:false},1024);assert.equal(fast,slow);}
const after=horizonKeyStats();assert.equal(after.horizonSurfaceIndexBuilds,before.horizonSurfaceIndexBuilds);assert.equal(after.horizonSurfaceIndexEntriesRead,before.horizonSurfaceIndexEntriesRead);assert(after.horizonSurfaceIndexHits>before.horizonSurfaceIndexHits);
// A remote edit must change the key; a verified fully resident edit need not.
r=at(1024,1024);a=horizonTerrainKey(opts,r,1024);
m.ground['1024,1024']=-7;m.blockRevision++;m.buildRevision++;opts.terrainEpoch++;
opts.impactEdit={map:m,impactOnly:true,from:1,to:2,previousBlockRevision:1,previousStructuralBuildRevision:1,blockRevision:2,buildRevision:2,changes:{ground:1,groundColumns:['1024,1024']}};
assert.equal(horizonTerrainKey(opts,r,1024),a);
assert.equal(horizonTerrainKey(opts,{...r,chunkAligned:false},1024),a);
assert.equal(horizonKeyStats().horizonSurfaceIndexPatches,after.horizonSurfaceIndexPatches+1);
const oldKey=horizonTerrainKey(opts,r,1024);m.floor['1200,1200']='blue';opts.terrainEpoch++;opts.impactEdit=null;assert.notEqual(horizonTerrainKey(opts,r,1024),oldKey);
console.log('PASS: spatial exact horizon index, fast and reference cell predicates, repeated movement without dictionary rescans, journal patch and paint invalidation.');
