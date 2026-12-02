import * as T from './vendor/three.module.min.js';
import {BLOCKS} from './blocks.mjs';
import {isVoxelFoliage,applyVoxelFoliage} from './voxel-foliage-texture.mjs';

// The photographs live alongside the app. Their CC0 provenance is recorded in
// assets/materials/SOURCES.md; no third-party request is made by the renderer.
const ASSETS={
 grass:{scale:.52,color:'#71814d',natural:true,roughness:.97},
 dirt:{scale:.7,color:'#82715b',natural:true,roughness:.97},
 sand:{scale:.65,color:'#c6b58b',natural:true,roughness:.98},
 gravel:{scale:.8,color:'#8a8880',natural:true,roughness:.95},
 stone:{scale:.6,color:'#8c9189',natural:true,roughness:.91},
 cobble:{scale:.65,color:'#9b9c90',natural:false,roughness:.92},
 brick:{scale:.8,color:'#a77864',natural:false,roughness:.91},
 sandstone:{scale:.7,color:'#c4b28e',natural:false,roughness:.94},
 wood:{scale:.6,color:'#a38b68',natural:false,roughness:.82},
 bark:{scale:.8,color:'#76614b',natural:false,roughness:.98},
 leaves:{scale:.65,color:'#678052',natural:true,roughness:.94},
 snow:{scale:.5,color:'#e0e5e3',natural:true,roughness:.9},
 marble:{scale:.55,color:'#c8c6bc',natural:true,roughness:.34},
 metal:{scale:.8,color:'#90968f',natural:false,roughness:.46,metalness:.65},
 ice:{scale:.45,color:'#acd2d9',natural:true,roughness:.22},
 lava:{scale:.65,color:'#d77b3a',natural:true,roughness:.83}
};

const MATERIAL_ASSET={
 grass:'grass',dirt:'dirt',sand:'sand',gravel:'gravel',clay:'dirt',snow:'snow',mud:'dirt',
 stone:'stone',cobble:'cobble',granite:'stone',marble:'marble',slate:'stone',coal:'stone',iron:'stone',copper:'stone',gold:'stone',crystal:'stone',
 oak:'bark',pinewood:'bark',birchwood:'bark',planks:'wood',darkplanks:'wood',paleplanks:'wood',
 brick:'brick',stonebrick:'sandstone',sandstone:'sandstone',tile:'brick',white:'stone',red:'stone',blue:'stone',purple:'stone',mossbrick:'cobble',
 leaves:'leaves',darkleaves:'leaves',treeleaves:'leaves',darktreeleaves:'leaves',hay:'wood',cactus:'bark',ice:'ice',glass:'ice',water:'ice',lava:'lava',
 basalt:'stone',infernal:'stone',ash:'dirt',magma:'lava',obsidian:'marble',soul:'sand',hellbrick:'brick',glowstone:'stone'
};

const COLORED=new Set(['clay','mud','granite','slate','coal','iron','copper','gold','crystal','birchwood','darkplanks','paleplanks','stonebrick','tile','white','red','blue','purple','mossbrick','darkleaves','treeleaves','darktreeleaves','hay','cactus','glass','water','basalt','infernal','ash','obsidian','soul','hellbrick','glowstone']);
const ORES=new Set(['coal','iron','copper','gold','crystal','glowstone']);

/** A palette entry is also used by inventory thumbnails and material audits. */
export function surfaceDefinition(kind='stone',face='side'){
 const block=BLOCKS[kind],known=ASSETS[kind],id=block||known?kind:'stone';
 let asset=MATERIAL_ASSET[id]||id,detailOnly=COLORED.has(id),endGrain=false;
 const top=face==='top'||face==='ground',bottom=face==='bottom';
 if(id==='grass'&&!top)asset='dirt';
 if(['oak','pinewood','birchwood'].includes(id)&&(top||bottom)){asset='wood';endGrain=true;detailOnly=true;}
 const base=ASSETS[asset]||ASSETS.stone;
 let roughness=base.roughness,metalness=base.metalness||0;
 if(id==='glass'){roughness=.12;metalness=.03;}
 if(id==='water'){roughness=.24;metalness=.02;}
 if(ORES.has(id))metalness=['iron','copper','gold'].includes(id)?.16:.04;
 return{kind:id,asset,url:new URL('./assets/materials/'+asset+'.jpg',import.meta.url).href,face,
  scale:base.scale,natural:base.natural,rotationMode:base.natural?'quarter-turn-blend':'aligned',
  color:detailOnly?(top?block?.top:block?.side)||base.color:'#ffffff',
  previewColor:(top?block?.top:block?.side)||base.color,
  detailOnly,roughness,metalness,endGrain,ore:ORES.has(id)?block?.accent:null,
  birch:id==='birchwood'&&!top&&!bottom,ribbed:id==='cactus'&&!top&&!bottom,
  grassCap:id==='grass'&&!top&&!bottom};
}

// This integer hash is mirrored in GLSL. It does not depend on map creation,
// draw order, camera position or time, so reloads keep exactly the same layout.
export function surfaceHash(x,y,seed=211){
 let h=(Math.imul(Math.floor(x),0x8da6b343)^Math.imul(Math.floor(y),0xd8163841)^Math.imul(seed,0xcb1ab31f))>>>0;
 h=Math.imul(h^(h>>>16),0x7feb352d)>>>0;
 h=Math.imul(h^(h>>>15),0x846ca68b)>>>0;
 return(h^(h>>>16))>>>0;
}
export function surfaceVariation(x,y,seed=211){
 const h=surfaceHash(x,y,seed);
 return{quarterTurns:h&3,rotation:(h&3)*Math.PI/2,offset:[((h>>>2)&1023)/1024,((h>>>12)&1023)/1024]};
}
export function surfaceFaceScale(width=1,height=1,depth=1,axis='y'){
 return axis==='x'?[Math.abs(depth),Math.abs(height)]:axis==='z'?[Math.abs(width),Math.abs(height)]:[Math.abs(width),Math.abs(depth)];
}

// All projected texture frequencies are hundredths of a repeat per unit.
 // A 100-unit anchor therefore removes an integer number of texture repeats.
 // Keep the repeat identity for the integer hash, but interpolate only local
 // coordinates: at x=131072 a float32 world position has ~1/64-unit steps.
export const SURFACE_ORIGIN_STEP=100;
const VERTEX_DECLARATIONS=`
varying vec3 brumesSurfacePosition;
varying vec3 brumesSurfaceNormal;
varying vec3 brumesSurfaceWorld;
flat varying vec3 brumesSurfaceOrigin;
varying vec3 brumesSurfaceRelative;
varying vec2 brumesSurfaceUv;
varying float brumesSurfaceFaceV;
varying float brumesSurfaceHeight;
`;

const VERTEX_BODY=`
mat4 brumesSurfaceMatrix=modelMatrix;
#ifdef USE_INSTANCING
 brumesSurfaceMatrix=modelMatrix*instanceMatrix;
#endif
vec3 brumesSurfaceScale=vec3(length(brumesSurfaceMatrix[0].xyz),length(brumesSurfaceMatrix[1].xyz),length(brumesSurfaceMatrix[2].xyz));
brumesSurfaceRelative=transformed*brumesSurfaceScale;
// Keep the root translation separate from the local instance translation.
vec3 brumesRootAnchor=floor(modelMatrix[3].xyz/${SURFACE_ORIGIN_STEP.toFixed(1)})*${SURFACE_ORIGIN_STEP.toFixed(1)};
vec3 brumesLocalCenter=modelMatrix[3].xyz-brumesRootAnchor;
#ifdef USE_INSTANCING
 brumesLocalCenter+=mat3(modelMatrix)*instanceMatrix[3].xyz;
#endif
vec3 brumesAnchorDelta=floor(brumesLocalCenter/${SURFACE_ORIGIN_STEP.toFixed(1)})*${SURFACE_ORIGIN_STEP.toFixed(1)};
brumesSurfaceOrigin=brumesRootAnchor+brumesAnchorDelta;
vec3 brumesSurfaceLocalTranslation=brumesLocalCenter-brumesAnchorDelta;
brumesSurfacePosition=brumesSurfaceRelative+brumesSurfaceLocalTranslation;
brumesSurfaceWorld=mat3(brumesSurfaceMatrix)*transformed+brumesSurfaceLocalTranslation;
brumesSurfaceNormal=normal;
brumesSurfaceUv=uv;
brumesSurfaceFaceV=uv.y;
brumesSurfaceHeight=brumesSurfaceScale.y;
`;

const FRAGMENT_LIBRARY=`
varying vec3 brumesSurfacePosition;
varying vec3 brumesSurfaceNormal;
varying vec3 brumesSurfaceWorld;
flat varying vec3 brumesSurfaceOrigin;
varying vec3 brumesSurfaceRelative;
varying vec2 brumesSurfaceUv;
varying float brumesSurfaceFaceV;
varying float brumesSurfaceHeight;
uniform float brumesSurfaceScale;
uniform float brumesSurfaceNatural;
uniform float brumesSurfaceQuality;
uniform float brumesSurfaceDetail;
uniform vec3 brumesOreAccent;

uint brumesSurfaceHash(ivec2 p){
 uint h=uint(p.x)*0x8da6b343u ^ uint(p.y)*0xd8163841u ^ 211u*0xcb1ab31fu;
 h=(h^(h>>16u))*0x7feb352du;
 h=(h^(h>>15u))*0x846ca68bu;
 return h^(h>>16u);
}
vec2 brumesQuarterTurn(vec2 p,uint turn){
 if(turn==1u)return vec2(-p.y,p.x);
 if(turn==2u)return -p;
 if(turn==3u)return vec2(p.y,-p.x);
 return p;
}
vec4 brumesTileSample(sampler2D image,vec2 uv,ivec2 cell,vec2 dx,vec2 dy){
 uint h=brumesSurfaceHash(cell),turn=h&3u;
 vec2 offset=vec2(float((h>>2u)&1023u),float((h>>12u)&1023u))/1024.0;
 // Repeat wrapping makes the integer part unnecessary for sampling. Keep
 // the original local derivatives for mip and anisotropic filtering.
 return textureGrad(image,brumesQuarterTurn(fract(uv),turn)+offset,brumesQuarterTurn(dx,turn),brumesQuarterTurn(dy,turn));
}
vec4 brumesSurfaceSample(sampler2D image,vec2 uv,float natural,ivec2 tileOrigin){
 // Explicitly initialized, single return: avoid ANGLE/D3D11's generated
 // return-temporary X4000 warning without adding a fifth texture sample.
 vec4 sampleColor=vec4(0.0);
 if(natural<0.5||brumesSurfaceQuality<0.5){
  sampleColor=texture2D(image,uv);
 }else{
  // Neighboring patches share the same samples at each boundary.
  ivec2 cell=tileOrigin+ivec2(floor(uv));
  vec2 f=fract(uv),w=f*f*(3.0-2.0*f),dx=dFdx(uv),dy=dFdy(uv);
  vec4 a=brumesTileSample(image,uv,cell,dx,dy);
  vec4 b=brumesTileSample(image,uv,cell+ivec2(1,0),dx,dy);
  vec4 c=brumesTileSample(image,uv,cell+ivec2(0,1),dx,dy);
  vec4 d=brumesTileSample(image,uv,cell+ivec2(1,1),dx,dy);
  sampleColor=mix(mix(a,b,w.x),mix(c,d,w.x),w.y);
 }
 return sampleColor;
}
vec2 brumesProjectedUv(){
 vec3 n=abs(brumesSurfaceNormal);
 if(n.y>=n.x&&n.y>=n.z)return brumesSurfacePosition.xz;
 if(n.x>=n.z)return brumesSurfacePosition.zy;
 return brumesSurfacePosition.xy;
}
vec2 brumesProjectedOrigin(){
 vec3 n=abs(brumesSurfaceNormal);
 if(n.y>=n.x&&n.y>=n.z)return brumesSurfaceOrigin.xz;
 if(n.x>=n.z)return brumesSurfaceOrigin.zy;
 return brumesSurfaceOrigin.xy;
}
ivec2 brumesTileOrigin(vec2 origin,float scale){
 // The anchor is a multiple of 100 and each supported scale has at most
 // two decimals. Round away multiplication error, never the local UV.
 return ivec2(round(origin*scale));
}
float brumesDetail(vec3 color){
 float luminance=dot(color,vec3(0.2126,0.7152,0.0722));
 return clamp(0.79+luminance*0.62,0.79,1.14);
}
`;

function shaderMapBody(spec){
 let body=`
#ifdef USE_MAP
 vec2 brumesUV=${spec.projection==='ground'?'brumesSurfaceWorld.xz':spec.projection==='uv'?'brumesSurfaceUv':'brumesProjectedUv()'}*brumesSurfaceScale;
 vec2 brumesUVAnchor=${spec.projection==='ground'?'brumesSurfaceOrigin.xz':spec.projection==='uv'?'vec2(0.0)':'brumesProjectedOrigin()'};
 ivec2 brumesUVTile=brumesTileOrigin(brumesUVAnchor,brumesSurfaceScale);
 vec4 brumesColor;
 float brumesDetailMode=brumesSurfaceDetail;
`;
 if(spec.smoothTerrain){
  body+=`
 float h=brumesSurfaceWorld.y+brumesSurfaceOrigin.y;
 float sand=1.-smoothstep(-.25,1.6,h),rock=smoothstep(13.5,17.,h),snow=max(smoothstep(18.5,21.5,h),brumesTerrainWinter*(1.-sand));
 brumesColor=texture2D(map,brumesUV);
 if(sand>.001)brumesColor=mix(brumesColor,texture2D(brumesGroundSand,brumesUV*1.25),sand);
 if(rock>.001)brumesColor=mix(brumesColor,texture2D(brumesGroundStone,brumesUV*1.15),rock);
 if(snow>.001)brumesColor=mix(brumesColor,texture2D(brumesGroundSnow,brumesUV*.96),snow);
 brumesDetailMode=0.;
 `;
 }else if(spec.terrain){
  body+=`
 if(brumesGroundType>3.5){brumesColor=brumesSurfaceSample(brumesGroundSand,brumesSurfaceWorld.xz*0.65,1.0,brumesTileOrigin(brumesSurfaceOrigin.xz,0.65));brumesDetailMode=0.0;}
 else if(brumesGroundType>2.5){brumesColor=brumesSurfaceSample(brumesGroundSnow,brumesSurfaceWorld.xz*0.5,1.0,brumesTileOrigin(brumesSurfaceOrigin.xz,0.5));brumesDetailMode=0.0;}
 else if(brumesGroundType>1.5){brumesColor=brumesSurfaceSample(brumesGroundDirt,brumesSurfaceWorld.xz*0.7,1.0,brumesTileOrigin(brumesSurfaceOrigin.xz,0.7));brumesDetailMode=0.0;}
 else if(brumesGroundType>0.5){brumesColor=brumesSurfaceSample(brumesGroundStone,brumesSurfaceWorld.xz*0.6,1.0,brumesTileOrigin(brumesSurfaceOrigin.xz,0.6));brumesDetailMode=1.0;}
 else brumesColor=brumesSurfaceSample(map,brumesUV,brumesSurfaceNatural,brumesUVTile);
`;
 }else body+='brumesColor=brumesSurfaceSample(map,brumesUV,brumesSurfaceNatural,brumesUVTile);\n';

 if(spec.birch)body+=`
 vec2 brumesBirchGrid=vec2(brumesUV.x*6.0,brumesUV.y*23.0);
 uint brumesBirchHash=brumesSurfaceHash(ivec2(floor(brumesBirchGrid))+brumesUVTile*ivec2(6,23));
 vec2 brumesBirchCell=fract(brumesBirchGrid);
 float brumesLenticel=step(0.81,float(brumesBirchHash&1023u)/1024.0)*(1.0-smoothstep(0.1,0.26,abs(brumesBirchCell.y-0.5)))*(1.0-smoothstep(0.25,0.48,abs(brumesBirchCell.x-0.5)));
 brumesColor.rgb*=1.0-brumesLenticel*0.6;
`;
 if(spec.ribbed)body+=`
 float brumesRib=0.5+0.5*cos(brumesUV.x*62.83185);
 brumesColor.rgb*=mix(0.6,1.15,smoothstep(0.05,0.8,brumesRib));
`;
 if(spec.ore)body+=`
 vec2 brumesOreGrid=brumesUV*11.0;
 ivec2 brumesOreCell=ivec2(floor(brumesOreGrid))+brumesUVTile*11;
 float brumesOreSeed=float(brumesSurfaceHash(brumesOreCell)&1023u)/1024.0;
 vec2 brumesOrePoint=fract(brumesOreGrid)-0.5;
 float brumesOreMask=step(0.77,brumesOreSeed)*(1.0-smoothstep(0.12,0.36,abs(brumesOrePoint.x)+abs(brumesOrePoint.y)));
`;
 body+=`
 vec3 brumesAlbedo=brumesDetailMode>0.5?vec3(brumesDetail(brumesColor.rgb)):brumesColor.rgb;
`;
 // End grain must modulate the final albedo, not the compressed photograph
 // detail. One unit of world-aligned wood gets its own pith and rings,
 // including on greedy sector quads. Derivatives of the unwrapped coordinate
 // suppress subpixel rings at distance without a hard LOD boundary.
 if(spec.endGrain)body+=`
 vec2 brumesGrainCoord=${spec.projection==='uv'?'brumesSurfaceUv':'brumesSurfacePosition.xz'};
 vec2 brumesGrainCell=${spec.projection==='uv'?'vec2(0.0)':'floor(brumesGrainCoord)+brumesSurfaceOrigin.xz'};
 uint brumesGrainSeed=brumesSurfaceHash(ivec2(brumesGrainCell));
 vec2 brumesGrainPoint=${spec.projection==='uv'?'brumesGrainCoord':'fract(brumesGrainCoord)-0.5'};
 brumesGrainPoint-=vec2(float(brumesGrainSeed&255u),float((brumesGrainSeed>>8u)&255u))/255.0*0.14-0.07;
 float brumesGrainRadius=length(brumesGrainPoint*vec2(1.0,1.13));
 float brumesGrainWave=brumesGrainRadius*78.0+0.65*sin(brumesGrainPoint.x*18.0)+0.4*sin(brumesGrainPoint.y*24.0);
 float brumesGrainWidth=max(length(dFdx(brumesGrainCoord)),length(dFdy(brumesGrainCoord)));
 float brumesGrainDetail=1.0-smoothstep(0.022,0.085,brumesGrainWidth);
 float brumesGrainRing=smoothstep(-0.3,0.6,sin(brumesGrainWave));
 float brumesGrainBark=${spec.projection==='uv'?'0.0':'smoothstep(0.43,0.5,max(abs(brumesGrainPoint.x),abs(brumesGrainPoint.y)))'};
 float brumesGrainPith=1.0-smoothstep(0.025,0.065,brumesGrainRadius);
 vec3 brumesGrainTone=mix(vec3(0.48,0.39,0.28),vec3(1.36,1.25,1.05),brumesGrainRing);
 brumesGrainTone=mix(brumesGrainTone,vec3(0.40,0.30,0.20),max(brumesGrainBark*0.86,brumesGrainPith*0.65));
 brumesAlbedo*=mix(vec3(0.96),brumesGrainTone,brumesGrainDetail);
 `;
 if(spec.ore)body+='brumesAlbedo=mix(brumesAlbedo,brumesOreAccent*1.35,brumesOreMask*0.8);\n';
 if(spec.grassCap)body+=`
 // Integer cycles per 100 units make the edge pattern invariant when
 // neighboring instances choose different anchors.
 float brumesEdgeNoise=sin(6.28318530718*(brumesSurfacePosition.x*2.7+brumesSurfacePosition.z*2.1))*0.014+sin(6.28318530718*(brumesSurfacePosition.x*4.9-brumesSurfacePosition.z*3.7))*0.009;
 float brumesTopDistance=(1.0-brumesSurfaceFaceV)*max(brumesSurfaceHeight,0.1);
 float brumesCap=1.0-smoothstep(0.17+brumesEdgeNoise,0.29+brumesEdgeNoise,brumesTopDistance);
 vec3 brumesGrass=brumesSurfaceSample(brumesGrassTexture,brumesUV*0.8,1.0,brumesTileOrigin(brumesUVAnchor,brumesSurfaceScale*0.8)).rgb;
 brumesAlbedo=mix(brumesAlbedo,brumesGrass,brumesCap);
`;
 if(spec.wallCover)body+=`
 // A fixed world-space rim: tall cliff faces keep their exposed earth.
 float brumesTopDistance=(1.0-brumesSurfaceFaceV)*max(brumesSurfaceHeight,0.1);
 float brumesEdgeNoise=sin(6.28318530718*(brumesSurfaceWorld.x*2.7+brumesSurfaceWorld.z*2.1))*0.035+sin(6.28318530718*(brumesSurfaceWorld.x*4.9-brumesSurfaceWorld.z*3.7))*0.020;
 float brumesCap=1.0-smoothstep(0.17+brumesEdgeNoise,0.29+brumesEdgeNoise,brumesTopDistance);
 float brumesWallCode=floor(brumesWallTint.r*0.5);
 if(brumesWallCode>0.5){
  vec3 tint=vec3(brumesWallTint.r-brumesWallCode*2.0,brumesWallTint.gb);
  // At the top edge this matches the horizontal surface projection.
  vec2 coverUV=brumesSurfaceWorld.xz+vec2(brumesTopDistance*0.6);
  vec2 anchor=brumesSurfaceOrigin.xz;
  vec3 coverColor;
  if(brumesWallCode<1.5)coverColor=brumesSurfaceSample(brumesGrassTexture,coverUV*0.52,1.0,brumesTileOrigin(anchor,0.52)).rgb;
  else if(brumesWallCode<2.5)coverColor=brumesSurfaceSample(brumesWallSnow,coverUV*0.50,1.0,brumesTileOrigin(anchor,0.50)).rgb;
  else coverColor=brumesSurfaceSample(brumesWallSand,coverUV*0.65,1.0,brumesTileOrigin(anchor,0.65)).rgb;
  brumesAlbedo=mix(brumesAlbedo,coverColor*tint,brumesCap);
 }
`;
 body+=`
 diffuseColor.rgb*=brumesAlbedo;
 diffuseColor.a*=brumesColor.a;
#endif
`;
 return body;
}

export function createSurfaceLibrary({createCanvas,onReady=()=>{},anisotropy=4}={}){
 const entries=new Map(),records=new Map(),quality={value:1},treeTextureFootprint={value:1000000};let disposed=false;
 const maxAnisotropy=Math.max(1,Math.min(8,Number(anisotropy)||1));
 const makeCanvas=createCanvas||(()=>globalThis.document?.createElement?.('canvas'));
 function configure(texture,key,state){
  texture.name='Les Brumes / '+key;
  texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.anisotropy=maxAnisotropy;
  texture.userData={surfaceAsset:key,surfaceState:state};
  texture.needsUpdate=true;
  return texture;
 }
 function placeholder(key){
  const canvas=makeCanvas?.(),base=ASSETS[key]||ASSETS.stone;
  if(canvas){
   canvas.width=canvas.height=64;
   const ctx=canvas.getContext?.('2d');
   if(ctx){
    ctx.fillStyle=base.color;ctx.fillRect(0,0,64,64);
    // A quiet, periodic fallback remains usable offline while the photo loads.
    for(let y=0;y<8;y++)for(let x=0;x<8;x++){
     ctx.fillStyle=(surfaceHash(x,y)&1)?'#ffffff08':'#00000008';
     ctx.fillRect(x*8,y*8,8,8);
    }
    return configure(new T.CanvasTexture(canvas),key,'fallback');
   }
  }
  const color=new T.Color(base.color).convertLinearToSRGB();
  return configure(new T.DataTexture(new Uint8Array([Math.round(color.r*255),Math.round(color.g*255),Math.round(color.b*255),255]),1,1,T.RGBAFormat),key,'fallback');
 }
 function texture(key='stone'){
  if(disposed)throw Error('Surface library has been disposed');
  if(!ASSETS[key])key='stone';
  if(entries.has(key))return entries.get(key).texture;
  const entry={texture:placeholder(key),state:'fallback',image:null};entries.set(key,entry);
  // Node geometry tests intentionally do not start image/network work.
  if(typeof globalThis.Image==='function'){
   const image=new globalThis.Image();entry.image=image;entry.state='loading';image.decoding='async';
   image.onload=()=>{
    if(disposed)return;
    const old=entry.texture;
    entry.texture=configure(new T.Texture(image),key,'loaded');entry.state='loaded';entry.image=null;
    // Replace, rather than resize, an already uploaded placeholder texture.
    for(const record of records.values())if(record.assets.has(key))record.bind();
    old.dispose();onReady();
   };
   image.onerror=()=>{if(disposed)return;entry.state='error';entry.image=null;onReady();};
   image.src=new URL('./assets/materials/'+key+'.jpg',import.meta.url).href;
  }
  return entry.texture;
 }
 function apply(material,options={}){
  if(disposed)throw Error('Surface library has been disposed');
  const kind=options.kind||'stone',face=options.face||((options.projection==='ground'||options.terrain)?'ground':'side'),def=surfaceDefinition(kind,face);
  // Voxel leaves use one alpha atlas instead of four blended photo samples.
  // Keep the palette and the caller's fog/light hooks, including cutaway.
  if(isVoxelFoliage(kind)){
   material.roughness=def.roughness;material.metalness=def.metalness;
   if(options.detailOnly!==true)material.color.set(def.color);
   material.userData.surface={kind:def.kind,face,asset:def.asset,projection:'box',detailOnly:def.detailOnly,rotationMode:'aligned'};
   return applyVoxelFoliage(T,material);
  }
  const spec={...def,projection:options.projection||'box',terrain:!!options.terrain,smoothTerrain:!!options.smoothTerrain,farTexture:!!options.farTexture,
   detailOnly:options.detailOnly??def.detailOnly,grassCap:options.grassCap??def.grassCap,wallCover:!!options.wallCover,treeTextureLOD:['oak','pinewood','birchwood','leaves','darkleaves','treeleaves','darktreeleaves'].includes(kind)};
  const previous=records.get(material);
  const before=previous?.before||material.onBeforeCompile;
  const originalKey=previous?.originalKey||material.customProgramCacheKey.call(material);
  if(previous)material.removeEventListener('dispose',previous.release);
  material.map=texture(def.asset);
  material.roughness=def.roughness;
  material.metalness=def.metalness;
  if(options.detailOnly!==true)material.color.set(def.color);
  const uniforms={
   brumesSurfaceScale:{value:def.scale},brumesSurfaceNatural:{value:def.natural?1:0},brumesSurfaceQuality:quality,
   brumesSurfaceDetail:{value:spec.detailOnly?1:0},brumesTreeTextureFootprint:treeTextureFootprint,brumesOreAccent:{value:new T.Color(def.ore||'#ffffff')}
  };
  if(spec.smoothTerrain){material.userData.terrainWinter={value:0};uniforms.brumesTerrainWinter=material.userData.terrainWinter;}
  if(spec.grassCap||spec.wallCover)uniforms.brumesGrassTexture={value:texture('grass')};
  if(spec.wallCover){uniforms.brumesWallSnow={value:texture('snow')};uniforms.brumesWallSand={value:texture('sand')};}
  if(spec.terrain){uniforms.brumesGroundStone={value:texture('stone')};uniforms.brumesGroundDirt={value:texture('dirt')};uniforms.brumesGroundSnow={value:texture('snow')};uniforms.brumesGroundSand={value:texture('sand')};}
  const assets=new Set([def.asset]);
  if(spec.grassCap||spec.wallCover)assets.add('grass');
  if(spec.wallCover){assets.add('snow');assets.add('sand');}
  if(spec.terrain){assets.add('stone');assets.add('dirt');assets.add('snow');assets.add('sand');}
  const record={before,originalKey,uniforms,spec,assets,
   bind(){
    material.map=entries.get(def.asset).texture;
    if(spec.grassCap||spec.wallCover)uniforms.brumesGrassTexture.value=entries.get('grass').texture;
    if(spec.wallCover){uniforms.brumesWallSnow.value=entries.get('snow').texture;uniforms.brumesWallSand.value=entries.get('sand').texture;}
    if(spec.terrain){uniforms.brumesGroundStone.value=entries.get('stone').texture;uniforms.brumesGroundDirt.value=entries.get('dirt').texture;uniforms.brumesGroundSnow.value=entries.get('snow').texture;uniforms.brumesGroundSand.value=entries.get('sand').texture;}
    material.needsUpdate=true;
   },
   release(){records.delete(material);material.removeEventListener('dispose',record.release);}
  };
  records.set(material,record);material.addEventListener('dispose',record.release);
  material.onBeforeCompile=function(shader,renderer){
   before.call(this,shader,renderer);
   Object.assign(shader.uniforms,uniforms);
   let vertexDeclarations=VERTEX_DECLARATIONS,vertexBody=VERTEX_BODY,fragmentDeclarations=FRAGMENT_LIBRARY;
   if(spec.terrain){vertexDeclarations+='attribute float surfaceGroundType;\nflat varying float brumesGroundType;\n';vertexBody+='brumesGroundType=surfaceGroundType;\n';fragmentDeclarations+='flat varying float brumesGroundType;\nuniform sampler2D brumesGroundStone;\nuniform sampler2D brumesGroundDirt;\nuniform sampler2D brumesGroundSnow;\nuniform sampler2D brumesGroundSand;\n';}
   if(spec.smoothTerrain)fragmentDeclarations+='uniform float brumesTerrainWinter;\n';
   if(spec.grassCap||spec.wallCover)fragmentDeclarations+='uniform sampler2D brumesGrassTexture;\n';
   if(spec.wallCover){vertexDeclarations+='flat varying vec3 brumesWallTint;\n';vertexBody+='\nbrumesWallTint=vec3(0.0);\n#ifdef USE_INSTANCING_COLOR\n brumesWallTint=instanceColor;\n#endif\n';fragmentDeclarations+='flat varying vec3 brumesWallTint;\nuniform sampler2D brumesWallSnow;\nuniform sampler2D brumesWallSand;\n';shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','// wall cover color decoded in map fragment');}
   shader.vertexShader=vertexDeclarations+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n'+vertexBody);
   if(spec.treeTextureLOD){
    fragmentDeclarations='uniform float brumesTreeTextureFootprint;\n'+fragmentDeclarations;
    fragmentDeclarations=fragmentDeclarations.replace('vec4 a=brumesTileSample(image,uv,cell,dx,dy);',`float footprint=max(length(dx),length(dy))*float(textureSize(image,0).x);
     float blend=smoothstep(brumesTreeTextureFootprint*.5,brumesTreeTextureFootprint,footprint);
     if(blend>=1.0)return textureGrad(image,uv,dx,dy);
     vec4 a=brumesTileSample(image,uv,cell,dx,dy);`)
     .replace('return mix(mix(a,b,w.x),mix(c,d,w.x),w.y);','vec4 detail=mix(mix(a,b,w.x),mix(c,d,w.x),w.y); if(blend<=0.0)return detail; return mix(detail,textureGrad(image,uv,dx,dy),blend);');
   }
   if(spec.farTexture)fragmentDeclarations=fragmentDeclarations.replace('if(natural<0.5||brumesSurfaceQuality<0.5)return texture2D(image,uv);','return texture2D(image,uv,2.5);');
   shader.fragmentShader=fragmentDeclarations+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',shaderMapBody(spec));
  };
  const shaderFlags=[spec.projection,spec.terrain,spec.grassCap,spec.wallCover,spec.endGrain,spec.birch,spec.ribbed,!!spec.ore].join(':');
  material.customProgramCacheKey=()=>originalKey+'|brumes-surfaces-v3:'+shaderFlags+(spec.endGrain?'|end-grain-v2':'')+(spec.terrain?'|natural-sand-v1':'')+(spec.smoothTerrain?'|smooth-material-v1':'')+(spec.farTexture?'|far-mip-bias-v1':'')+(spec.treeTextureLOD?'|tree-texture-footprint-v1':'');
  material.userData.surface={kind:def.kind,face,asset:def.asset,projection:spec.projection,
   terrain:spec.terrain,wallCover:spec.wallCover,detailOnly:spec.detailOnly,rotationMode:def.rotationMode};
  material.needsUpdate=true;
  return material;
 }
 return{texture,apply,setQuality(value){quality.value=value==='fast'?0:1},setTreeTextureQuality(value,enabled=true){treeTextureFootprint.value=enabled?({extreme:3,low:6,normal:12,high:24,max:1000000}[value]??12):1000000},
  stats(){return{textures:entries.size,materials:records.size,loaded:[...entries.values()].filter(e=>e.state==='loaded').length,pending:[...entries.values()].filter(e=>e.state==='loading').length,failed:[...entries.values()].filter(e=>e.state==='error').length};},
  dispose(){if(disposed)return;disposed=true;for(const entry of entries.values()){if(entry.image){entry.image.onload=entry.image.onerror=null;}entry.texture.dispose();}entries.clear();for(const[material,record]of records)material.removeEventListener('dispose',record.release);records.clear();}
 };
}
