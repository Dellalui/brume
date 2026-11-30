// The packed forest is drawn by the vertex shader: a Three raycaster only
// sees its unit quad. Pick logical voxels using the same resident tree
// columns as projectile collision, without generating trees on hover.
import {visitResidentTreeColumn} from './resident-voxel-collision.mjs';
import {VOXEL_MATERIALS,packedOpaqueKind} from './voxel-sector-meshing.mjs';
const EPS=1e-7;
const treeKinds=new Set(['conifer','deciduous','tropical','savanna']);
function boxEntry(origin,d,x,y,z,height,reach){
 let entry=0,exit=reach,axis='z',sign=1,leave=Infinity;
 for(const [a,lo,hi]of [['x',x,x+1],['y',y,y+1],['z',z,z+height]]){
  if(Math.abs(d[a])<EPS){if(origin[a]<lo-EPS||origin[a]>=hi-EPS)return null;continue;}
  const t0=(lo-origin[a])/d[a],t1=(hi-origin[a])/d[a],near=Math.min(t0,t1),far=Math.max(t0,t1);
  if(near>=entry-EPS){entry=Math.max(entry,near);axis=a;sign=-Math.sign(d[a]);}
  leave=Math.min(leave,far);exit=Math.min(exit,far);
  if(exit<entry-EPS)return null;
 }
 if(entry>reach+EPS||leave<=entry+EPS)return null;
 const normal={x:0,y:0,z:0};normal[axis]=sign;
 return {distance:Math.max(0,entry),normal};
}
export function traceConstructionVoxelAim(map,origin,d,reach,W,{slice=Infinity,blockHeight=1,region=null}={}){
 if(![origin.x,origin.y,origin.z,d.x,d.y,d.z,reach].every(Number.isFinite)||reach<=0||Math.hypot(d.x,d.y,d.z)<EPS)return null;
 const sx=Math.sign(d.x),sy=Math.sign(d.y),stepX=sx?1/Math.abs(d.x):Infinity,stepY=sy?1/Math.abs(d.y):Infinity;
 let x=Math.floor(origin.x+sx*EPS),y=Math.floor(origin.y+sy*EPS),t=0,best=null;
 let nx=sx?Math.max(0,((sx>0?x+1:x)-origin.x)/d.x):Infinity,ny=sy?Math.max(0,((sy>0?y+1:y)-origin.y)/d.y):Infinity;
 const hidden=new Set((map.groups||[]).filter(g=>g.visible===false).map(g=>g.id));
 function consider(z,h,material,site=null){
  const hit=boxEntry(origin,d,x,y,z,h,reach);
  if(!hit||hit.distance<t-EPS||hit.distance>Math.min(nx,ny,reach)+EPS)return;
  // Stored blocks override implicit foliage at overlapping coordinates.
  if(best&&(hit.distance>best.distance+EPS||Math.abs(hit.distance-best.distance)<=EPS&&(!best.point.naturalTree||site&&best.point.material!=='treeleaves'&&best.point.material!=='darktreeleaves')))return;
  const {distance,normal}=hit,px=origin.x+d.x*distance,py=origin.y+d.y*distance,pz=origin.z+d.z*distance;
  // Templates compress consecutive blocks into a same-material vertical
  // run. Original storage pairs half slots from its bottom; recover the
  // single block at the point just inside the selected face.
  const inside=Math.max(z,Math.min(z+h-EPS*4,pz+d.z*EPS*4));
  const base=site?z+Math.floor(inside-z+EPS):z,height=site?Math.min(1,z+h-base):h;
  const block={x,y,z:base};
  const point={x:px,y:py,z:pz,normal,block,blockHeight:height,material,
   adjacent:{x:x+normal.x,y:y+normal.y,z:normal.z>0?base+height:normal.z<0?base-blockHeight:base},...(site?{naturalTree:site}:{})};
  best={distance,point};
 }
 const limit=Math.ceil(reach*(Math.abs(d.x)+Math.abs(d.y)))+5;
 for(let n=0;n<limit&&t<=reach+EPS;n++){
  const end=Math.min(reach,nx,ny);
  if(W.activeCell(map,x,y)){
   const key=x+','+y;
   // These are also the kinds represented by distant packed construction.
   // Ordinary near relief remains raycastable, including special forms.
   if(!region||region.cell(x,y)||!map.fog?.includes(key)){
    for(const [base,material]of Object.entries(map.blocks?.[key]||{})){
     const z=Number(base),h=W.blockSize(map,x,y,z);
     if(packedOpaqueKind(material)&&z+h<=slice+EPS&&!hidden.has(map.blockGroups?.[key+','+base]))consider(z,h,material);
    }
    const a=origin.z+d.z*t,b=origin.z+d.z*end;
    visitResidentTreeColumn(map,x,y,Math.min(a,b),Math.max(a,b),(z,h,site,materialId)=>{
     if(!treeKinds.has(site.kind))return;
     const material=VOXEL_MATERIALS[materialId];if(!material)return;
     // Buried roots are not construction targets. The exact ground ray
     // separately resolves the visible soil surface before the tree.
     if(z+h<=W.groundAt(map,x,y)+EPS)return;
     consider(z,h,material,site);
    });
   }
  }
  if(best&&best.distance<=end+EPS)return best;
  if(end>=reach-EPS)break;
  const cx=nx<=end+EPS,cy=ny<=end+EPS;if(!cx&&!cy)break;
  if(cx){x+=sx;nx+=stepX;}if(cy){y+=sy;ny+=stepY;}t=end;
 }
 return best;
}
