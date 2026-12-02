// Sparse exact manual fog for first-person terrain beyond the near mask.
// Store only fogged cells, sorted by row and column; no world-sized texture.
import * as T from './vendor/three.module.min.js';
export function packFarFog(cells,maxTextureSize=2048){
 const points=[];
 for(const k of cells||[]){const [x,y]=k.split(',').map(Number);if(Number.isInteger(x)&&Number.isInteger(y)&&Math.abs(x)<16777216&&Math.abs(y)<16777216)points.push([x,y]);}
 points.sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
 const cap=Math.max(1,Math.min(2048,maxTextureSize||2048));
 if(points.length>Math.min(1048576,cap*cap))return {count:-1,width:1,height:1,data:new Float32Array(2)};
 const width=Math.max(1,Math.min(cap,points.length)),height=Math.max(1,Math.ceil(points.length/width)),data=new Float32Array(width*height*2);
 for(let i=0;i<points.length;i++){data[i*2]=points[i][0];data[i*2+1]=points[i][1];}
 return {count:points.length,width,height,data};
}
export const farFogGLSL=`
uniform sampler2D tacticalFarFog;
uniform int tacticalFarFogCount;
uniform int tacticalFarFogWidth;
float tacticalManualFog(vec2 cell){
 // Keep fail-closed overflow behaviour and the exact binary search, but
 // avoid multiple return paths in ANGLE's generated pixel executable.
 float fog=0.0;
 if(tacticalMode>1.5 && (any(lessThan(cell,vec2(0.0))) || any(greaterThanEqual(cell,tacticalSize)))){
  if(tacticalFarFogCount<0){
   fog=1.0;
  }else if(tacticalFarFogCount>0){
   vec2 wanted=cell+tacticalOrigin;
   int lo=0,hi=tacticalFarFogCount;
   for(int i=0;i<24;i++){
    if(lo>=hi)break;
    int mid=lo+(hi-lo)/2;
    vec2 p=texelFetch(tacticalFarFog,ivec2(mid%tacticalFarFogWidth,mid/tacticalFarFogWidth),0).rg;
    if(all(equal(p,wanted))){fog=1.0;break;}
    if(p.y<wanted.y||(p.y==wanted.y&&p.x<wanted.x))lo=mid+1;else hi=mid;
   }
  }
 }else{
  fog=texture2D(tacticalSight,(cell+0.5)/tacticalSize).g;
 }
 return fog;
}
`;
export function createFarFogLookup(maxTextureSize){
 const uniforms={tacticalFarFog:{value:null},tacticalFarFogCount:{value:0},tacticalFarFogWidth:{value:1}};
 let previousMap=null,previousFog=null,previousLength=-1,previousEpoch=null,texture=null;
 function update(map,epoch,enabled){
  if(!enabled){uniforms.tacticalFarFogCount.value=0;return;}
  const cells=map.fog||[];
  if(previousMap===map&&previousFog===cells&&previousLength===cells.length&&previousEpoch===epoch){
   uniforms.tacticalFarFogCount.value=texture?.userData.fogCount??0;return;
  }
  previousMap=map;previousFog=cells;previousLength=cells.length;previousEpoch=epoch;
  texture?.dispose();texture=null;uniforms.tacticalFarFog.value=null;
  const packed=packFarFog(cells,maxTextureSize);
  if(packed.count!==0){
   texture=new T.DataTexture(packed.data,packed.width,packed.height,T.RGFormat,T.FloatType);
   texture.minFilter=texture.magFilter=T.NearestFilter;texture.generateMipmaps=false;texture.needsUpdate=true;texture.userData.fogCount=packed.count;
  }
  uniforms.tacticalFarFog.value=texture;uniforms.tacticalFarFogCount.value=packed.count;uniforms.tacticalFarFogWidth.value=packed.width;
 }
 return {uniforms,update,dispose(){texture?.dispose();texture=null;previousMap=previousFog=null;}};
}
