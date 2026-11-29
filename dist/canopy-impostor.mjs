// Far forest impostors. The source crown bounds come from the same growth
// graph as the nearby tree. A whole-crown cutout is not a scaled leaf spray.
import {foliageMipmaps,foliageTextureKind,FOLIAGE_ALPHA_TEST} from './foliage-cards.mjs';
import {foliageConfig,foliageMaterial} from './tree-foliage.mjs';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const noise=(x,y,s=0)=>{let h=Math.imul(x+137,0x45d9f3b)^Math.imul(y+53,0x119de1f3)^s;h=Math.imul(h^(h>>>16),0x45d9f3b);return ((h^(h>>>16))>>>0)/4294967296;};
export function canopyProfile(config={}){
 const kind=foliageTextureKind(config);
 return ['needle','pine','spruce','scale'].includes(kind)?'conifer':kind==='willow'?'willow':'broadleaf';
}
export function canopyPixels(profile='broadleaf',size=128){
 const pixels=new Uint8Array(size*size*4),conifer=profile==='conifer',drooping=profile==='willow';
 // Irregular overlapping lobes, deliberately opaque inside the silhouette.
 // Coarse texture noise gives the canopy depth without isolated giant leaves.
 const lobes=[[.50,.64,.29,.32],[.28,.45,.23,.25],[.73,.47,.23,.26],[.45,.31,.31,.23],[.61,.83,.21,.15],[.31,.73,.21,.19],[.81,.64,.14,.20]];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)/size,v=(y+.5)/size,n=noise(x,y,19),coarse=noise(x>>3,y>>3,71),detail=noise(x>>1,y>>1,131);
  let edge=-1;
  if(conifer){
   // Tapered, tiered branch silhouette with a natural irregular contour.
   const tier=1-((v*7.2)%1),half=(.45*(1-v)+.036)*(.73+.27*tier);
   edge=Math.min(half-Math.abs(u-.5-(coarse-.5)*.026),v-.055,.975-v);
  }else{
   for(const [cx,cy,rx,ry]of lobes){
    const dy=drooping?(v-cy)*.89:v-cy;
    edge=Math.max(edge,(1-Math.hypot((u-cx)/rx,dy/ry))*Math.min(rx,ry));
   }
  }
  const alpha=clamp((edge+(coarse-.5)*.037+(n-.5)*.019)*size*.60+.5);
  const shade=clamp(.65+.22*v+.12*coarse+.085*detail+.055*n,.48,1),i=(y*size+x)*4;
  pixels[i]=pixels[i+1]=pixels[i+2]=Math.round(shade*255);
  pixels[i+3]=Math.round(alpha*255);
 }
 return pixels;
}
const textures=new WeakMap();
export function canopyTexture(T,profile){
 let cache=textures.get(T);if(!cache){cache=new Map();textures.set(T,cache);}
 if(cache.has(profile))return cache.get(profile);
 const size=128,data=canopyPixels(profile,size),t=new T.DataTexture(data,size,size,T.RGBAFormat);
 t.name='Brume whole canopy '+profile;t.colorSpace=T.SRGBColorSpace;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
 t.mipmaps=foliageMipmaps(data,size,FOLIAGE_ALPHA_TEST);t.generateMipmaps=false;t.needsUpdate=true;cache.set(profile,t);return t;
}
export function canopyMaterial(T,config={},profile=canopyProfile(config)){
 const m=foliageMaterial(T,config);m.map=canopyTexture(T,profile);
 // Three's scene fog already matches the terrain and atmospheric light;
 // do not fake haze by fading the alpha-tested canopy out of existence.
 return m;
}
export function canopyImpostorGeometry(T,clusters,input={}){
 const pos=[],normal=[],color=[],uv=[],index=[],config=foliageConfig(input);
 const base=new T.Color(config.foliageColor).lerp(new T.Color('#a2b67a'),.13);
 const neutral=new T.Color().setScalar((base.r+base.g+base.b)/3);
 base.lerp(neutral,.10);
 if(clusters.length){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity;
  for(const c of clusters){const r=Math.max(c.rx,c.ry);x0=Math.min(x0,c.x-r);x1=Math.max(x1,c.x+r);y0=Math.min(y0,c.y-r);y1=Math.max(y1,c.y+r);z0=Math.min(z0,c.z-c.rz);z1=Math.max(z1,c.z+c.rz);}
  const x=(x0+x1)/2,y=(y0+y1)/2,rx=Math.max(.1,(x1-x0)*.54),ry=Math.max(.1,(y1-y0)*.54);
  // Three intersecting, slightly overlapping silhouette planes: six
  // triangles per tree, retaining the actual height and crown footprint.
  for(let k=0;k<3;k++){
   const a=k*Math.PI/3,dx=Math.cos(a)*rx,dz=Math.sin(a)*ry,n=pos.length/3;
   pos.push(x-dx,z0,y-dz,x+dx,z0,y+dz,x+dx,z1,y+dz,x-dx,z1,y-dz);
   for(let j=0;j<4;j++){normal.push(-Math.sin(a)*.45,.893,Math.cos(a)*.45);color.push(base.r,base.g,base.b);}
   uv.push(0,0,1,0,1,1,0,1);index.push(n,n+1,n+2,n,n+2,n+3);
  }
 }
 const g=new T.BufferGeometry();for(const [name,array,n]of [['position',pos,3],['normal',normal,3],['color',color,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(array,n));
 g.setIndex(index);g.computeBoundingBox();g.computeBoundingSphere();return g;
}
