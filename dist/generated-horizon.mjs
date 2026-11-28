import {activeCell} from './chunk-index.mjs';
import {groundChunkDescriptor} from './ground-rectangles.mjs';
import {hasGeneratedTerrain,sampleGeneratedTerrain} from './terrain-generator.mjs';
import {groundAt} from './blocks.mjs';
const dirs=[[1,0],[-1,0],[0,1],[0,-1]],id=(x,y)=>x+','+y;
// Use exact one-cell samples in the ring adjacent to the detailed region.
// Farther out, each quadtree tile is sampled on a 4x4 grid. Each step owns
// only the wall to a higher neighbor at its *displayed* elevation.
export function generatedHorizonPlan(map,region,tiles,edits,chunks){
 const rects=[],walls=[],owners=new Map(),winter=map.environment?.season==='winter';
 for(const t of tiles){
  const x=t.x*16,y=t.y*16,w=Math.min(t.size*16,map.width-x),d=Math.min(t.size*16,map.height-y),step=t.exact?1:t.size*4;
  const tile={x,y,w,d,step,cols:Math.ceil(w/step),values:[]};
  if(t.exact){const entry=groundChunkDescriptor(map,t.x,t.y,edits);if(!entry)continue;rects.push(...entry.rects);}
  else for(let j=0;j<d;j+=step)for(let i=0;i<w;i+=step){
   const rw=Math.min(step,w-i),rd=Math.min(step,d-j),p=sampleGeneratedTerrain(map.terrainGenerator,x+i+rw/2,y+j+rd/2);
   const a={x:x+i,y:y+j,w:rw,d:rd,height:p.height,paint:p.material==='stone'?'#ffffff':'',type:p.material==='sand'?4:p.material==='snow'||winter?3:p.material==='stone'?1:0,water:p.water};
   tile.values.push(p.height);rects.push(a);
  }
  for(let cy=t.y;cy<t.y+t.size;cy++)for(let cx=t.x;cx<t.x+t.size;cx++)owners.set(id(cx,cy),tile);
 }
 const neighbor=(x,y,axis)=>{
  if(!activeCell(map,x,y))return {height:null,length:1};
  if(region.cell(x,y))return {height:groundAt(map,x,y),length:1};
  const t=owners.get(id(Math.floor(x/16),Math.floor(y/16)));
  if(!t)return {height:null,length:1};
  if(t.step===1)return {height:groundAt(map,x,y),length:1};
  const a=Math.floor((x-t.x)/t.step),b=Math.floor((y-t.y)/t.step);
  return {height:t.values[b*t.cols+a],length:axis==='x'?Math.min(t.x+(a+1)*t.step,t.x+t.w)-x:Math.min(t.y+(b+1)*t.step,t.y+t.d)-y};
 };
 for(const r of rects)for(const [dx,dy]of dirs){
  const length=dx?r.d:r.w,x=dx?(dx>0?r.x+r.w-1:r.x):r.x,y=dy?(dy>0?r.y+r.d-1:r.y):r.y;
  let start=0,prev=null;
  const flush=end=>{if(prev===null||prev<=r.height||end<=start)return;const mid=(start+end)/2;walls.push({x:dx?x+.5+dx*.5:x+mid,y:dy?y+.5+dy*.5:y+mid,z:(r.height+prev)/2,h:prev-r.height,w:end-start,dx,dy})};
  for(let i=0;i<length;){const q=neighbor(x+dx+(dy?i:0),y+dy+(dx?i:0),dx?'y':'x');if(q.height!==prev){flush(i);start=i;prev=q.height}i+=Math.max(1,Math.min(length-i,q.length));}
  flush(length);
 }
 return {rects,tiles,walls,chunks};
}
