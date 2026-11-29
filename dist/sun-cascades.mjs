import * as T from './vendor/three.module.min.js';
// Two directional shadow maps, one physical sun. The second light has zero
// intensity. Blend the shadow factors of its coarse map and the fine map;
// never add a second contribution to the direct lighting.
const patched=new WeakSet();
const original=T.ShaderChunk.lights_fragment_begin;
const line='directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
const replacement=`
#if NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX == 0
 if(directLight.visible && receiveShadow){
  vec3 q=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;
  float edge=min(min(min(q.x,1.0-q.x),min(q.y,1.0-q.y)),min(q.z,1.0-q.z));
  float blend=smoothstep(0.025,0.13,edge);
  float nearShadow=1.0,farShadow=1.0;
  if(blend>0.0)nearShadow=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowIntensity,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
  if(blend<1.0){
   vec3 f=vDirectionalShadowCoord[1].xyz/vDirectionalShadowCoord[1].w;
   float margin=min(min(min(f.x,1.0-f.x),min(f.y,1.0-f.y)),min(f.z,1.0-f.z));
   float fade=smoothstep(0.015,0.075,margin);
   if(fade>0.0)farShadow=mix(1.0,getShadow(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,directionalLightShadows[1].shadowIntensity,directionalLightShadows[1].shadowBias,directionalLightShadows[1].shadowRadius,vDirectionalShadowCoord[1]),fade);
  }
  directLight.color*=mix(farShadow,nearShadow,blend);
 }
#elif NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX == 1
 // The zero-energy distant light supplies only the second shadow texture.
#else
 ${line}
#endif
`;
export function installSunCascade(material){
 if(!material||patched.has(material)||!(material.isMeshStandardMaterial||material.isMeshLambertMaterial||material.isMeshPhongMaterial||material.isMeshToonMaterial))return;
 if(!original.includes(line))throw Error('Unsupported Three.js directional shadow shader');
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',original.replace(line,replacement));
 };
 material.customProgramCacheKey=()=>key+'|brume-sun-cascade-v1';material.needsUpdate=true;patched.add(material);
}
export function installSceneSunCascades(scene){
 scene.traverseVisible(o=>{if(!o.material)return;for(const m of Array.isArray(o.material)?o.material:[o.material])installSunCascade(m)});
}
export function createDistantSun(){
 const light=new T.DirectionalLight(0xffffff,0);
 light.name='Ombres solaires distantes';light.visible=false;light.castShadow=false;
 light.shadow.autoUpdate=false;return light;
}
// A stationary orthographic shadow camera needs no projection rebuild.
export function setShadowProjection(camera,radius,far){
 if(camera.left===-radius&&camera.right===radius&&camera.top===radius&&camera.bottom===-radius&&camera.near===.1&&camera.far===far)return false;
 Object.assign(camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:.1,far});camera.updateProjectionMatrix();return true;
}
export function configureDistantSun(far,sun,radius,quality,maxTextureSize=4096){
 const enabled=radius>0&&sun.castShadow;
 far.visible=far.castShadow=enabled;
 if(!enabled)return false;
 const resolution=Math.min(maxTextureSize,quality===1?1024:radius>800?4096:2048);
 const changed=far.shadow.mapSize.x!==resolution;
 if(changed){far.shadow.mapSize.set(resolution,resolution);far.shadow.map?.dispose();far.shadow.map=null;far.shadow.mapPass?.dispose();far.shadow.mapPass=null;}
 const direction=sun.position.clone().sub(sun.target.position).normalize(),distance=radius*2+64;
 far.target.position.copy(sun.target.position);far.position.copy(far.target.position).addScaledVector(direction,distance);
 far.shadow.intensity=sun.shadow.intensity;far.shadow.radius=Math.max(.8,sun.shadow.radius*.65);
 far.shadow.bias=-.00012;far.shadow.normalBias=Math.min(.18,Math.max(.025,2*radius/resolution*.18));
 setShadowProjection(far.shadow.camera,radius,distance*2);return changed;
}
