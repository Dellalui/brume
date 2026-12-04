import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {lightSourceId} from '../dist/shadow-system.mjs';
import {buildSpatialLightGrid} from '../dist/spatial-lights.mjs';
import {blockBase,blockSize} from '../dist/blocks.mjs';
import {blockLightSources,lightSpace,exposedLightPosition} from '../dist/block-tools.mjs';

// Deliberately simple pre-optimization implementation: independent
// candidate-cell calculations and original overflow summation order.
const DETAIL_LIGHTS=16;
const MAX_CELLS=32768,MIN_CELL=4;
const valid=s=>s&&[s.x,s.y,s.z??.85,s.radius,s.power].every(Number.isFinite)&&s.radius>0&&s.power>0;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const attenuation=(distance2,radius)=>Math.max(0,1-(distance2/(radius*radius))**2)**2/Math.max(.01,distance2);
function rgb(source){const c=new T.Color(source.color||'#ffcf88');return [c.r*source.power*12,c.g*source.power*12,c.b*source.power*12]}
function referenceGrid(sources,maxTextureSize=2048){
 const lights=sources.filter(valid).map(s=>({id:lightSourceId(s),p:[s.x,s.z??.85,s.y],radius:s.radius,color:rgb(s)}));
 const width=Math.max(1,Math.min(512,Math.floor(maxTextureSize))),capacity=width*Math.max(1,Math.floor(maxTextureSize));
 if(!lights.length)return {data:new Float32Array(4),width:1,height:1,origin:[0,0,0],dimensions:[1,1,1],cell:MIN_CELL,sources:0,occupied:0,overflow:0};
 const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
 for(const l of lights)for(let a=0;a<3;a++){low[a]=Math.min(low[a],l.p[a]-l.radius);high[a]=Math.max(high[a],l.p[a]+l.radius)}
 let cell=MIN_CELL;
 for(;;cell*=2){
  const origin=low.map(n=>Math.floor(n/cell)*cell),dimensions=high.map((n,a)=>Math.floor((n-origin[a])/cell)+1),[nx,ny,nz]=dimensions,total=nx*ny*nz;
  if(!Number.isFinite(total)||total>MAX_CELLS||total*2>=capacity)continue;
  const bins=new Map();
  for(const l of lights){
   const lo=l.p.map((v,a)=>clamp(Math.floor((v-l.radius-origin[a])/cell),0,dimensions[a]-1)),hi=l.p.map((v,a)=>clamp(Math.floor((v+l.radius-origin[a])/cell),0,dimensions[a]-1)),r2=l.radius*l.radius;
   for(let z=lo[2];z<=hi[2];z++)for(let y=lo[1];y<=hi[1];y++)for(let x=lo[0];x<=hi[0];x++){
    const at=[origin[0]+x*cell,origin[1]+y*cell,origin[2]+z*cell];
    let nearest=0,mid=0;for(let a=0;a<3;a++){nearest+=(l.p[a]-clamp(l.p[a],at[a],at[a]+cell))**2;mid+=(l.p[a]-at[a]-cell*.5)**2}
    if(nearest>=r2)continue;
    const i=(z*ny+y)*nx+x;let list=bins.get(i);if(!list)bins.set(i,list=[]);
    list.push({l,nearest,mid,score:Math.max(...l.color)*attenuation(nearest,l.radius)});
   }
  }
  let count=0,overflow=0;
  for(const list of bins.values()){count+=Math.min(DETAIL_LIGHTS,list.length);overflow+=Math.max(0,list.length-DETAIL_LIGHTS)}
  const texels=total*2+count*2;
  if(texels>capacity)continue;
  const height=Math.max(1,Math.ceil(texels/width)),data=new Float32Array(width*height*4);
  let offset=total*2;
  for(const [i,list]of bins){
   if(list.length>DETAIL_LIGHTS)list.sort((a,b)=>b.score-a.score||a.mid-b.mid||a.l.id.localeCompare(b.l.id));
   const n=Math.min(DETAIL_LIGHTS,list.length),head=i*8;
   data[head]=offset;data[head+1]=n;
   for(let j=0;j<n;j++){
    const {l}=list[j];data.set([...l.p,l.radius,...l.color,0],offset*4);offset+=2;
   }
   // Pathological overlap does not switch the remaining sources off.
   // Fold their low-frequency diffuse contribution into this cell.
   for(let j=n;j<list.length;j++){const {l,mid}=list[j],weight=.25*attenuation(mid,l.radius);for(let a=0;a<3;a++)data[head+4+a]+=l.color[a]*weight}
  }
  return {data,width,height,origin,dimensions,cell,sources:lights.length,occupied:bins.size,overflow};
 }
}


const sources=Array.from({length:2284},(_,i)=>({sourceId:'l'+i,x:20+(i%57)*1.3,y:10+(Math.floor(i/57)%40)*1.1,z:2+Math.floor(i/228)*.5,radius:5+i%3,power:.3+(i%11)*.19,color:['#ffffff','#ffcf88','#ffaa33'][i%3]}));
const scattered=Array.from({length:40},(_,i)=>({sourceId:'s'+i,x:i*8,y:10,z:3,radius:5,power:1,color:'#ffffff'}));
const fractional=Array.from({length:500},(_,i)=>({sourceId:'f'+i,x:-100+(i%20)*2.71,y:-5+Math.floor(i/20)*3.1,z:-15+(i%9)*1.3,radius:10.1+i%8,power:.4+(i%9)*.3,color:'#aaaaff'}));
for(const [lights,maxSize]of [[[],2048],[scattered,2048],[sources,2048],[fractional,512],[sources.slice(0,200),64]]){
 const expected=referenceGrid(lights,maxSize),actual=buildSpatialLightGrid(lights,maxSize);
 // Includes the exact detailed light ordering, overflow texels and
 // dimensions, not merely the number of sources.
 assert.deepEqual(actual,expected,'grid data and metadata must be bit-exact');
}

const map=W.newMap('light-grid-exact','Light grid exact',96,96);W.prepareBlocks(map);map.objects=[];
for(let x=8;x<56;x++)for(let y=8;y<32;y++)for(let z=0;z<4;z++)W.setBlock(map,x,y,z,z===3&&x%3===0?(y%7===0?'lava':y%3===0?'magma':'glowstone'):'stone');
W.setBlock(map,7,7,-.5,'glowstone',.5);W.setBlock(map,7,8,.5,'glass',.5);W.setBlock(map,7,8,1,'stone');
map.groups.push({id:'hidden-light',visible:false});map.blockGroups??={};map.blockGroups['9,10,3']='hidden-light';map.buildRevision=1;
function referenceBase(m,x,y,z){const c=m.blocks?.[Math.floor(x)+','+Math.floor(y)];if(!c)return null;for(const base of [Math.floor(z*2)/2,Math.floor(z*2)/2-.5])if(c[base]&&z>=base&&z<base+blockSize(m,x,y,base)-.00001)return base;return null;}
for(const x of [6.9,7,7.5,8,9,55.99,56])for(const y of [6.9,7,8.5])for(let i=-16;i<=64;i++)for(const epsilon of [0,-.00001,.00001,-.000001,.000001]){
 const z=i/16+epsilon;assert.equal(blockBase(map,x,y,z),referenceBase(map,x,y,z));
}
const space=lightSpace(map),expected=[];
for(const [k,column]of Object.entries(map.blocks)){
 const [x,y]=k.split(',').map(Number);
 for(const [base,kind]of Object.entries(column)){
  const def=W.BLOCKS[kind],z=+base,id=k+','+z;if(!def?.emissive||!W.activeCell(map,x,y)||space.hidden.has(map.blockGroups?.[id]))continue;
  const h=blockSize(map,x,y,z),position=exposedLightPosition(map,{x:x+.5,y:y+.5,z:z+h/2,h,liquid:kind==='lava'},space);
  if(position)expected.push({...position,renderPosition:{x:x+.5,y:y+.5,z:z+h/2},power:map.blockLighting?.power??1,radius:map.blockLighting?.radius??5,color:def.accent||def.top,block:true,owner:null,sourceId:'voxel:'+id,secondary:false});
 }
}
assert.deepEqual(blockLightSources(map,space),expected,'all exposed emitter records and enumeration order remain unchanged');
console.log('PASS: bit-exact spatial grids with dense overflow, original half-block boundary checks and exposed emitter order.');
