import {hasGeneratedTerrain} from './terrain-generator.mjs';
import {groundAt} from './blocks.mjs';
const cache=new WeakMap(),chunk=(x,y)=>Math.floor(x/16)+','+Math.floor(y/16);
export function aerialTerrainView(opts,region,camera,radius){
 const m=opts.map,old=cache.get(m);
 // Overview is MJ-only. Ground-level construction and player visibility
 // continue to use the original exact voxel region.
 if(!region||!hasGeneratedTerrain(m)||opts.mode!=='mj'||m.camera.mode!=='fly'||m.editLevel||radius<(m.renderSettings?.far??80)+32){cache.delete(m);return region;}
 const above=camera.position.y-Math.max(0,groundAt(m,camera.position.x,camera.position.z));
 if(above<(old?.aerial?18:24)){cache.delete(m);return region;}
 const revision=[opts.terrainEpoch,m.blockRevision,m.buildRevision,m.objects.length,m.chunks.length].join('|');
 if(old?.region===region&&old.revision===revision&&old.blocks===m.blocks&&old.ground===m.ground&&old.floor===m.floor&&old.objects===m.objects)return old.value;
 const exact=new Set();
 const protect=(x,y)=>{const k=chunk(x,y);if(region.chunks.has(k))exact.add(k);};
 for(const dict of [m.ground,m.floor,m.blocks])for(const k of Object.keys(dict||{})){const [x,y]=k.split(',').map(Number);protect(x,y);}
 for(const o of m.objects){
  const x0=Math.floor(o.x/16),y0=Math.floor(o.y/16),x1=Math.floor((o.x+(o.w||1))/16),y1=Math.floor((o.y+(o.d||1))/16);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)protect(x*16,y*16);
 }
 // Any area outside the horizon's coverage must stay visible exactly.
 for(const k of region.chunks){const [x,y]=k.split(',').map(Number);if(Math.max(Math.abs(x*16+8-region.origin.x),Math.abs(y*16+8-region.origin.y))+8>radius)exact.add(k);}
 const terrainView={origin:region.origin,chunks:exact,cell:(x,y)=>exact.has(chunk(x,y))};
 const value={...region,key:region.key+'|aerial:'+ [...exact].sort().join(';'),terrainView};
 cache.set(m,{region,revision,blocks:m.blocks,ground:m.ground,floor:m.floor,objects:m.objects,aerial:true,value});return value;
}
