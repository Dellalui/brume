import * as T from './vendor/three.module.min.js';
import {normalizeWaterDecor,normalizeWaterReflectionRate,normalizeWaterReflectionSharpness,normalizeWaterReflectionCrop} from './render-detail.mjs';

// Generated terrain has a single horizontal water level (0 + mesh offset).
// One bounded render target for the whole map, never one per water sector.
export const NATURAL_WATER_LEVEL=.002;
export const WATER_REFLECTION_PROFILES=Object.freeze({
 soft:Object.freeze({size:384,hz:10,movingHz:30,mix:.48,floor:0,blur:2.4,distortion:.025,far:384}),
 balanced:Object.freeze({size:640,hz:15,movingHz:60,mix:.64,floor:0,blur:2.4,distortion:.025,far:768}),
 mirror:Object.freeze({size:1024,hz:20,movingHz:60,mix:.94,floor:.72,blur:.65,distortion:.007,far:Infinity}),
 extreme:Object.freeze({size:2048,hz:30,movingHz:120,mix:1,floor:.98,blur:0,distortion:.002,far:Infinity})
});

export const REFLECTION_OVERSCAN=1.25;
const SHARPNESS=Object.freeze({soft:{blur:3.4,distortion:.032},standard:{blur:1.6,distortion:.016},sharp:{blur:.55,distortion:.006},crisp:{blur:0,distortion:0}});
export function reflectionSurface(profile,sharpness){return SHARPNESS[normalizeWaterReflectionSharpness(sharpness)]||profile;}
// Fixed caps retain their phase despite fractional frame intervals. Never
// render multiple captures in a single game frame to catch up.
export function reflectionDeadline(now,previous,hz){const step=1000/hz;return Number.isFinite(previous)?previous+Math.max(1,Math.floor((now-previous)/step)+1)*step:now+step;}
export function configureWaterReflectionCamera(source,mirror,level=NATURAL_WATER_LEVEL,far=768){
 if(!source?.isPerspectiveCamera)return false;
 source.updateMatrixWorld(true);
 const eye=source.getWorldPosition(new T.Vector3());
 if(eye.y<=level+.05)return false;
 const dir=source.getWorldDirection(new T.Vector3()),up=new T.Vector3(0,1,0).applyQuaternion(source.getWorldQuaternion(new T.Quaternion()));
 eye.y=2*level-eye.y;dir.y=-dir.y;up.y=-up.y;
 mirror.copy(source,false);mirror.position.copy(eye);mirror.up.copy(up);
 mirror.lookAt(eye.clone().add(dir));
 mirror.far=Math.max(mirror.near+1,Math.min(source.far,far));mirror.updateProjectionMatrix();
 // Capture a guard band outside the visible frame. Reused projections
 // retain valid texels when the view moves between reflection updates.
 mirror.projectionMatrix.elements[0]/=REFLECTION_OVERSCAN;
 mirror.projectionMatrix.elements[5]/=REFLECTION_OVERSCAN;
 mirror.updateMatrixWorld(true);
 // Oblique near plane clips all submerged terrain without changing
 // materials, toggling the renderer's global clipping or leaking geometry.
 const plane=new T.Plane(new T.Vector3(0,1,0),-level).applyMatrix4(mirror.matrixWorldInverse);
 const p=mirror.projectionMatrix.elements,clip=new T.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
 const q=new T.Vector4((Math.sign(clip.x)+p[8])/p[0],(Math.sign(clip.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
 const d=clip.dot(q);if(!Number.isFinite(d)||Math.abs(d)<1e-6)return false;
 clip.multiplyScalar(2/d);
 p[2]=clip.x;p[6]=clip.y;p[10]=clip.z+1;p[14]=clip.w;
 mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
 return true;
}

// Clip the water bounds in homogeneous main-camera space before dividing
// by w: rectangles crossing the near plane must not produce inverted bounds.
// Keep the matching mirror clip coordinates along each clipped edge.
const CLIP_PLANES=[v=>v.w+v.x,v=>v.w-v.x,v=>v.w+v.y,v=>v.w-v.y,v=>v.w+v.z,v=>v.w-v.z];
function clipWaterPolygon(poly){
 for(const distance of CLIP_PLANES){
  if(!poly.length)break;
  const next=[];let a=poly.at(-1),da=distance(a.screen);
  for(const b of poly){
   const db=distance(b.screen);
   if((da>=0)!==(db>=0)){
    const t=da/(da-db);
    next.push({screen:a.screen.clone().lerp(b.screen,t),reflection:a.reflection.clone().lerp(b.reflection,t)});
   }
   if(db>=0)next.push(b);a=b;da=db;
  }
  poly=next;
 }
 return poly;
}
export function reflectionCaptureRect(camera,mirror,waters,w,h,surface,frustum=null){
 const full={x:0,y:0,w,h};
 const mainPV=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 const mirrorPV=new T.Matrix4().multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
 const mainLocal=new T.Matrix4(),mirrorLocal=new T.Matrix4();
 const view=frustum||new T.Frustum().setFromProjectionMatrix(mainPV);
 const padX=Math.ceil(w*(.04+surface.distortion)+surface.blur*2+3);
 const padY=Math.ceil(h*(.04+surface.distortion)+surface.blur*2+3);
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,seen=0,examined=0;
 for(const mesh of waters){
  // Bound the CPU cost, even on large streamed maps.
  if(++examined>128)return full;
  mesh.updateWorldMatrix(true,false);
  if(!view.intersectsObject(mesh))continue;
  if(++seen>48)return full;
  const geometry=mesh.geometry;
  if(!geometry.boundingBox)geometry.computeBoundingBox();
  const b=geometry.boundingBox;
  if(!b||b.isEmpty()||Math.abs(b.max.y-b.min.y)>.0001)return full;
  const y=b.min.y;
  mainLocal.multiplyMatrices(mainPV,mesh.matrixWorld);
  mirrorLocal.multiplyMatrices(mirrorPV,mesh.matrixWorld);
  const poly=clipWaterPolygon([[b.min.x,b.min.z],[b.max.x,b.min.z],[b.max.x,b.max.z],[b.min.x,b.max.z]].map(([x,z])=>({
   screen:new T.Vector4(x,y,z,1).applyMatrix4(mainLocal),
   reflection:new T.Vector4(x,y,z,1).applyMatrix4(mirrorLocal)
  })));
  for(const {reflection:r} of poly){
   if(r.w<=1e-6||!Number.isFinite(r.w))return full;
   const x=(r.x/r.w*.5+.5)*w,y=(r.y/r.w*.5+.5)*h;
   if(!Number.isFinite(x)||!Number.isFinite(y))return full;
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  if(Number.isFinite(minX)&&(Math.min(w,maxX+padX)-Math.max(0,minX-padX))*(Math.min(h,maxY+padY)-Math.max(0,minY-padY))>=w*h*.85)return full;
 }
 if(!Number.isFinite(minX))return full;
 const x=Math.max(0,Math.floor(minX)-padX),y=Math.max(0,Math.floor(minY)-padY);
 const right=Math.min(w,Math.ceil(maxX)+padX),top=Math.min(h,Math.ceil(maxY)+padY);
 if(right<=x||top<=y||(right-x)*(top-y)>=w*h*.85)return full;
 return {x,y,w:right-x,h:top-y};
}
// The cropped camera and matching viewport preserve original texel
// coordinates, while Three's frustum culling sees the smaller volume.
export function reflectionCropProjection(projection,rect,w,h){
 const sx=w/rect.w,sy=h/rect.h,tx=(w-2*rect.x-rect.w)/rect.w,ty=(h-2*rect.y-rect.h)/rect.h;
 return new T.Matrix4().set(sx,0,0,tx,0,sy,0,ty,0,0,1,0,0,0,0,1).multiply(projection);
}
export function createWaterReflectionPass(material){
 const u=material.userData.oceanUniforms,mirror=new T.PerspectiveCamera(),frustum=new T.Frustum(),pv=new T.Matrix4(),rotation=new T.Matrix4(),oldColor=new T.Color(),lastEye=new T.Vector3(),lastDir=new T.Vector3(),dir=new T.Vector3(),fullProjection=new T.Matrix4();
 let target=null,lastTime=-Infinity,nextDue=-Infinity,key=null,passes=0,calls=0,triangles=0,updated=0,pixels=0,fullPixels=0;
 function release(){
  u.oceanDecorMix.value=0;u.oceanDecorMap.value=null;target?.dispose();target=null;key=null;lastTime=-Infinity;nextDue=-Infinity;calls=triangles=pixels=fullPixels=0;
 }
 function update(gpu,scene,camera,{mode='off',rate='screen',sharpness='auto',crop='on',mapId,now=0,waterGroups=[],hidden=[]}={}){
  updated=0;calls=triangles=pixels=fullPixels=0;u.oceanDecorMix.value=0;
  const profile=WATER_REFLECTION_PROFILES[normalizeWaterDecor(mode)];
  if(!profile||!gpu?.isWebGLRenderer||!camera?.isPerspectiveCamera||camera.position.y<=NATURAL_WATER_LEVEL+.05||u.oceanReflection.value<=0){if(target)release();return false;}
  const cadence=normalizeWaterReflectionRate(rate),surface=reflectionSurface(profile,sharpness),cropMode=normalizeWaterReflectionCrop(crop);
  u.oceanDecorFloor.value=profile.floor;u.oceanDecorBlur.value=surface.blur;u.oceanDecorDistortion.value=surface.distortion;
  camera.updateMatrixWorld(true);pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(pv);
  const waters=[];
  for(const group of waterGroups)if(group?.visible)for(const m of group.children)if(m.visible&&m.userData.naturalWater)waters.push(m);
  let visible=false;
  for(const m of waters){m.updateWorldMatrix(true,false);if(frustum.intersectsObject(m)){visible=true;break}}
  if(!visible){key=null;return false;}
  const aspect=Math.max(.1,Math.min(10,camera.aspect||1)),size=Math.min(profile.size,gpu.capabilities?.maxTextureSize||profile.size),w=aspect>=1?size:Math.max(1,Math.round(size*aspect)),h=aspect>=1?Math.max(1,Math.round(size/aspect)):size;
  const nextKey=JSON.stringify([mapId,mode,cadence,cropMode,w,h]),sameCapture=key===nextKey&&!!target;
  const fixed=cadence!=='screen'&&cadence!=='dynamic';
  if(sameCapture&&fixed&&now<nextDue-.01){u.oceanDecorMix.value=profile.mix;return false;}
  // Screen mode performs one capture per actual game render (rAF), no timer.
  if(sameCapture&&cadence==='dynamic'&&now-lastTime<1000/profile.hz){
   camera.getWorldDirection(dir);
   // Keep reflection strength independent of motion. The old sawtooth
   // fade/reset caused visible flashes on every refresh. Instead, increase
   // capture cadence when the camera moves, with a bounded GPU budget.
   const moving=camera.position.distanceToSquared(lastEye)>.0064||1-dir.dot(lastDir)>.00001;
   if(!moving||now-lastTime<1000/profile.movingHz){
    u.oceanDecorMix.value=profile.mix;
    return false;
   }
  }
  if(!configureWaterReflectionCamera(camera,mirror,NATURAL_WATER_LEVEL,profile.far))return false;
  if(!target||target.width!==w||target.height!==h){
   release();target=new T.WebGLRenderTarget(w,h,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true,stencilBuffer:false});
   target.texture.name='Reflets diffus du décor';target.texture.generateMipmaps=false;
  }
  // Only crop synchronous captures: a reused texture must retain its guard band when the camera moves.
  const rect=cadence==='screen'&&cropMode==='on'?reflectionCaptureRect(camera,mirror,waters,w,h,surface,frustum):{x:0,y:0,w,h};
  fullProjection.copy(mirror.projectionMatrix);
  const oldTarget=gpu.getRenderTarget(),oldFace=gpu.getActiveCubeFace?.()??0,oldMip=gpu.getActiveMipmapLevel?.()??0,oldAlpha=gpu.getClearAlpha(),oldBackground=scene.background,oldAuto=gpu.autoClear;
  gpu.getClearColor(oldColor);
  const shadowAuto=gpu.shadowMap.autoUpdate,shadowNeeds=gpu.shadowMap.needsUpdate;
  const visibility=new Map();
  for(const o of [...hidden,...waters])if(o&&!visibility.has(o)){visibility.set(o,o.visible);o.visible=false}
  try{
   // No sky/cloud pass: transparent pixels blend back into the existing sky shader.
   // Preserve the already computed shadow maps and never render shadows twice.
   scene.background=null;gpu.autoClear=false;gpu.shadowMap.autoUpdate=false;gpu.shadowMap.needsUpdate=false;
   target.viewport.set(0,0,w,h);gpu.setRenderTarget(target);gpu.setClearColor(0x000000,0);gpu.clear(true,true,true);
   if(rect.w!==w||rect.h!==h){
    mirror.projectionMatrix.copy(reflectionCropProjection(fullProjection,rect,w,h));
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    target.viewport.set(rect.x,rect.y,rect.w,rect.h);gpu.setRenderTarget(target);
   }
   gpu.render(scene,mirror);
   calls=gpu.info?.render?.calls||0;triangles=gpu.info?.render?.triangles||0;pixels=rect.w*rect.h;fullPixels=w*h;
  }finally{
   mirror.projectionMatrix.copy(fullProjection);mirror.projectionMatrixInverse.copy(fullProjection).invert();target.viewport.set(0,0,w,h);
   gpu.setRenderTarget(oldTarget,oldFace,oldMip);gpu.setClearColor(oldColor,oldAlpha);gpu.autoClear=oldAuto;
   gpu.shadowMap.autoUpdate=shadowAuto;gpu.shadowMap.needsUpdate=shadowNeeds;scene.background=oldBackground;
   for(const [o,v]of visibility)o.visible=v;
  }
  // Project relative to the capture camera, rather than multiply large
  // world coordinates by a translated view matrix in the vertex shader.
  rotation.copy(mirror.matrixWorldInverse).setPosition(0,0,0);
  u.oceanDecorMatrix.value.multiplyMatrices(mirror.projectionMatrix,rotation);
  u.oceanDecorOrigin.value.copy(mirror.position);
  u.oceanDecorTexel.value.set(1/w,1/h);u.oceanDecorMap.value=target.texture;u.oceanDecorMix.value=profile.mix;
  nextDue=fixed?reflectionDeadline(now,sameCapture?nextDue:-Infinity,Number(cadence)):-Infinity;
  key=nextKey;lastTime=now;lastEye.copy(camera.position);camera.getWorldDirection(lastDir);passes++;updated=1;return true;
 }
 return {update,dispose:release,target:()=>target,stats:()=>({waterReflectionPasses:passes,waterReflectionUpdated:updated,waterReflectionCalls:calls,waterReflectionTriangles:triangles,waterReflectionPixels:pixels,waterReflectionFullPixels:fullPixels,waterReflectionCoverage:fullPixels?100*pixels/fullPixels:0,waterReflectionWidth:target?.width||0,waterReflectionHeight:target?.height||0})};
}
