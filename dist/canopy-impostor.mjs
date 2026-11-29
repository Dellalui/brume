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
 // Each texture represents a tuft of branches, NOT the entire tree.
 // The real crown geometry determines the shape of a conifer or broadleaf.
 // Overlapping lobes and fine holes retain the character of the leaf cards.
 const lobes=conifer?[[.48,.48,.33,.31],[.25,.40,.19,.17],[.75,.47,.20,.17],[.42,.72,.24,.19],[.62,.64,.23,.18],[.51,.26,.28,.16]]:[[.50,.64,.29,.28],[.28,.45,.22,.23],[.73,.47,.22,.23],[.45,.31,.30,.21],[.61,.79,.20,.15],[.31,.70,.20,.17],[.79,.64,.15,.18]];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)/size,v=(y+.5)/size,n=noise(x,y,19),coarse=noise(x>>3,y>>3,71),detail=noise(x>>1,y>>1,131);
  let edge=-1;
  for(const [cx,cy,rx,ry]of lobes){
   const dy=drooping?(v-cy)*.90:v-cy;
   edge=Math.max(edge,(1-Math.hypot((u-cx)/rx,dy/ry))*Math.min(rx,ry));
  }
  const holes=(noise(x>>2,y>>2,301)<.12&&detail<.45&&edge>.012)?-.024:0;
  const alpha=clamp((edge+(coarse-.5)*.050+(n-.5)*.025+holes)*size*.67+.5);
  const shade=clamp(.73+.11*v+.12*coarse+.09*detail+.055*n,.55,1),i=(y*size+x)*4;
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
// Hierarchical reduction of the actual branch crown clusters. Split
// along the widest spread, never replace the complete tree with a cone.
// A group stays localized; the vertical gaps and asymmetric branches
// of the source crown survive at every level.
export function canopyEnvelopes(clusters,maxGroups=6){
 if(!clusters.length)return [];
 const groups=[clusters.slice()],axes=['x','y','z'],limit=Math.max(1,Math.floor(maxGroups));
 const spread=cs=>axes.map(a=>Math.max(...cs.map(c=>c[a]))-Math.min(...cs.map(c=>c[a])));
 while(groups.length<limit){
  let chosen=-1,axis=0,best=-1;
  for(let i=0;i<groups.length;i++){
   const cs=groups[i];if(cs.length<2)continue;
   const dims=spread(cs),a=dims.indexOf(Math.max(...dims)),score=dims[a]*Math.sqrt(cs.length);
   if(score>best){best=score;chosen=i;axis=a;}
  }
  if(chosen<0)break;
  const sorted=groups[chosen].slice().sort((a,b)=>a[axes[axis]]-b[axes[axis]]||(a.seed||0)-(b.seed||0)),mid=Math.ceil(sorted.length/2);
  groups.splice(chosen,1,sorted.slice(0,mid),sorted.slice(mid));
 }
 return groups.map(cs=>{
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];let shade=0;
  for(const c of cs){
   const co=Math.cos(c.angle||0),si=Math.sin(c.angle||0),rx=Math.hypot(c.rx*co,c.ry*si),ry=Math.hypot(c.rx*si,c.ry*co),r=[rx,ry,c.rz];
   for(let i=0;i<3;i++){const v=c[axes[i]];lo[i]=Math.min(lo[i],v-r[i]);hi[i]=Math.max(hi[i],v+r[i]);}
   shade+=c.shade??1;
  }
  return {center:lo.map((v,i)=>(v+hi[i])/2),radius:lo.map((v,i)=>Math.max(.05,(hi[i]-v)*.5)),shade:shade/cs.length};
 });
}
export function canopyImpostorGeometry(T,clusters,input={},maxGroups=6,horizon=false){
 const pos=[],normal=[],color=[],uv=[],index=[],config=foliageConfig(input);
 // Same tint as ordinary foliage cards, without a separate bright horizon
 // palette or unnaturally solid silhouettes.
 const base=new T.Color(config.foliageColor).lerp(new T.Color('#a2b67a'),.13);
 for(const {center:[x,y,z],radius:[rx,ry,rz],shade}of canopyEnvelopes(clusters,maxGroups)){
  // Three intersecting planes, including an inclined cap: six triangles
  // per local tuft. An overhead view sees foliage instead of a paper edge.
  // Ellipsoid-normalized corners stay inside the source crown bounds.
  for(let k=0;k<3;k++){
   const a=k*Math.PI/3+.37,co=Math.cos(a),si=Math.sin(a),tilt=[.32,-.42,1.05][k],ct=Math.cos(tilt),st=Math.sin(tilt),n=pos.length/3;
   for(const [u,v]of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    const px=(u*co-v*si*st)*.7071,py=v*ct*.94,pz=(u*si+v*co*st)*.7071;
    pos.push(x+px*rx,z+py*rz,y+pz*ry);
    const ny=Math.max(.25,.72+py*.45),len=Math.hypot(px*.65,ny,pz*.65);
    normal.push(px*.65/len,ny/len,pz*.65/len);
    const tint=shade*(.91+.14*(v+1)/2);color.push(base.r*tint,base.g*tint,base.b*tint);
   }
   uv.push(0,0,1,0,1,1,0,1);index.push(n,n+1,n+2,n,n+2,n+3);
  }
 }
 const g=new T.BufferGeometry();for(const [name,array,n]of [['position',pos,3],['normal',normal,3],['color',color,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(array,n));
 g.setIndex(index);
 if(horizon){g.setAttribute('horizonRank',new T.Float32BufferAttribute(new Float32Array(pos.length/3),1));g.setAttribute('horizonLowPosition',new T.Float32BufferAttribute(pos,3));}
 g.computeBoundingBox();g.computeBoundingSphere();return g;
}
