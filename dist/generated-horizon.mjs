import {activeCell} from './chunk-index.mjs';
import {groundChunkDescriptor} from './ground-rectangles.mjs';
import {sampleSmoothHeight} from './terrain-generator.mjs';
import {groundAt} from './blocks.mjs';
const dirs=[[1,0],[-1,0],[0,1],[0,-1]],id=(x,y)=>x+','+y;
const typeAt=(h,winter)=>h<=.5?4:h>=20||winter?3:h>=15?1:0;
const colorAt=t=>[1,1,1];
const smoothCache=new WeakMap();
function cachedHeight(g,x,y){let c=smoothCache.get(g);if(!c){c=new Map();smoothCache.set(g,c)}const k=id(x,y);if(c.has(k))return c.get(k);const h=sampleSmoothHeight(g,x,y);if(c.size>=180000)c.delete(c.keys().next().value);c.set(k,h);return h;}
export function terrainLodStep(size,quality='1'){
 // Powers of two keep adjacent grids aligned; even the coarsest tile
 // retains eight subdivisions per side at normal quality.
 const high=quality==='2'||quality==='3'||quality==='max';return Math.max(1,size*(quality==='0.5'?4:high?1:quality==='1.5'&&size<=4?1:2));
}
export function clipWaterTriangle(triangle,level=0){
 const poly=[];
 for(let i=0;i<3;i++){
  const a=triangle[i],b=triangle[(i+1)%3],inside=a[1]<level,next=b[1]<level;
  if(inside)poly.push([a[0],level+.002,a[2]]);
  if(inside!==next){const t=(level-a[1])/(b[1]-a[1]);poly.push([a[0]+(b[0]-a[0])*t,level+.002,a[2]+(b[2]-a[2])*t]);}
 }
 const out=[];
 for(let i=1;i+1<poly.length;i++){
  const a=poly[0],b=poly[i],c=poly[i+1],area=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
  if(area>1e-10)out.push(...a,...b,...c);
 }
 return out;
}
// Exact chunks keep voxel geometry; remaining tiles share a continuous
// elevation field. At mixed resolutions the coarse cell explicitly splits
// its edge at the fine grid's vertices (no T-junctions or overlapping skirts).
export function generatedHorizonPlan(map,region,tiles,edits,chunks,quality='1'){
 const rects=[],walls=[],owners=new Map(),winter=map.environment?.season==='winter';
 const positions=[],indices=[],types=[],colors=[],seamPositions=[],waterPositions=[],waterDepths=[],vertices=new Map();
 const ox=region.origin.x,oy=region.origin.y;
 for(const t of tiles){
  const x=t.x*16,y=t.y*16,w=Math.min(t.size*16,map.width-x),d=Math.min(t.size*16,map.height-y);
  const tile={x,y,w,d,step:t.exact||t.transition?1:terrainLodStep(t.size,quality),exact:t.exact};
  if(t.exact){const entry=groundChunkDescriptor(map,t.x,t.y,edits);if(!entry)continue;rects.push(...entry.rects);}
  for(let cy=t.y;cy<t.y+t.size;cy++)for(let cx=t.x;cx<t.x+t.size;cx++)owners.set(id(cx,cy),tile);
 }
 const owner=(x,y)=>owners.get(id(Math.floor(x/16),Math.floor(y/16)));
 const vertex=(x,y)=>{
  const k=id(x,y);if(vertices.has(k))return vertices.get(k);
  let h=cachedHeight(map.terrainGenerator,x,y),sum=0,n=0;
  for(const dx of [-.25,.25])for(const dy of [-.25,.25]){
   const px=x+dx,py=y+dy;
   if(activeCell(map,px,py)&&(region.cell(px,py)||owner(px,py)?.exact)){sum+=groundAt(map,px,py);n++}
  }
  if(n)h=(h+sum)/(n+1);
  const i=positions.length/3,type=typeAt(h,winter);
  positions.push(x-ox,h,y-oy);types.push(type);colors.push(...colorAt(type));vertices.set(k,i);return i;
 };
 const point=i=>positions.slice(i*3,i*3+3);
 function triangle(a,b,c){indices.push(a,b,c);}
 function waterTriangle(a,b,c){
  for(const i of [a,b,c]){const p=point(i);waterPositions.push(p[0],.002,p[2]);waterDepths.push(-p[1]);}
 }
 // Fully deep tiles retain a single quad. Coastal cells carry the
 // actual piecewise-linear bathymetry so shallow colors follow the shore.
 function waterCover(x,y,w,d){const a=x-ox,b=y-oy,c=a+w,e=b+d,h=.002;waterPositions.push(a,h,b,a,h,e,c,h,e,a,h,b,c,h,e,c,h,b);waterDepths.push(8,8,8,8,8,8);}
 // For exact surfaces, the old lower-cell ownership remains unchanged.
 // The only exception is a smooth neighbor: its edge builds the seam.
 for(const r of rects)for(const [dx,dy]of dirs){
  const length=dx?r.d:r.w,x=dx?(dx>0?r.x+r.w-1:r.x):r.x,y=dy?(dy>0?r.y+r.d-1:r.y):r.y;
  let start=0,prev=null;
  const flush=end=>{if(prev===null||prev<=r.height||end<=start)return;const mid=(start+end)/2;walls.push({x:dx?x+.5+dx*.5:x+mid,y:dy?y+.5+dy*.5:y+mid,z:(r.height+prev)/2,h:prev-r.height,w:end-start,dx,dy})};
  for(let i=0;i<length;i++){
   const nx=x+dx+(dy?i:0),ny=y+dy+(dx?i:0);
   const high=activeCell(map,nx,ny)&&(region.cell(nx,ny)||owner(nx,ny)?.exact)?groundAt(map,nx,ny):null;
   if(high!==prev){flush(i);start=i;prev=high}
  }
  flush(length);
 }
 function seam(a,b,height){
  const p=point(a),q=point(b),da=p[1]-height,db=q[1]-height;
  // Split at crossings so there are no twisted or reversed quads.
  function strip(u,v){
   const d=(u[1]+v[1])/2-height;if(Math.abs(d)<1e-10)return;
   const l=[u[0],height,u[2]],r=[v[0],height,v[2]];
   const tris=d>0?[u,l,r,u,r,v]:[u,r,l,u,v,r];
   for(const p of tris)seamPositions.push(...p);
  }
  if(da*db<0){const t=da/(da-db),m=[p[0]+(q[0]-p[0])*t,height,p[2]+(q[2]-p[2])*t];strip(p,m);strip(m,q)}
  else strip(p,q);
 }
 // Edges are traversed clockwise in x/z, giving an upward normal.
 function edge(tile,x0,y0,x1,y1,dx,dy,external){
  const len=Math.abs(x1-x0)+Math.abs(y1-y0),sx=Math.sign(x1-x0),sy=Math.sign(y1-y0);
  const out=[vertex(x0,y0)];
  if(!external){out.push(vertex(x1,y1));return out}
  let a=0;
  while(a<len){
   const mx=x0+sx*(a+.5)+dx*.5,my=y0+sy*(a+.5)+dy*.5;
   const n=owner(mx,my),resident=region.cell(mx,my)&&activeCell(map,mx,my),exact=resident||n?.exact;
   // Tile coordinates and strides are globally aligned. Partial map
   // edges use the actual tile end, not an extrapolated grid point.
   const step=exact?1:Math.min(tile.step,n?.step||tile.step),coord=sx?x0+sx*a:y0+sy*a;
   const mod=((coord%step)+step)%step,advance=(sx+sy)>0?(mod?step-mod:step):(mod||step);
   const b=Math.min(len,a+advance),next=vertex(x0+sx*b,y0+sy*b);
   if(exact)seam(out.at(-1),next,groundAt(map,mx,my));
   out.push(next);a=b;
  }
  return out;
 }
 for(const tile of new Set(owners.values())){
  if(tile.exact)continue;
  const {x,y,w,d,step}=tile;
  let wet=false,deep=true;const wetTriangles=[];
  for(let j=y;j<y+d;j+=step)for(let i=x;i<x+w;i+=step){
   const a=Math.min(i+step,x+w),b=Math.min(j+step,y+d),center=vertex((i+a)/2,(j+b)/2);
   const ring=[...edge(tile,i,j,i,b,-1,0,i===x).slice(0,-1),...edge(tile,i,b,a,b,0,1,b===y+d).slice(0,-1),...edge(tile,a,b,a,j,1,0,a===x+w).slice(0,-1),...edge(tile,a,j,i,j,0,-1,j===y).slice(0,-1)];
   const planar=ring.length===4&&Math.abs(positions[center*3+1]-(positions[ring[0]*3+1]+positions[ring[1]*3+1]+positions[ring[2]*3+1]+positions[ring[3]*3+1])/4)<.14;
   function face(u,v,w){triangle(u,v,w);const h=Math.min(positions[u*3+1],positions[v*3+1],positions[w*3+1]);if(h<0){wet=true;wetTriangles.push(u,v,w);}}
   if(planar){face(ring[0],ring[1],ring[2]);face(ring[0],ring[2],ring[3]);}
   else for(let k=0;k<ring.length;k++)face(center,ring[k],ring[(k+1)%ring.length]);
   deep&&=ring.every(i=>positions[i*3+1]<=-4)&&positions[center*3+1]<=-4;
  }
  if(wet){if(deep)waterCover(x,y,w,d);else for(let i=0;i<wetTriangles.length;i+=3)waterTriangle(wetTriangles[i],wetTriangles[i+1],wetTriangles[i+2]);}
 }
 return {rects,tiles,walls,chunks,smooth:{positions,indices,types,colors,seamPositions,waterPositions,waterDepths}};
}
