import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {blockObject} from '../dist/construction.mjs';
import {buildBlockOcclusion,createChunkOcclusionCache} from '../dist/block-occlusion.mjs';

let map=W.newMap('restore-occlusion','Restore occlusion',160,128);W.prepareBlocks(map);map.objects=[];
// Match the scale of the standard quarry. Include transparent and cutout
// voxels, sector seams, a hidden group and a wide placed volume.
const kinds=['stone','stone','stone','glass','treeleaves','glowstone'];
for(let x=16;x<116;x++)for(let y=16;y<96;y++){
 const column={};for(let z=0;z<6;z++)column[z]=kinds[(x*3+y*5+z)%kinds.length];
 map.blocks[x+','+y]=column;
}
map.blockRevision=1;
map.groups.push({id:'hidden',visible:false});map.blockGroups={'31,31,2':'hidden'};
map.objects.push(blockObject('stone',30.5,30,1,3,2,2,0,'wide'),{...blockObject('stone',47,32,6,1,1,1,0,'secret'),secret:true});
const cache=createChunkOcclusionCache();let epoch=0;
const region=ids=>{const chunks=new Set(ids);return {chunks,cell:(x,y)=>chunks.has(Math.floor(x/16)+','+Math.floor(y/16)),object(o){const b=W.bounds(o);for(let y=Math.floor(b.y/16);y<=Math.floor((b.y+b.h)/16);y++)for(let x=Math.floor(b.x/16);x<=Math.floor((b.x+b.w)/16);x++)if(chunks.has(x+','+y))return true;return false;}};};
const views=[null,region(['1,1','2,1','1,2','2,2']),region(['2,2','3,2','2,3','3,3'])];
function verify(mode='mj',slice=32){
 for(const view of views){
  const options={region:view,mode,slice},objects=view?map.objects.filter(o=>view.object(o)):map.objects;
  assert.deepEqual(cache.collect(map,{...options,objects,epoch}),buildBlockOcclusion(map,options),'full and resident occlusion agree with the reference');
 }
}
function restore(edit=()=>{}){map=structuredClone(map);edit(map);epoch++;verify();}
verify();const initial=cache.stats();
restore(m=>W.setBlock(m,12,12,2,'glass'));
restore(m=>W.setBlock(m,12,12,2,null));
restore(m=>W.setBlock(m,31,32,2,'stone',.5));
restore(m=>W.setBlock(m,31,32,2,'treeleaves'));
restore(m=>W.setBlock(m,31,32,2,null));
restore(m=>W.setBlock(m,31,32,2,'stone'));
restore(m=>{m.blockGroups['32,31,3']='hidden';});
restore(m=>{delete m.blockGroups['32,31,3'];});
const reused=cache.stats();
assert.equal(reused.occlusionIndexBuilds,initial.occlusionIndexBuilds,'small exact restorations keep the spatial index');
assert.equal(reused.occlusionRestoreReuses,8);
assert(reused.occlusionRestoreChanges>0);
assert(reused.occlusionChunkHits>initial.occlusionChunkHits);
// The next ordinary impact journal must operate on the adopted live map,
// not the old world or a detached dictionary.
const token=cache.beginRemoval(map,epoch);assert(token);
assert(W.setBlock(map,31,32,2,null));map.buildRevision=(map.buildRevision||0)+1;epoch++;
assert(cache.finishRemoval(map,epoch,token,{voxels:['31,32,2'],objects:[],ground:0,groundColumns:[]}));
verify();restore(m=>W.setBlock(m,31,32,2,'stone'));
assert.equal(cache.stats().occlusionIndexBuilds,initial.occlusionIndexBuilds);
// Any moved placed volume or large diff must take the original rebuild.
restore(m=>{m.objects[0].x+=.5;});
assert.equal(cache.stats().occlusionIndexBuilds,initial.occlusionIndexBuilds+1);
restore(m=>{for(let x=16;x<36;x++)for(let y=16;y<36;y++)delete m.blocks[x+','+y];m.blockRevision++;});
assert.equal(cache.stats().occlusionIndexBuilds,initial.occlusionIndexBuilds+2);
restore(m=>{m.groups.at(-1).visible=true;});
assert.equal(cache.stats().occlusionIndexBuilds,initial.occlusionIndexBuilds+3);
restore(m=>{m.id='another-map';});
assert.equal(cache.stats().occlusionIndexBuilds,initial.occlusionIndexBuilds+4);
verify('player',4);
console.log('PASS: exact small-diff occlusion restoration at quarry scale, active region and halo parity, live journal adoption and conservative fallbacks.');
