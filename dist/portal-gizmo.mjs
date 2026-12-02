import * as T from './vendor/three.module.min.js';
const TAU=Math.PI*2;
const wrap=a=>((a%TAU)+TAU)%TAU;
export function rotationDelta(previous,next){return wrap(next-previous+Math.PI)-Math.PI;}
export function snapPortalAngle(angle,snap=false){return wrap(snap?Math.round(angle/(Math.PI/12))*Math.PI/12:angle);}
function project(camera,p,width,height){
 const v=p.clone().applyMatrix4(camera.matrixWorldInverse);
 if(camera.isPerspectiveCamera&&v.z>=-.001)return null;
 p=p.clone().project(camera);if(![p.x,p.y,p.z].every(Number.isFinite))return null;
 return {x:(p.x+1)*width/2,y:(1-p.y)*height/2};
}
// The real horizontal Y-axis ring is projected into the viewport. If it
// becomes edge-on use a screen-facing dial with the same yaw convention.
export function rotationRing(camera,center,radius,width,height,facing=0,axis='yaw'){
 const origin=project(camera,center,width,height);if(!origin)return null;
 const n=96,points=[];
 for(let i=0;i<=n;i++){const a=i/n*TAU,p=project(camera,axis==='pitch'?new T.Vector3(center.x+Math.sin(facing)*Math.cos(a)*radius,center.y+Math.sin(a)*radius,center.z-Math.cos(facing)*Math.cos(a)*radius):new T.Vector3(center.x+Math.sin(a)*radius,center.y,center.z-Math.cos(a)*radius),width,height);points.push(p?{...p,a}:null);}
 const valid=points.filter(Boolean);
 if(valid.length<8)return null;
 const spanX=Math.max(...valid.map(p=>p.x))-Math.min(...valid.map(p=>p.x)),spanY=Math.max(...valid.map(p=>p.y))-Math.min(...valid.map(p=>p.y));
 const dial=spanY<20||spanX<20||Math.max(spanX,spanY)>Math.max(width,height)*2;
 if(dial){
  const r=Math.max(38,Math.min(84,Math.max(spanX,spanY)*.45))*(axis==='pitch'?1.30:1);
  for(let i=0;i<=n;i++){const a=i/n*TAU;points[i]={x:origin.x+Math.sin(a)*r,y:origin.y-Math.cos(a)*r,a};}
 }
 return {points,origin,dial,facing,width,height};
}
export function ringAngle(ring,x,y,preferred=null){
 if(!ring)return null;
 if(ring.dial){const dx=x-ring.origin.x,dy=y-ring.origin.y,r=Math.hypot(dx,dy),radius=Math.hypot(ring.points[0].x-ring.origin.x,ring.points[0].y-ring.origin.y);return {angle:wrap(Math.atan2(dx,-dy)),distance:Math.abs(r-radius)};}
 let best=null,score=Infinity;
 for(let i=0;i<ring.points.length-1;i++){
  const a=ring.points[i],b=ring.points[i+1];if(!a||!b)continue;
  const dx=b.x-a.x,dy=b.y-a.y,d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/d)):0;
  const distance=Math.hypot(x-a.x-t*dx,y-a.y-t*dy),angle=wrap(a.a+(b.a-a.a)*t);
  const value=distance+(preferred===null?0:Math.abs(rotationDelta(preferred,angle))*4);
  if(value<score){score=value;best={angle,distance};}
 }
 return best;
}
export function createPortalRotationGizmo(){
 let rings={},id=null;
 return {clear(){rings={};id=null;},hit(x,y){
  let best=null;for(const axis of ['yaw','pitch']){const p=ringAngle(rings[axis],x,y);if(p&&p.distance<=11&&(!best||p.distance<best.distance))best={id,axis,...p};}return best;
 },angle(x,y,preferred,axis='yaw'){return ringAngle(rings[axis],x,y,preferred)?.angle??null;},
 paint(ctx,camera,width,height,portal,W,map,dpr=1){
  if(!ctx||!portal||!camera){this.clear();return;}
  const p=W.center(portal),center=new T.Vector3(p.x,W.elevation(portal,map)+(portal.height||1)/2,p.y),r=Math.max(.85,(portal.w||1)*.72,(portal.d||.24)*.85),yaw=portal.facing||0,pitch=portal.portalConfig?.pitch||0;
  rings={yaw:rotationRing(camera,center,r,width,height,yaw),pitch:portal.portalConfig?rotationRing(camera,center,r*1.12,width,height,yaw,'pitch'):null};id=portal.id;
  ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.lineJoin='round';ctx.lineCap='round';
  for(const [axis,current,color,label] of [['yaw',yaw,'#6be5a0','Y'],['pitch',pitch,'#ff9b83','X']]){
   const ring=rings[axis];if(!ring)continue;
   ctx.beginPath();let started=false;for(const p of ring.points){if(!p){started=false;continue;}if(!started){ctx.moveTo(p.x,p.y);started=true;}else ctx.lineTo(p.x,p.y);}
   ctx.strokeStyle='#061711';ctx.lineWidth=7;ctx.stroke();ctx.strokeStyle=color;ctx.lineWidth=3;ctx.stroke();
   const index=Math.round(wrap(current)/TAU*(ring.points.length-1)),handle=ring.points[index];
   if(handle){ctx.beginPath();ctx.moveTo(ring.origin.x,ring.origin.y);ctx.lineTo(handle.x,handle.y);ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.stroke();ctx.beginPath();ctx.arc(handle.x,handle.y,5,0,TAU);ctx.fillStyle=color;ctx.fill();}
   ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=3;ctx.strokeStyle='#081311';ctx.fillStyle=color;
   const text=label+' · '+Math.round((axis==='pitch'?current:wrap(current))*180/Math.PI)+'°',dy=axis==='yaw'?-15:15;ctx.strokeText(text,ring.origin.x,ring.origin.y+dy);ctx.fillText(text,ring.origin.x,ring.origin.y+dy);
  }ctx.restore();
 }};
}
