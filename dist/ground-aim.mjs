// Exact heightfield picking for short construction rays. Natural soil is
// implicit in each column; its rendered rectangles and cliff faces are
// not the editing authority. Only columns crossed by the ray are sampled.
const EPS=1e-7;
export function traceGroundAim(map,origin,direction,reach,W,region=null){
 if(![origin.x,origin.y,origin.z,direction.x,direction.y,direction.z,reach].every(Number.isFinite)||reach<0)return null;
 const d=direction,sx=Math.sign(d.x),sy=Math.sign(d.y),stepX=sx?1/Math.abs(d.x):Infinity,stepY=sy?1/Math.abs(d.y):Infinity;
 let x=Math.floor(origin.x+sx*EPS),y=Math.floor(origin.y+sy*EPS),t=0,enteredX=false,enteredY=false;
 let nx=sx?Math.max(0,((sx>0?x+1:x)-origin.x)/d.x):Infinity,ny=sy?Math.max(0,((sy>0?y+1:y)-origin.y)/d.y):Infinity;
 const low=W.minBlockHeight(map);
 const samples=new Map(),sample=(a,b)=>{
  const key=a+','+b;if(samples.has(key))return samples.get(key);
  const h=W.activeCell(map,a,b)?W.groundAt(map,a,b):null;samples.set(key,h);return h;
 };
 const resident=(a,b)=>!region||region.cell(a,b);
 const point=(distance,normal,base)=>{
  const px=normal.x?(normal.x<0?x:x+1):origin.x+d.x*distance;
  const py=normal.y?(normal.y<0?y:y+1):origin.y+d.y*distance;
  const pz=normal.z?sample(x,y):origin.z+d.z*distance;
  return {distance,point:{x:px,y:py,z:pz,ground:true,normal,groundCell:{x,y,z:base},adjacent:{x:x+normal.x,y:y+normal.y,z:normal.z?pz:base}}};
 };
 const limit=Math.ceil(reach*(Math.abs(d.x)+Math.abs(d.y)))+5;
 for(let n=0;n<limit&&t<=reach+EPS;n++){
  const height=sample(x,y),end=Math.min(reach,nx,ny),at=origin.z+d.z*t;
  if(Number.isFinite(height)&&height>=low){
   // A side exists only where a resident lower active cell owns the
   // exposed wall. At corners prefer a real face, not a phantom diagonal.
   if(at>=low-EPS&&at<height-EPS){
    const candidates=[];
    if(enteredX)candidates.push([x-sx,y,{x:-sx,y:0,z:0}]);
    if(enteredY)candidates.push([x,y-sy,{x:0,y:-sy,z:0}]);
    for(const [a,b,normal]of candidates){
     const previous=sample(a,b);
     if(Number.isFinite(previous)&&resident(a,b)&&at>=previous-EPS)
      return point(Math.max(0,t),normal,Math.max(low,Math.floor(at)));
    }
   }
   if(d.z< -EPS&&resident(x,y)){
    const top=(height-origin.z)/d.z;
    if(top>=t-EPS&&top<=end+EPS&&top>=0&&top<=reach)
     return point(top,{x:0,y:0,z:1},Math.ceil(height)-1);
   }
  }
  if(t>=reach||Math.min(nx,ny)>reach)break;
  enteredX=nx<=end+EPS;enteredY=ny<=end+EPS;
  if(!enteredX&&!enteredY)break;
  if(enteredX){x+=sx;nx+=stepX}
  if(enteredY){y+=sy;ny+=stepY}
  t=end;
 }
 return null;
}
