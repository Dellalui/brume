// Experimental voxel tree: one deterministic volume, one greedy surface.
// Coordinates use the growth graph convention: x/y horizontal, z vertical.
const key=(x,y,z)=>x+','+y+','+z;
export function voxelTree(graph,clusters,{step=.5,density=.8,seed=0}={}){
 const cells=new Map(),put=(x,y,z,m)=>{const k=key(x,y,z);if(m===0||!cells.has(k))cells.set(k,{x,y,z,m})};
 const hash=(x,y,z)=>{let n=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791)^seed;n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296};
 const cell=n=>Math.floor(n/step);
 for(const n of graph){
  const p=graph[n[4]]||n,d=Math.hypot(n[0]-p[0],n[1]-p[1],n[2]-p[2]),count=Math.max(1,Math.ceil(d/step*3));
  let prev=null;
  for(let i=0;i<=count;i++){
   const t=i/count,q=[0,1,2].map(a=>cell(p[a]+(n[a]-p[a])*t));
   if(prev){const v=prev.slice();for(let a=0;a<3;a++)while(v[a]!==q[a]){v[a]+=Math.sign(q[a]-v[a]);put(...v,0)}}
   put(...q,0);prev=q;
   const r=p[3]+(n[3]-p[3])*t;if(r>step*.65)for(const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]])put(q[0]+x,q[1]+y,q[2],0);
  }
 }
 for(const c of clusters){
  const {x,y,z,rx,ry,rz}=c;if(![x,y,z,rx,ry,rz].every(Number.isFinite)||Math.min(rx,ry,rz)<=0)continue;
  for(let k=cell(z-rz);k<=cell(z+rz);k++)for(let j=cell(y-ry);j<=cell(y+ry);j++)for(let i=cell(x-rx);i<=cell(x+rx);i++){
   const d=((i+.5)*step-x)**2/rx**2+((j+.5)*step-y)**2/ry**2+((k+.5)*step-z)**2/rz**2;
   if(d<=1&&(d<.60||hash(i,j,k)<density))put(i,j,k,1);
  }
 }
 return cells;
}
export function greedyTreeFaces(cells,step=.5){
 const planes=new Map();
 for(const c of cells.values())for(let a=0;a<3;a++)for(const sign of [-1,1]){
  const p=[c.x,c.y,c.z],n=p.slice();n[a]+=sign;
  if(cells.has(key(...n)))continue;
  const u=(a+1)%3,v=(a+2)%3,plane=p[a]+(sign>0?1:0),id=[a,sign,plane,c.m].join(',');
  if(!planes.has(id))planes.set(id,new Set());planes.get(id).add(p[u]+','+p[v]);
 }
 const faces=[];
 for(const [id,mask] of planes){
  const [a,sign,plane,m]=id.split(',').map(Number),u=(a+1)%3,v=(a+2)%3;
  while(mask.size){
   const [x,y]=mask.values().next().value.split(',').map(Number);let w=1,h=1;
   while(mask.has((x+w)+','+y))w++;
   outer:while(true){for(let i=0;i<w;i++)if(!mask.has((x+i)+','+(y+h)))break outer;h++}
   for(let j=0;j<h;j++)for(let i=0;i<w;i++)mask.delete((x+i)+','+(y+j));
   const points=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([i,j])=>{const p=[];p[a]=plane*step;p[u]=i*step;p[v]=j*step;return p});
   if(sign<0)points.reverse();faces.push({points,m,axis:a,sign});
  }
 }
 return faces;
}
