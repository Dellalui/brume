import {markSparseKey} from './sparse-history.mjs';
import {minBlockHeight,maxBlockHeight,minFlyHeight,maxFlyHeight} from './vertical-limits.mjs';
// Fictional construction-mode projectiles. Continuous collision with live world geometry.
import {RECIPE_PRESETS,normalizeLayers,recipeDuration,SHAPES} from './effect-recipes.mjs';
import {shotDistance,traceProjectile} from './projectile-collision.mjs';
import {activeRiftProtection,shieldStopsShot,shieldProtects,shieldEntry} from './rift-shield.mjs';
import {riftVolumeExit,translateRiftVolume} from './rift-transfer.mjs';
import {riftOptions} from './rift-portals.mjs';
import {portalSegmentCrossing,portalPassageAllowed,portalApertureRay,portalActive,normalizePortalConfig} from './portals.mjs';
import {feedbackSettings} from './impact-feedback.mjs';
import {impactVisualRadius,MAX_VISUAL_SCALE} from './vfx-dimensions.mjs';
import {normalizeTerrainProfile,terrainStyle,excavationDepth,debrisMotion} from './impact-terrain-style.mjs';
import {damageableTree,treeImpactHits,cutTreeGraph,resizeDamagedTree} from './tree-damage.mjs';
import {removeUnsupportedTrees} from './tree-support.mjs';
import {materializeNaturalImpactSite} from './natural-forest.mjs';
export const PRESETS=RECIPE_PRESETS;
export const FLIGHT_STYLES=Object.freeze([['orb','Orbe et traînée'],['ribbon','Traînée lumineuse continue'],['beads','Chapelet de boules'],['bare','Boule seule']]);
// Bounded construction-game edits. Larger radius increases the edit budget,
// without altering the established limit for normal-sized impacts.
export const MAX_RADIUS=24,BASE_IMPACT_REMOVALS=512,MAX_REMOVALS=8192,IMPACT_MS=3000;
export const impactRemovalLimit=radius=>Math.min(MAX_REMOVALS,Math.floor(BASE_IMPACT_REMOVALS*Math.max(1,(Math.min(MAX_RADIUS,Math.max(1,radius))/6)**2)));
export function throwConfig(item){
 const preset=PRESETS.find(p=>p.id===item?.preset)||PRESETS[0];
 item={...preset.settings,...item};const portalTransfer=item.portalTransfer===true;
 const power=Number.isFinite(Number(item?.power))?Math.max(1,Math.min(MAX_RADIUS,Math.round(Number(item.power)))):3;
 const visualScale=Number.isFinite(Number(item?.visualScale))?Math.max(.75,Math.min(MAX_VISUAL_SCALE,Number(item.visualScale))):1.25;
 const damageStrength=Number.isFinite(Number(item.damageStrength))?Math.max(.25,Math.min(8,Number(item.damageStrength))):1;
 const impactDelay=item.impactDelay!=null&&item.impactDelay!==''&&Number.isFinite(Number(item.impactDelay))?Math.max(0,Math.min(30,Number(item.impactDelay))):0;
 const range=Number.isFinite(Number(item?.range))?Math.max(0,Number(item.range)):48;
 const speed=Number.isFinite(Number(item?.speed))?Math.max(.1,Math.min(300,Number(item.speed))):30;
 const layers=normalizeLayers(item?.layers??preset.layers);
 const flightStyle=FLIGHT_STYLES.some(([id])=>id===item?.flightStyle)?item.flightStyle:'orb',flightColor=/^#[0-9a-f]{6}$/i.test(item?.flightColor||'')?item.flightColor:layers.find(l=>l.enabled)?.color||preset.color;
 const trailLength=Number.isFinite(Number(item?.trailLength))?Math.max(0,Math.min(24,Number(item.trailLength))):5,flightSize=Number.isFinite(Number(item?.flightSize))?Math.max(.25,Math.min(3,Number(item.flightSize))):1;
 const damageShape=SHAPES.some(s=>s.id===item?.damageShape)?item.damageShape:layers.find(l=>l.enabled)?.shape||'sphere';
 const terrainProfile=normalizeTerrainProfile(item.terrainProfile),groundStyle=terrainStyle(terrainProfile,preset.id,layers.find(l=>l.enabled)?.kind);
 return {...preset,id:portalTransfer?'rift-transfer':preset.id,...feedbackSettings(item),name:String(item?.name||preset.name),power,radius:power,damageStrength,impactDelay:portalTransfer?0:impactDelay,portalTransfer,...(portalTransfer?riftOptions(item):{}),debrisEnabled:!portalTransfer&&item.debrisEnabled!==false,damageShape,terrainProfile,groundStyle,flightStyle,flightColor,trailLength,flightSize,portalTravelKind:item.portalTravelKind==='spell'?'spell':'projectile',destroy:!portalTransfer&&item?.destroy!==false,visualScale,range,speed,layers,duration:recipeDuration(layers),visualQuality:item?.visualQuality==='high'?'high':'auto'};
}
export function throwDistance(from,to){return Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z)}
export function inThrowRange(from,to,item){const range=throwConfig(item).range;return range===0||throwDistance(from,to)<=range+1e-6}
export function distanceToBox(point,x,y,z,w,d,h,angle=0){
 const dx=point.x-x-w/2,dy=point.y-y-d/2,c=Math.cos(angle),s=Math.sin(angle);
 const lx=dx*c+dy*s,ly=-dx*s+dy*c;
 return Math.hypot(Math.max(0,Math.abs(lx)-w/2),Math.max(0,Math.abs(ly)-d/2),Math.max(z-point.z,point.z-z-h,0));
}
// Airborne portal endpoints and transiting rays are valid within the fly envelope,
// even above the maximum editable voxel altitude. Ordinary impacts keep their limits.
export function validRiftFlightPoint(map,point,W){return !!point&&[point.x,point.y,point.z].every(Number.isFinite)&&point.z>=minFlyHeight(map)+.19&&point.z<=maxFlyHeight(map)-.19&&W.activeCell(map,point.x,point.y);}
export function validImpact(map,point,W){
 return !!point&&[point.x,point.y,point.z].every(Number.isFinite)&&point.z>=minBlockHeight(map)-.01&&point.z<=maxBlockHeight(map)+.01&&W.activeCell(map,point.x,point.y);
}
// Gameplay resistance in arbitrary power units; no real-world explosive model.
export const MATERIAL_HARDNESS=Object.freeze({grass:.6,dirt:.6,sand:.35,gravel:.8,clay:.9,snow:.25,mud:.4,stone:1.5,cobble:1.4,granite:2.8,marble:2.2,slate:1.8,coal:1.6,iron:3,copper:2.4,gold:2,crystal:2.5,oak:1.2,pinewood:1,birchwood:1,planks:.8,darkplanks:.8,paleplanks:.8,brick:1.6,stonebrick:2,sandstone:1.1,tile:.9,leaves:.2,darkleaves:.2,hay:.2,cactus:.5,ice:.7,glass:.35,water:.15,lava:.15,basalt:3,infernal:2.5,ash:.3,magma:2,obsidian:5,soul:.6,hellbrick:2.5,glowstone:1.2});
export function materialHardness(material){return MATERIAL_HARDNESS[material]??1.2}
// Game-space volumes, independent of visualScale and secondary VFX layers.
const EPS=1e-7,BIN=8;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
function boxInfo(point,x,y,z,w,d,h,angle=0){
 const c=angle?Math.cos(angle):1,s=angle?Math.sin(angle):0,cx=x+w/2,cy=y+d/2;
 const dx=point.x-cx,dy=point.y-cy,lx=dx*c+dy*s,ly=-dx*s+dy*c;
 const qx=Math.max(0,Math.abs(lx)-w/2),qy=Math.max(0,Math.abs(ly)-d/2),qz=Math.max(z-point.z,point.z-z-h,0);
 return {x,y,z,w,d,h,c,s,cx,cy,lx,ly,qx,qy,qz,dx,dy};
}
function volumeDistance(point,b,shape,r){
 const {qx,qy,qz,lx,ly,c,s,dx,dy,w,d,z,h}=b,lo=z-point.z,hi=lo+h;
 if(shape==='sphere'){const squared=qx*qx+qy*qy+qz*qz;return squared>r*r?Infinity:Math.sqrt(squared)}
 const horizontal2=qx*qx+qy*qy;
 if(shape==='cube'){
  const ac=Math.abs(c),as=Math.abs(s),sum=ac+as;
  return Math.max(0,Math.abs(dx)-(w*ac+d*as)/2,Math.abs(dy)-(w*as+d*ac)/2,qx/sum,qy/sum,qz);
 }
 if(horizontal2>r*r)return Infinity;
 const horizontal=Math.sqrt(horizontal2);
 if(shape==='dome')return hi<=EPS?Infinity:Math.hypot(horizontal,Math.max(0,lo));
 if(shape==='column')return Math.max(horizontal/.65,qz);
 if(shape==='cone')return Math.max(qz,2*horizontal+Math.max(-r,lo),0);
 if(shape==='disc'||shape==='ring'){
  const halfHeight=Math.max(.25,r*.15);
  if(qz>=halfHeight)return Infinity;
  if(shape==='ring'&&Math.hypot(Math.abs(lx)+w/2,Math.abs(ly)+d/2)<=r*.55)return Infinity;
  return Math.max(horizontal,qz/Math.max(.15,halfHeight/r));
 }
 return Math.hypot(horizontal,qz);
}
export function impactVolumeDistance(point,shape,r,x,y,z,w=1,d=1,h=1,angle=0){
 return volumeDistance(point,boxInfo(point,x,y,z,w,d,h,angle),shape,r);
}
// One sparse XY index for the whole batch. Keep original object order for
// stable tie breaking, including large rotated placed blocks at bin edges.
function impactIndex(map,W){
 const locks=new Set((map.groups||[]).filter(g=>g.locked||g.protected).map(g=>g.id)),bins=new Map(),removed=new Set(),protectedColumns=new Set();
 if(locks.size)for(const [key,id]of Object.entries(map.blockGroups||{}))if(locks.has(id)){const end=key.lastIndexOf(',');if(end>0)protectedColumns.add(key.slice(0,end))}
 let order=0;
 for(const o of map.objects||[]){
  // Bounds are cheap; validating every distant tree graph is not. Only
  // validate tree graphs in the queried impact volume, below.
  if(o.type!=='block'&&o.type!=='tree')continue;
  const b=W.bounds(o);if(![b.x,b.y,b.w,b.h].every(Number.isFinite))continue;
  const entry={o,b,order:order++};
  for(let y=Math.max(0,Math.floor(b.y/BIN));y<=Math.min(Math.ceil(map.height/BIN)-1,Math.floor((b.y+b.h)/BIN));y++)
   for(let x=Math.max(0,Math.floor(b.x/BIN));x<=Math.min(Math.ceil(map.width/BIN)-1,Math.floor((b.x+b.w)/BIN));x++){const k=x+','+y;let list=bins.get(k);if(!list)bins.set(k,list=[]);list.push(entry)}
 }
 function query(x0,y0,x1,y1){
  const found=new Set();
  for(let y=Math.floor(y0/BIN);y<=Math.floor(y1/BIN);y++)for(let x=Math.floor(x0/BIN);x<=Math.floor(x1/BIN);x++)
   for(const entry of bins.get(x+','+y)||[]){const {o,b}=entry;if(!removed.has(o.id)&&b.x<=x1&&b.x+b.w>=x0&&b.y<=y1&&b.y+b.h>=y0)found.add(entry)}
  return [...found].sort((a,b)=>a.order-b.order);
 }
 const locked=o=>o.locked||o.protected||locks.has(o.group);
 function groundLocked(x,y){
  if(protectedColumns.has(x+','+y))return true;
  const point={x:x+.5,y:y+.5,z:0};
  return query(point.x,point.y,point.x,point.y).some(({o})=>o.type==='block'&&locked(o)&&distanceToBox(point,o.x,o.y,0,o.w??1,o.d??1,1,o.facing||0)===0);
 }
 return {locks,removed,query,locked,groundLocked};
}
// Cache occupancy only in columns visited by this small game-effect volume.
// The DDA traverses crossed XY cells, including half-height voxel intervals;
// a solid object contributes once, not once per crossed cell. These are
// arbitrary gameplay attenuation units, not physical blast simulation.
function createImpactSampler(map,point,W,index,placed,contact){
 const columns=new Map(),placedColumns=new Map(),placedById=placed.length>64?new Map(placed.map(v=>[v.id,v])):null;
 const sourceContains=b=>b.qx<=EPS&&b.qy<=EPS&&b.qz<=EPS;
 const records=(x,y)=>{
  const k=x+','+y;if(columns.has(k))return columns.get(k);
  const list=[];
  for(const [base,material]of Object.entries(map.blocks?.[k]||{})){
   const z=Number(base);if(!Number.isFinite(z)||!W.BLOCKS[material])continue;
   const id=k+','+z,h=W.blockSize(map,x,y,z),b=boxInfo(point,x,y,z,1,1,h);
   list.push({id,x,y,z,h,material,b,locked:index.locks.has(map.blockGroups?.[id]),solid:W.BLOCKS[material].solid!==false,source:sourceContains(b)&&!(contact?.kind==='voxel'&&contact.id===id),loss:materialHardness(material)*.35});
  }
  columns.set(k,list);return list;
 };
 function objectsAt(x,y){
  const k=x+','+y;if(!placedColumns.has(k)){const local=placedById?index.query(x-EPS,y-EPS,x+1+EPS,y+1+EPS).map(e=>placedById.get(e.o.id)).filter(Boolean):placed;placedColumns.set(k,local.filter(v=>v.bounds.x<x+1+EPS&&v.bounds.x+v.bounds.w>x-EPS&&v.bounds.y<y+1+EPS&&v.bounds.y+v.bounds.h>y-EPS));}return placedColumns.get(k);
 }
 function crossesPlaced(v,dx,dy,dz){
  const b=v.b,velX=dx*b.c+dy*b.s,velY=-dx*b.s+dy*b.c;
  let lo=EPS,hi=1-EPS;
  for(const [p,d,min,max]of [[b.lx,velX,-b.w/2,b.w/2],[b.ly,velY,-b.d/2,b.d/2],[point.z,dz,b.z,b.z+b.h]]){
   if(Math.abs(d)<EPS){if(p<=min+EPS||p>=max-EPS)return false;continue}
   const a=(min-p)/d,c=(max-p)/d;lo=Math.max(lo,Math.min(a,c));hi=Math.min(hi,Math.max(a,c));if(hi-lo<=EPS)return false;
  }
  return true;
 }
 function shielded(target,maxLoss){
  const dx=target.tx-point.x,dy=target.ty-point.y,dz=target.tz-point.z;
  if(Math.abs(dx)+Math.abs(dy)+Math.abs(dz)<EPS)return false;
  let x=Math.floor(point.x),y=Math.floor(point.y),t=0,loss=0;
  const sx=Math.sign(dx),sy=Math.sign(dy),stepX=dx?1/Math.abs(dx):Infinity,stepY=dy?1/Math.abs(dy):Infinity;
  let nextX=dx?((dx>0?x+1:x)-point.x)/dx:Infinity,nextY=dy?((dy>0?y+1:y)-point.y)/dy:Infinity;
  const seen=placed.length?new Set():null,limit=Math.abs(Math.floor(target.tx)-x)+Math.abs(Math.floor(target.ty)-y)+3;
  for(let n=0;n<limit;n++){
   const end=Math.min(1,nextX,nextY),a=Math.max(t,EPS),b=Math.min(end,1-EPS);
   if(b>a+EPS){
    const za=point.z+dz*a,zb=point.z+dz*b,low=Math.min(za,zb),high=Math.max(za,zb);
    for(const v of records(x,y)){
     if(v.source||v.id===target.voxelId||!v.solid||low>=v.z+v.h-EPS||high<=v.z+EPS)continue;
     if(v.locked)return true;loss+=v.loss;if(loss>maxLoss+EPS)return true;
    }
    if(seen)for(const v of objectsAt(x,y)){
     if(v.source||v.id===target.objectId||!v.solid||seen.has(v.id))continue;
     seen.add(v.id);if(!crossesPlaced(v,dx,dy,dz))continue;
     if(v.locked)return true;loss+=v.loss;if(loss>maxLoss+EPS)return true;
    }
   }
   if(end>=1-EPS)return false;
   const crossX=nextX<=end+EPS,crossY=nextY<=end+EPS;
   if(crossX){x+=sx;nextX+=stepX}if(crossY){y+=sy;nextY+=stepY}t=end;
  }
  return false;
 }
 return {records,shielded};
}
export function planImpact(map,point,item,W,shared=null){
 const cfg=throwConfig(item),plan={voxels:[],objects:[],ground:[],trees:[],protectedCount:0,resistedCount:0,limited:false};
 if(!cfg.destroy||!validImpact(map,point,W))return plan;
 const shield=activeRiftProtection(map,item?.shieldLevel??map.editLevel??0);
 const index=shared||impactIndex(map,W),candidates=[],r=cfg.radius,shape=cfg.damageShape,contact=item?.contact;
 const groundHit=contact?.kind==='ground'&&Array.isArray(contact.cell)&&contact.cell.length===2&&contact.cell.every(Number.isInteger)&&W.activeCell(map,...contact.cell);
 const hitGround=groundHit?W.groundAt(map,...contact.cell):null,lateralGround=groundHit&&point.z<hitGround-EPS;
 const xmin=Math.max(0,Math.floor(point.x-r)),xmax=Math.min(map.width-1,Math.floor(point.x+r)),ymin=Math.max(0,Math.floor(point.y-r)),ymax=Math.min(map.height-1,Math.floor(point.y+r));
 const placed=[],trees=[];
 for(const {o,b:bounds}of index.query(xmin,ymin,xmax+1,ymax+1)){
  if(o.type==='tree'){if(damageableTree(o))trees.push(o);continue}
  const w=o.w??1,d=o.d??1,h=o.height??1,z=W.elevation(o,map);
  if(![o.x,o.y,z,w,d,h].every(Number.isFinite)||Math.min(w,d,h)<=0)continue;
  const b=boxInfo(point,o.x,o.y,z,w,d,h,o.facing||0);
  placed.push({o,id:o.id,b,bounds,locked:index.locked(o),source:b.qx<=EPS&&b.qy<=EPS&&b.qz<=EPS&&!(contact?.kind==='object'&&contact.id===o.id),solid:W.BLOCKS[o.material]?.solid!==false,loss:materialHardness(o.material)*.35});
 }
 const sampler=createImpactSampler(map,point,W,index,placed,contact),removalLimit=impactRemovalLimit(r);
 // Empty terrain has no explicit shielding geometry. Avoid tracing tens of
 // thousands of identical empty cell paths when a large crater is planned.
 let emptyVolume=r>6&&!placed.some(v=>v.solid);
 if(emptyVolume)outer:for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++)if(Object.keys(map.blocks?.[x+','+y]||{}).length){emptyVolume=false;break outer;}
 const shielded=emptyVolume?()=>false:sampler.shielded;
 // Large craters may have many more candidates than the edit budget. Defer
 // ground shielding to the nearest-first selection, retaining each column's
 // top-down dependency. Small explosions keep the established planner.
 const groundAbove=r>6&&!emptyVolume?new WeakMap():null,groundChecked=groundAbove?new WeakMap():null;
 function groundReachable(target){const pending=[];let b=target;while(b&&!groundChecked.has(b)){pending.push(b);b=groundAbove.get(b)}let ok=b?groundChecked.get(b):true;while(pending.length){const v=pending.pop();if(ok&&!v.direct&&shielded(v,v.remaining)){ok=false;plan.resistedCount++;}groundChecked.set(v,ok)}return groundChecked.get(target);}
 function candidate(entry,material,distance,locked,tx,ty,tz,direct=false,resistance=materialHardness(material)){
  if(direct)distance=0; // direct contact is eligible even for a hollow shape
  if(distance>r)return;
  if(locked){plan.protectedCount++;return}
  const remaining=(cfg.power-distance)*cfg.damageStrength-resistance;
  if(remaining<0){plan.resistedCount++;return}
  candidates.push({...entry,distance,remaining,tx,ty,tz,direct});
 }
 for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){
  if(!W.activeCell(map,x,y))continue;
  // Reject whole columns outside the shape's horizontal footprint.
  const hx=Math.max(x-point.x,point.x-x-1,0),hy=Math.max(y-point.y,point.y-y-1,0);
  if(shape==='cube'?Math.max(hx,hy)>r:hx*hx+hy*hy>r*r)continue;
  const ground=W.groundAt(map,x,y);
  const depth=excavationDepth(cfg.groundStyle,r,hx,hy,x,y);
  if(depth>0&&ground>minBlockHeight(map)){
   const directColumn=groundHit&&x===contact.cell[0]&&y===contact.cell[1],directTop=directColumn?Math.min(ground,Math.floor((point.z+EPS)*2)/2+.5):null;
   const first=impactVolumeDistance(point,shape,r,x,y,ground-.5,1,1,.5);
   // A cliff is implicit soil. On a lateral hit examine the half-layers
   // within the local volume, even if its surface is high above the shot.
   const canCutSide=lateralGround&&Number.isInteger(ground*2);
   if(first<=r||directColumn||canCutSide){
    if(index.groundLocked(x,y)){if(first<=r||directColumn||canCutSide&&point.z-r<ground)plan.protectedCount++}
    else{
     const top=canCutSide?Math.min(ground,Math.floor((point.z+r+.5)*2)/2):ground;
     let above=null;for(let z=top;z>minBlockHeight(map)&&top-z<depth-EPS&&(!canCutSide||z>=point.z-r-EPS);z-=.5){
      const direct=directColumn&&z===directTop;
      const distance=direct?0:impactVolumeDistance(point,shape,r,x,y,z-.5,1,1,.5),remaining=(cfg.power-distance)*cfg.damageStrength-materialHardness('dirt');
      if(remaining<0){if(canCutSide)continue;break}
      const target={kind:'ground',x,y,z,distance,remaining,tx:x+.5,ty:y+.5,tz:z-.25,direct,...(canCutSide?{lateral:true}:{})};
      if(groundAbove){if(above&&!canCutSide)groundAbove.set(target,above);above=target;}
      else if(!direct&&shielded(target,remaining)){plan.resistedCount++;if(canCutSide)continue;break}
      candidates.push(target);
     }
    }
   }
  }
  for(const v of sampler.records(x,y)){
   const distance=volumeDistance(point,v.b,shape,r);
   candidate({kind:'voxel',x,y,z:v.z,key:v.id,material:v.material,voxelId:v.id},v.material,distance,v.locked,x+.5,y+.5,v.z+v.h/2,contact?.kind==='voxel'&&contact.id===v.id);
  }
 }
 for(const v of placed){
  const {o,b}=v,direct=contact?.kind==='object'&&contact.id===o.id,distance=direct?0:volumeDistance(point,b,shape,r);
  if(distance>r)continue;
  // For a large placed block use its closest interior point, not a remote
  // center outside the local impact volume.
  const px=clamp(b.lx,-b.w/2+Math.min(.0001,b.w/4),b.w/2-Math.min(.0001,b.w/4)),py=clamp(b.ly,-b.d/2+Math.min(.0001,b.d/4),b.d/2-Math.min(.0001,b.d/4));
  candidate({kind:'object',id:o.id,objectId:o.id},o.material,distance,v.locked,b.cx+px*b.c-py*b.s,b.cy+px*b.s+py*b.c,clamp(point.z,b.z+Math.min(.0001,b.h/4),b.z+b.h-Math.min(.0001,b.h/4)),direct);
 }
 for(const o of trees){
  const z=W.elevation(o,map),direct=contact?.kind==='object'&&contact.id===o.id;
  for(const h of treeImpactHits(o,z,point,shape,r,impactVolumeDistance,direct)){
   const resistance=materialHardness(o.material||'oak')*clamp(.35+2*h.radius,.35,1.35);
   candidate({kind:'tree',id:o.id,objectId:o.id,edge:h.edge,t:h.t,vital:h.vital},o.material||'oak',h.distance,index.locked(o),h.tx,h.ty,h.tz,!!h.direct,resistance);
  }
 }
 candidates.sort((a,b)=>Number(!!b.direct)-Number(!!a.direct)||a.distance-b.distance||(b.z??0)-(a.z??0));
 let accepted=0;
 for(const b of candidates){
  if(shield&&shieldProtects(shield,point,{x:b.tx,y:b.ty,z:b.tz},'explosions')){plan.protectedCount++;continue;}
  if(accepted===removalLimit){plan.limited=true;break}
  if(b.kind==='ground'&&groundAbove&&!groundReachable(b))continue;
  if(!b.direct&&b.kind!=='ground'&&shielded(b,b.remaining)){plan.resistedCount++;continue}
  accepted++;const {remaining,tx,ty,tz,voxelId,objectId,direct,...hit}=b;
  (b.kind==='voxel'?plan.voxels:b.kind==='ground'?plan.ground:b.kind==='tree'?plan.trees:plan.objects).push(hit);
 }
 return plan;
}
export function applyImpact(map,plan,W,changes=null,shared=null){
 let count=0;
 const locks=shared?.locks||new Set((map.groups||[]).filter(g=>g.locked||g.protected).map(g=>g.id));
 // Exact base keys were already validated during planning. Delete them
 // directly, preserving all ancillary metadata and the per-removal revision.
 const touched=new Map();
 for(const b of plan.voxels){
  const key=b.x+','+b.y,column=map.blocks?.[key];
  if(!column||column[b.z]!==b.material||locks.has(map.blockGroups?.[b.key]))continue;
  if(!touched.has(key))touched.set(key,W.activeCell(map,b.x,b.y));
  if(!touched.get(key)||!Number.isFinite(b.z)||b.z<minBlockHeight(map)||b.z>=maxBlockHeight(map))continue;
  markSparseKey(map.blocks,key);markSparseKey(map.blockHeights,b.key);delete column[b.z];if(map.blockGroups)delete map.blockGroups[b.key];if(map.blockHeights)delete map.blockHeights[b.key];if(map.blockActivations)delete map.blockActivations[b.key];
  changes?.voxels.push(b.key);count++;
 }
 for(const [key,active]of touched)if(active&&map.blocks[key]&&!Object.keys(map.blocks[key]).length)delete map.blocks[key];
 if(count)map.blockRevision=(map.blockRevision||0)+count;
 const supportColumns=new Set(touched.keys()),supportAreas=[],cutIds=new Set();
 const index=shared||(plan.ground?.length?impactIndex(map,W):null),groundByColumn=new Map();
 for(const b of plan.ground||[]){const k=b.x+','+b.y;if(!groundByColumn.has(k))groundByColumn.set(k,[]);groundByColumn.get(k).push(b)}
 for(const [key,items]of groundByColumn){
  const {x,y}=items[0];if(!W.activeCell(map,x,y)||index.groundLocked(x,y))continue;
  let z=W.groundAt(map,x,y),n=0;
  const originalTop=z;
  if(items.some(b=>b.lateral)&&Number.isInteger(z*2)){
   const removed=new Set(items.map(b=>b.z).filter(top=>Number.isInteger(top*2)&&top<=z&&top>minBlockHeight(map)));
   if(removed.size){
    z=Math.min(...removed)-.5;n=removed.size;
    map.ground??={};markSparseKey(map.ground,key);map.ground[key]=z;
    // Materialize intact soil above the new implicit floor. Preserve upper
    // layers rather than cutting an entire column just to open a side hole.
    for(let base=z;base<originalTop;){
     const top=base+.5;
     if(removed.has(top)||W.blockAt(map,x,y,base+.25)){base=top;continue}
     const material=originalTop===0&&top===0?'grass':'dirt';
     const nextMaterial=originalTop===0&&top+.5===0?'grass':'dirt';
     const height=top<originalTop&&!removed.has(top+.5)&&material===nextMaterial&&!W.blockAt(map,x,y,base+.75)?1:.5;
     if(W.setBlock(map,x,y,base,material,height)){if(changes){changes.addedVoxels??=[];changes.addedVoxels.push(key+','+base)}}
     base+=height;
    }
   }
  }else for(const b of items.sort((a,b)=>b.z-a.z))if(b.z===z&&z>minBlockHeight(map)){z=Math.max(minBlockHeight(map),z-.5);n++}
  if(n){supportColumns.add(key);map.ground??={};markSparseKey(map.ground,key);map.ground[key]=z;map.blockRevision=(map.blockRevision||0)+n;count+=n;if(changes){changes.ground+=n;for(let i=0;i<n;i++)changes.groundColumns?.push(key)}}
 }
 const ids=new Set(plan.objects.map(o=>o.id));
 if(ids.size){const before=map.objects.length;map.objects=map.objects.filter(o=>{const keep=!ids.has(o.id)||o.type!=='block'||o.locked||o.protected||locks.has(o.group);if(!keep){supportAreas.push(W.bounds(o));changes?.objects.push(o.id);shared?.removed.add(o.id)}return keep});count+=before-map.objects.length}
 // Work on the stored graph, not the generation recipe: damage persists.
 const byTree=new Map();
 for(const hit of plan.trees||[]){if(!byTree.has(hit.id))byTree.set(hit.id,[]);byTree.get(hit.id).push(hit)}
 if(byTree.size){
  const removedTrees=new Set();
  for(const o of map.objects){
   const hits=byTree.get(o.id);
   if(!hits||!damageableTree(o)||o.locked||o.protected||locks.has(o.group))continue;
   const graph=cutTreeGraph(o.treeGraph,hits);
   if(graph===o.treeGraph)continue;
   count++;
   if(!graph){removedTrees.add(o.id);shared?.removed.add(o.id);if(changes){changes.objects.push(o.id);(changes.treesRemoved??=[]).push(o.id)}}
   else{resizeDamagedTree(o,graph);cutIds.add(o.id);if(changes)(changes.treesCut??=[]).push(o.id)}
  }
  if(removedTrees.size)map.objects=map.objects.filter(o=>!removedTrees.has(o.id));
 }
 // The impact may destroy the ground without directly hitting wood.
 // Resolve support after both terrain and graph damage, in the same undo
 // transaction and incremental removal list as the rest of the explosion.
 for(const id of removeUnsupportedTrees(map,W,{columns:supportColumns,areas:supportAreas})){
  shared?.removed.add(id);
  if(!cutIds.has(id))count++;
  if(changes){
   if(cutIds.has(id)){const i=changes.treesCut?.lastIndexOf(id)??-1;if(i>=0)changes.treesCut.splice(i,1)}
   changes.objects.push(id);(changes.treesRemoved??=[]).push(id);
  }
 }
 return count;
}
// Preserve impact order and the per-impact removal/protection rules while
// letting the editor commit one transaction for simultaneous hits.
export function applyImpactBatch(map,impacts,W,beforeChange=()=>{},metrics=null){
 let changed=false,count=0,protectedCount=0,resistedCount=0,limited=0,destructive=0;const changes={voxels:[],objects:[],ground:0,groundColumns:[],addedVoxels:[],treesCut:[],treesRemoved:[]};let index=null;const impactEdits=[];
 for(const impact of impacts){
  const {point}=impact;let item=impact.item;
  if(item.destroy===false||item.portalTransfer===true||item.preset==='rift-transfer'&&item.portalTransfer!==false)continue;
  destructive++;const t=metrics?performance.now():0;
  if(item.contact?.kind==='natural-tree'){
   const contact=materializeNaturalImpactSite(map,item.contact.site,item.contact.cell,point,()=>{if(!changed){beforeChange();changed=true;}},changes);
   if(contact)item={...item,contact};
  }
  index??=impactIndex(map,W);const plan=planImpact(map,point,{...item,shieldLevel:impact.level??map.editLevel??0},W,index);if(metrics)metrics['calcul dégâts']=(metrics['calcul dégâts']||0)+performance.now()-t;
  if(plan.voxels.length||plan.objects.length||plan.ground.length||plan.trees.length){
   if(!changed){beforeChange();changed=true}
   const t=metrics?performance.now():0;const removed=applyImpact(map,plan,W,changes,index);count+=removed;if(removed>0)impactEdits.push({point,item,count:removed,level:impact.level??map.editLevel??0});if(metrics)metrics['coupe blocs']=(metrics['coupe blocs']||0)+performance.now()-t;
  }
  protectedCount+=plan.protectedCount;resistedCount+=plan.resistedCount;limited+=Number(plan.limited);
 }
 return {changed,count,protectedCount,resistedCount,limited,destructive,changes,impactEdits};
}
function impactLayers(config){
 // The rift projectile is consumed on contact. Its aperture is the impact.
 if(config.portalTransfer)return [];
 return config.layers.filter(l=>l.enabled).map(layer=>({id:layer.id,delay:layer.delay,duration:layer.duration,config:{...config,id:layer.kind,color:layer.color,shape:layer.shape,strength:layer.strength,radius:config.radius*layer.size,widthScale:layer.widthScale,heightScale:layer.heightScale,lift:layer.lift,soundVisualRadius:impactVisualRadius({...config,radius:config.radius*layer.size}),soundProfile:layer.soundProfile,soundSize:layer.soundSize,soundGain:layer.soundGain,soundDelay:layer.soundDelay,duration:layer.duration}}));
}
export function flightPosition(from,to,t,out={},linear=false){
 t=Math.max(0,Math.min(1,t));const arc=linear?0:Math.sin(t*Math.PI)*.28;
 out.x=from.x+(to.x-from.x)*t;out.y=from.y+(to.y-from.y)*t;out.z=from.z+(to.z-from.z)*t+arc;return out;
}
export function flightTrail(from,to,t,out=[],{linear=false,length=5}={}){
 const distance=throwDistance(from,to),span=Math.min(linear?Math.max(0,t):1,length/Math.max(.001,distance));
 for(let i=0;i<24;i++)out[i]=flightPosition(from,to,t-span*(i+1)/24,out[i],linear);out.length=24;return out;
}
// Publish the visual hit first; the next frame commits the world edit.
 // A flush removes the batch before invoking the callback (history may reenter).
 export function createImpactFrameQueue(){
  let pending=null;
  return {
   stage(map,impacts){if(!impacts.length)return;if(pending)throw Error('Uncommitted impact batch');pending={map,impacts};},
   flush(map,commit){if(!pending)return false;const batch=pending;if(batch.map!==map)throw Error('Impact batch belongs to another map');pending=null;commit(batch.impacts);return true;},
   get size(){return pending?.impacts.length||0;}
  };
 }
export function chargeEvent(id,position,level,radius,duration,age){return {id,position:{...position},tail:{...position},level,phase:'charge',age:Math.max(0,age),config:{id:'charge',color:'#eec681',radius:Math.max(1,Math.min(MAX_RADIUS,radius)),visualScale:1,strength:1,duration,widthScale:1,heightScale:1,lift:0,soundEnabled:false,shakeEnabled:false}};}
export function createThrowQueue(namespace='throw'){
 let items=[],serial=0;
 const pointAt=(p,d)=>{const local=d-(p.segmentStart||0);return {x:p.from.x+p.direction.x*local,y:p.from.y+p.direction.y*local,z:p.from.z+p.direction.z*local};};
 const toScene=p=>({x:p.x,y:p.z,z:p.y}),toMap=p=>({x:p.x,y:p.z,z:p.y});
 function advanceRay(p,now,world){
  const wanted=Math.max(p.travel,(now-p.started)*p.config.speed/1000);
  // A finite path budget counts distance travelled, not distance between
  // portal endpoints. The unlimited variant recalculates its map boundary.
  let hops=0;
  while(p.travel+1e-8<Math.min(p.maximum,wanted)){
   const next=Math.min(p.maximum,wanted),from=pointAt(p,p.travel),to=pointAt(p,next),step=next-p.travel;
   let crossing=portalSegmentCrossing(world,p.map,toScene(from),toScene(to),p.W,{spherical:!p.config.portalTransfer,projectile:!p.config.portalTransfer,accept:o=>!o.portalConfig?.sphereRadius||p.W.levelOf(o)===p.level});
   // A selected destination need not already have an outgoing link.
   // Trace its actual aperture and keep the nearest contact; the normal
   // solid collision test below still wins if a wall is in front.
   if(p.config.portalTransfer&&p.config.riftTargetMode==='linked'&&p.config.riftTargetMap===p.map.id){
    const portal=p.map.objects.find(o=>o.id===p.config.riftTargetPortal);
    if(portalActive(p.map,portal)&&normalizePortalConfig(portal.portalConfig).viewMode==='spatial'){
     const contact=portalApertureRay(p.map,portal,toScene(from),toScene(p.direction),step,p.W);
     if(contact&&(!crossing||contact.t<=crossing.t))crossing={...contact,portal};
    }
   }
   const end=crossing?toMap(crossing.hit):to;
   const hit=traceProjectile(p.map,from,end,p.W),activeShield=activeRiftProtection(p.map,p.level),shield=activeShield?.owner&&p.volumeOwner===activeShield.owner?null:activeShield;
   const enter=shield?.destination&&shield.transferIncoming&&!p.config.portalTransfer?shieldEntry(shield,from,end):null;
   const blocked=enter===null?shieldStopsShot(shield,from,end):null;
   if(blocked!==null&&(!hit||blocked<=hit.t)){p.travel+=step*(crossing?.t??1)*blocked;p.missed=true;return;}
   const exit=enter!==null?{x:from.x+(end.x-from.x)*enter,y:from.y+(end.y-from.y)*enter,z:from.z+(end.z-from.z)*enter}:shield?.destination&&shield.outgoing&&!p.config.portalTransfer?riftVolumeExit(shield.center,shield.radius,from,end):null;
   if(exit){
    const span=Math.hypot(end.x-from.x,end.y-from.y,end.z-from.z),t=span>0?Math.hypot(exit.x-from.x,exit.y-from.y,exit.z-from.z)/span:0;
    if(!hit||t<hit.t){
     p.travel+=step*(crossing?.t??1)*t;
     if(!shield.ready||++hops>16||++p.portalHops>64){p.missed=true;return;}
     const entry=translateRiftVolume(exit,shield.center,shield.destination);
     if(!validRiftFlightPoint(p.map,entry,p.W)){p.missed=true;return;}
     p.segmentStart=p.travel;p.volumeOwner=shield.owner;p.from=entry;
     if(p.config.range===0)p.maximum=p.travel+shotDistance(p.map,p.from,p.direction,0);
     p.to=pointAt(p,p.maximum);continue;
    }
   }
   if(hit&&validImpact(p.map,hit.point,p.W)){
    p.travel+=step*(crossing?.t??1)*hit.t;p.to=hit.point;p.contact={kind:hit.kind,id:hit.id,cell:hit.cell,...(hit.site?{site:hit.site}:{})};p.impactAt=now;return;
   }
   if(!crossing){p.travel=next;break;}
   // An interdicted shot dissipates at the aperture, never in the hidden
   // destination and never as an impact on unrelated source geometry.
   if(p.config.portalTransfer){p.travel+=step*crossing.t;
    if(p.config.riftTargetMode==='linked'&&p.config.riftTargetMap===p.map.id&&p.config.riftTargetPortal===crossing.portal.id){p.to=toMap(crossing.hit);p.impactAt=now;return;}
    p.missed=true;return;
   }
   if(crossing.blocked||!portalPassageAllowed(crossing.portal,p.config.portalTravelKind)){p.travel+=step*crossing.t;p.missed=true;return;}
   if(++hops>16||++p.portalHops>64){p.missed=true;return;}
   const arrival=toMap(crossing.entry);
   if(crossing.spherical&&!validRiftFlightPoint(crossing.target,arrival,p.W)){p.travel+=step*crossing.t;p.missed=true;return;}
   p.travel+=step*crossing.t;p.segmentStart=p.travel;p.map=crossing.target;p.level=crossing.level;
   p.from=arrival;
   p.direction=toMap(crossing.transformDirection(toScene(p.direction)));
   if(p.config.range===0)p.maximum=p.travel+shotDistance(p.map,p.from,p.direction,0);
   p.to=pointAt(p,p.maximum);
  }
  if(p.travel>=p.maximum){const endpoint=pointAt(p,p.maximum);if(p.config.portalTransfer&&p.config.riftVolume&&validRiftFlightPoint(p.map,endpoint,p.W)){p.to=endpoint;p.impactAt=now;}else p.missed=true;}
 }
 const notify=(p,onImpact)=>onImpact(p.to,{preset:p.config.id,power:p.config.power,damageStrength:p.config.damageStrength,destroy:p.config.destroy,debrisEnabled:p.config.debrisEnabled,damageShape:p.config.damageShape,terrainProfile:p.config.groundStyle,impactDelay:0,...(p.config.portalTransfer?{portalTransfer:true,...riftOptions(p.config),transferId:p.transferId,transferDirection:p.direction}:{}),...(p.contact?{contact:p.contact}:{})},p.level,p.map);
 return {
  fire(map,enabled,from,direction,item,W,now){
   if(!enabled||![from?.x,from?.y,from?.z,direction?.x,direction?.y,direction?.z,now].every(Number.isFinite))return false;
   const shield=activeRiftProtection(map);if(shieldStopsShot(shield,from,from)===0)return false;
   const length=Math.hypot(direction.x,direction.y,direction.z);if(length<1e-8)return false;
   const dir={x:direction.x/length,y:direction.y/length,z:direction.z/length},config=throwConfig(item),maximum=shotDistance(map,from,dir,config.range);
   const p={id:namespace+'-'+(++serial),map,level:map.editLevel||0,flightSample:0,transferId:config.portalTransfer?item.transferId:null,from:{...from},direction:dir,W,maximum,travel:0,segmentStart:0,portalHops:0,config,layers:impactLayers(config),started:now,impactAt:null};
   p.to=pointAt(p,maximum);p.duration=maximum/config.speed*1000;items.push(p);return true;
  },
  // Retain the explicit A-to-B recipe API for scripted effects and callers.
  launch(map,enabled,from,to,item,W,now){
   if(!enabled||!validImpact(map,to,W)||![from?.x,from?.y,from?.z,now].every(Number.isFinite))return false;
   if(shieldStopsShot(activeRiftProtection(map),from,from)===0)return false;
   const config=throwConfig(item),distance=throwDistance(from,to);if(config.range!==0&&distance>config.range+1e-6)return false;const duration=Math.max(16,distance/config.speed*1000);
   items.push({id:namespace+'-'+(++serial),map,level:map.editLevel||0,flightSample:0,from:{...from},to:{x:to.x,y:to.y,z:to.z},config,layers:impactLayers(config),started:now,duration,impactAt:null});return true;
  },
  impact(map,point,item,W,now,level=map.editLevel||0){
   if(!validImpact(map,point,W)||!Number.isFinite(now)||items.length>=32)return false;
   const config=throwConfig(item);items.push({id:namespace+'-'+(++serial),map,to:{x:point.x,y:point.y,z:point.z},config,layers:impactLayers(config),level,impactAt:now,started:now,duration:0,visualOnly:true});return true;
  },
  debris(map,point,item,count,now,level=map.editLevel||0){
   if(!(count>0)||item.debrisEnabled===false||!Number.isFinite(now)||!point||![point.x,point.y,point.z].every(Number.isFinite)||items.length>=64)return false;
   const cfg=throwConfig(item),config={id:'debris',radius:cfg.radius,visualScale:1,debrisStyle:cfg.groundStyle,color:debrisMotion(cfg.groundStyle).color,strength:1,duration:1.9,debrisCount:Math.min(96,Math.ceil(count)),widthScale:1,heightScale:1,lift:0,soundEnabled:false,shakeEnabled:false};
   items.push({id:namespace+'-'+(++serial),map,to:{...point},level,config,layers:[{id:'fragments',delay:0,duration:config.duration,config,feedbackSent:true}],impactAt:now,started:now,duration:0,visualOnly:true});return true;
  },
  advance(map,enabled,now,onImpact,{deferTrails=false,onFeedback=null,onFlightEnd=null,presentFreshLayers=false,world=null,remoteVisuals=null}={}){
   if(!enabled){items=[];return []}
   const universe=world||{maps:[map]};items=items.filter(p=>universe.maps.includes(p.map));
   const visible=[];
   const emit=(p,event)=>{if(p.map===map)visible.push(event);else if(remoteVisuals){let list=remoteVisuals.get(p.map);if(!list)remoteVisuals.set(p.map,list=[]);list.push(event);}};
   for(const p of items){
    if(p.impactAt===null&&!p.direction){const t=Math.max(0,Math.min(1,(now-p.started)/p.duration)),shield=activeRiftProtection(p.map,p.level);if(shield){const from=flightPosition(p.from,p.to,p.shieldProgress||0),to=flightPosition(p.from,p.to,t);if(shieldStopsShot(shield,from,to)!==null){p.missed=true;continue;}}p.shieldProgress=t;}
    if(p.impactAt===null&&p.direction){
     advanceRay(p,now,universe);
     if((p.impactAt!==null||p.missed)&&onFlightEnd&&p.map===map&&p.travel>p.segmentStart){const tail=pointAt(p,Math.max(p.segmentStart,p.travel-Math.max(p.config.trailLength,Math.min(12,p.config.speed*.12))));onFlightEnd({id:p.id+(p.portalHops?':portal'+p.portalHops:''),config:p.config,position:p.impactAt!==null?p.to:pointAt(p,p.travel),tail,phase:'flight',age:0,level:p.level,flightFinished:true,flightSample:++p.flightSample});}
     if(p.missed)continue;
    }else if(p.impactAt===null&&now>=p.started+p.duration){p.impactAt=p.started+p.duration;if(onFlightEnd&&p.map===map){const span=Math.max(p.config.trailLength,Math.min(12,p.config.speed*.12))/Math.max(.001,throwDistance(p.from,p.to));onFlightEnd({id:p.id,config:p.config,position:p.to,tail:flightPosition(p.from,p.to,1-span),phase:'flight',age:0,level:p.level,flightFinished:true,flightSample:++p.flightSample});}}
    if(p.impactAt===null){
     if(p.map!==map&&!remoteVisuals)continue;
     const linear=!!p.direction,span=linear?Math.max(.001,p.maximum-(p.segmentStart||0)):Math.max(.001,throwDistance(p.from,p.to)),t=linear?(p.travel-(p.segmentStart||0))/span:(now-p.started)/p.duration,tailT=t-p.config.trailLength/span;
     const flight={id:p.id+(p.portalHops?':portal'+p.portalHops:''),config:p.config,position:flightPosition(p.from,p.to,t,{},linear),tail:flightPosition(p.from,p.to,tailT,{},linear),phase:'flight',age:0,level:p.level,flightSample:++p.flightSample};
     if(deferTrails){flight.flightFrom=p.from;flight.flightTo=p.to;flight.flightProgress=t;flight.flightLinear=linear}
     else flight.trail=flightTrail(p.from,p.to,t,[],{linear,length:p.config.trailLength});
     emit(p,flight);continue;
    }
    const fuse=p.visualOnly?0:p.config.impactDelay,elapsed=(now-p.impactAt)/1000;
    if(elapsed<fuse){emit(p,chargeEvent(p.id+':charge',p.to,p.level,p.config.radius,fuse,elapsed));continue;}
    if(!p.visualOnly&&!p.notified){p.notified=true;notify(p,onImpact);}
    if(p.map!==map&&!remoteVisuals)continue;
    const age=elapsed-fuse;
    for(const layer of p.layers){
     let elapsed=age-layer.delay;if(elapsed<0)continue;
     // Preserve the first visible frame when a foreground CPU stall spans
     // a layer's start. Hidden-tab sync uses wall time and never replays it.
     if(layer.presentationOffset===undefined){
      layer.presentationOffset=presentFreshLayers?elapsed:0;
      if(presentFreshLayers)p.visualUntil=Math.max(p.visualUntil||0,now+layer.duration*1000);
     }
     if(presentFreshLayers)elapsed-=layer.presentationOffset;
     // Dispatch exactly once when the layer starts, not once per frame.
     // Do not replay stale sounds when returning from a suspended tab.
     if(!layer.feedbackSent){layer.feedbackSent=true;if(p.map===map&&onFeedback&&elapsed<=.5)onFeedback({id:p.id+':'+layer.id,config:layer.config,position:p.to,level:p.level,phase:'impact',age:elapsed})}
     if(elapsed>=layer.duration)continue;
     // Measure contact-to-first-submission independently from flight time
     // and explicit fuse/layer delay. No damage or effect timing changes.
     const first=p.map===map&&presentFreshLayers&&!p.visualStartSent&&layer.config.id!=='debris'&&(layer.config.strength??1)>0;
     if(first)p.visualStartSent=true;
     emit(p,{id:p.id+':'+layer.id,config:layer.config,position:p.to,tail:p.to,level:p.level,phase:'impact',age:elapsed,...(first?{firstVisualDueAt:p.impactAt+(fuse+layer.delay)*1000}:{})})
    }
   }
   items=items.filter(p=>!p.missed&&!(p.config.portalTransfer&&p.notified)&&(p.impactAt===null||now-p.impactAt<(p.config.duration+(p.visualOnly?0:p.config.impactDelay))*1000||presentFreshLayers&&now<(p.visualUntil||0)));
   return visible;
  },
  clear(){items=[]},get size(){return items.length}
 };
}
// Construction previews and actual gameplay impacts have different lifetimes
// and permissions. Never hide a real block activation in player mode.
export function renderableImpacts(opts){
 const construction=opts.building&&opts.mode==='mj'?(opts.thrownEffects||[]).filter(p=>(p.level??0)===(opts.map.editLevel||0)):[];
 const blocks=(opts.blockEffects||[]).filter(p=>(p.level??0)===(opts.map.editLevel||0)&&(opts.mode==='mj'||!opts.map.fog?.includes(Math.floor(p.position.x)+','+Math.floor(p.position.y))));
 // Session impacts are authorized by the server, not construction previews.
 const live=(opts.liveImpacts||[]).filter(p=>(p.level??0)===(opts.map.editLevel||0)&&!opts.map.fog?.includes(Math.floor(p.position.x)+','+Math.floor(p.position.y)));
 return [...construction,...blocks,...live];
}
export const THROW_ITEMS=PRESETS.map(p=>({kind:'throw',preset:p.id,name:p.name,power:3,destroy:true,impactDelay:0,...p.settings}));
