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
export function rotationRing(camera,center,radius,width,height,facing=0){
 const origin=project(camera,center,width,height);if(!origin)return null;
 const n=96,points=[];
 for(let i=0;i<=n;i++){const a=i/n*TAU,p=project(camera,new T.Vector3(center.x+Math.sin(a)*radius,center.y,center.z-Math.cos(a)*radius),width,height);points.push(p?{...p,a}:null);}
 const valid=points.filter(Boolean);
 if(valid.length<8)return null;
 const spanX=Math.max(...valid.map(p=>p.x))-Math.min(...valid.map(p=>p.x)),spanY=Math.max(...valid.map(p=>p.y))-Math.min(...valid.map(p=>p.y));
 const dial=spanY<20||spanX<20||Math.max(spanX,spanY)>Math.max(width,height)*2;
 if(dial){
  const r=Math.max(38,Math.min(84,Math.max(spanX,spanY)*.45));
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
 let ring=null,id=null;
 return {clear(){ring=null;id=null;},hit(x,y){const p=ringAngle(ring,x,y);return p&&p.distance<=11?{id,angle:p.angle}:null;},angle(x,y,preferred){return ringAngle(ring,x,y,preferred)?.angle??null;},
 paint(ctx,camera,width,height,portal,W,map,dpr=1){
  if(!ctx||!portal||!camera){this.clear();return;}
  const p=W.center(portal),center=new T.Vector3(p.x,W.elevation(portal,map)+(portal.height||1)*.52,p.y);
  ring=rotationRing(camera,center,Math.max(.85,(portal.w||1)*.72,(portal.d||.24)*.85),width,height,portal.facing||0);id=portal.id;if(!ring)return;
  ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.lineJoin='round';ctx.lineCap='round';
  function path(){ctx.beginPath();let started=false;for(const p of ring.points){if(!p){started=false;continue;}if(!started){ctx.moveTo(p.x,p.y);started=true;}else ctx.lineTo(p.x,p.y);}}
  path();ctx.strokeStyle='#061711';ctx.lineWidth=7;ctx.stroke();path();ctx.strokeStyle='#6be5a0';ctx.lineWidth=3;ctx.stroke();
  const current=wrap(portal.facing||0),index=Math.round(current/TAU*(ring.points.length-1)),handle=ring.points[index];
  if(handle){ctx.beginPath();ctx.moveTo(ring.origin.x,ring.origin.y);ctx.lineTo(handle.x,handle.y);ctx.strokeStyle='#e7d19a';ctx.lineWidth=1.5;ctx.stroke();ctx.beginPath();ctx.arc(handle.x,handle.y,5,0,TAU);ctx.fillStyle='#ffe2a0';ctx.fill();}
  ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=3;ctx.strokeStyle='#081311';ctx.fillStyle='#c9f9d9';const label='Y · '+Math.round(current*180/Math.PI)%360+'°';ctx.strokeText(label,ring.origin.x,ring.origin.y-13);ctx.fillText(label,ring.origin.x,ring.origin.y-13);ctx.restore();
 }};
}
