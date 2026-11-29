// Graph-compatible cutout foliage. Concept: EZ-Tree's crossed leaf billboards,
// with independent Brume placement, atlas generation and material integration.
// https://github.com/dgreenheck/ez-tree (MIT). No upstream source/assets bundled.
const rng=seed=>{let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)};
const needleKeys=new Set(['pine','scots-pine','fir','spruce','larch','cedar','cypress']);
export function foliageTextureKind(config={}){
 const style=config.resolved||config.foliageStyle||'auto';
 if(style==='drooping'||style==='auto'&&config.key==='willow')return 'willow';
 if(style==='conifer'||needleKeys.has(config.key)){
  if(config.key==='cypress')return 'scale';
  if(config.key==='spruce'||config.key==='larch')return 'spruce';
  if(config.key==='pine'||config.key==='scots-pine')return 'pine';
  return 'needle';
 }
 if(['birch','fork','poplar','olive','young','ash-tree'].includes(config.key))return 'fine';
 return config.key==='oak'?'oak':'broad';
}
function segmentDistance(x,y,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1),0,1);
 return Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t);
}
// Small branching sprays instead of an oversized symmetric feather.
// Shapes are rasterized only over their own bounds. The atlas is shared.
export const FOLIAGE_TEXTURE_SIZE=256;
export const MAX_FOLIAGE_CARDS=64;
export function foliagePixels(kind,size=128){
 const data=new Uint8Array(size*size*4),needle=['needle','spruce','pine','scale'].includes(kind),willow=kind==='willow',fine=kind==='fine';
 const random=rng(0xace412^kind.split('').reduce((h,x)=>Math.imul(h^x.charCodeAt(0),16777619),2166136261)),aa=1.05/size;
 function stamp(x0,y0,x1,y1,sample){
  for(let j=Math.max(0,Math.floor((y0-aa)*size));j<Math.min(size,Math.ceil((y1+aa)*size));j++)for(let i=Math.max(0,Math.floor((x0-aa)*size));i<Math.min(size,Math.ceil((x1+aa)*size));i++){
   const x=(i+.5)/size,y=(j+.5)/size,[distance,shade]=sample(x,y);
   const alpha=Math.round(clamp(distance/aa+.5,0,1)*255),k=(j*size+i)*4;
   if(alpha===0||alpha<data[k+3])continue;
   const value=Math.round(clamp(shade,0,1)*255);data[k]=data[k+1]=data[k+2]=value;data[k+3]=alpha;
  }
 }
 function stem(a,b,w,shade=.75){
  stamp(Math.min(a[0],b[0])-w,Math.min(a[1],b[1])-w,Math.max(a[0],b[0])+w,Math.max(a[1],b[1])+w,(x,y)=>[w-segmentDistance(x,y,a,b),shade]);
 }
 function leaf(x,y,angle,l,w){
  const dx=Math.cos(angle),dy=Math.sin(angle),tint=.78+random()*.20,phase=random()*6.28;
  const radius=l+w;
  stamp(x-radius,y-radius,x+radius,y+radius,(px,py)=>{
   const u=((px-x)*dx+(py-y)*dy)/l,v=(-(px-x)*dy+(py-y)*dx)/w;
   const edge=kind==='oak'?1+.15*Math.cos(u*12+phase):kind==='fine'?1+.07*Math.sin(u*22):1;
   const shape=Math.abs(u)<1?Math.pow(Math.max(0,1-u*u),.72)*edge:0;
   const d=Math.min((1-Math.abs(u))*l,(shape-Math.abs(v))*w);
   const veins=Math.abs(v)<.055?.92:1;
   const shade=tint*veins*(.91+.09*(1-Math.min(1,Math.abs(v))))+.025*Math.sin(u*18+v*8+phase);
   return [d,shade];
  });
 }
 if(needle){
  const fans=kind==='pine'?7:kind==='scale'?9:8;
  for(let f=0;f<fans;f++){
   const side=f%2?1:-1,y=.09+f*.76/fans+random()*.025,reach=.25+random()*.13,tip=[.5+side*reach,y+.16+random()*.09],a=[.5,y];
   stem(a,tip,.006,.72);
   const count=kind==='scale'?11:kind==='pine'?10:13;
   for(let j=0;j<count;j++){
    const t=(j+.4)/count,x=a[0]+(tip[0]-a[0])*t,z=a[1]+(tip[1]-a[1])*t;
    for(const sign of [-1,1]){
     const angle=Math.atan2(tip[1]-a[1],tip[0]-a[0])+sign*(.48+random()*.62),len=(kind==='pine'?.125:kind==='scale'?.075:.105)*(1-t*.36);
     const end=[x+Math.cos(angle)*len,z+Math.sin(angle)*len];
     stem([x,z],end,kind==='scale'?.0115:.0065+random()*.0025,.76+random()*.21);
    }
   }
  }
  stem([.5,.035],[.52,.90],.007,.72);
  for(let j=0;j<9;j++){const y=.71+j*.025;for(const sign of [-1,1])stem([.51,y],[.51+sign*(.09-j*.005),y+.08],.006,.86+random()*.12);}
 }else{
  const branches=willow?7:fine?7:8;
  stem([.49,.035],[.52,.86],.0055,.70);
  for(let b=0;b<branches;b++){
   const side=b%2?1:-1,y=.09+b*.74/branches+(random()-.5)*.045,a=[.5+(random()-.5)*.025,y];
   const spread=willow?.28:.34;
   const end=[a[0]+side*(spread+random()*.045),Math.min(.91,y+(willow?.22:.15)+random()*.09)];
   stem(a,end,.0035,.70);
   const count=willow?9:fine?8:7;
   for(let j=0;j<count;j++){
    const t=(j+.55)/count,x=a[0]+(end[0]-a[0])*t,z=a[1]+(end[1]-a[1])*t;
    const tangent=Math.atan2(end[1]-a[1],end[0]-a[0]);
    const angle=tangent+(j%2?1:-1)*(.60+random()*.80);
    const length=(willow?.098:fine?.054:.072)*(.72+random()*.55),width=length*(willow?.21:fine?.46:kind==='oak'?.60:.55);
    const cx=x+Math.cos(angle)*length*.78,cy=z+Math.sin(angle)*length*.78;
    stem([x,z],[cx,cy],.0028,.72);leaf(cx,cy,angle,length,width);
   }
  }
  for(let j=0;j<3;j++)leaf(.52+(j-1)*.047,.86+j%2*.06,Math.PI/2+(j-1)*.55,willow?.088:.057,willow?.015:.031);
 }
 // Transparent texels carry a neutral leaf colour so linear filtering
 // does not mix black RGB into a visible cutout edge.
 for(let i=0;i<data.length;i+=4)if(!data[i+3])data[i]=data[i+1]=data[i+2]=218;
 return data;
}
// Three r180 accepts a complete custom DataTexture mip chain (level zero
// included). Filter RGB with alpha weights and preserve cutout coverage.
// Unscaled alpha is used as input for the next level: no cumulative boost.
export const FOLIAGE_ALPHA_TEST=.26;
export function foliageMipmaps(data,size,alphaTest=FOLIAGE_ALPHA_TEST){
 const threshold=Math.ceil(alphaTest*255),coverage=a=>{
  let n=0;for(let i=3;i<a.length;i+=4)if(a[i]>=threshold)n++;return n/(a.length/4);
 };
 const base=coverage(data),mips=[{data,width:size,height:size}];
 let source=data,width=size;
 while(width>1){
  const next=width>>1,raw=new Uint8Array(next*next*4),hist=new Uint32Array(256);
  for(let y=0;y<next;y++)for(let x=0;x<next;x++){
   let alpha=0,r=0,g=0,b=0;
   for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
    const j=((y*2+dy)*width+x*2+dx)*4,a=source[j+3];
    alpha+=a;r+=source[j]*a;g+=source[j+1]*a;b+=source[j+2]*a;
   }
   const i=(y*next+x)*4;
   raw[i]=alpha?Math.round(r/alpha):218;raw[i+1]=alpha?Math.round(g/alpha):218;raw[i+2]=alpha?Math.round(b/alpha):218;
   raw[i+3]=Math.round(alpha/4);hist[raw[i+3]]++;
  }
  // Choose the closest attainable coverage, capped at a moderate boost.
  // At 2x2 and 1x1 keep a nonzero footprint if the original had leaves.
  const desired=base>0?Math.max(1,Math.round(base*next*next)):0;
  let count=0;for(let i=threshold;i<256;i++)count+=hist[i];
  let best=threshold,error=Math.abs(count-desired);
  for(let i=threshold-1;i>=Math.max(1,Math.ceil(threshold/4));i--){
   count+=hist[i];const e=Math.abs(count-desired);
   if(e<error){best=i;error=e;}
  }
  const adjusted=raw.slice(),gain=threshold/best;
  for(let i=3;i<adjusted.length;i+=4)adjusted[i]=Math.min(255,Math.round(raw[i]*gain));
  mips.push({data:adjusted,width:next,height:next});source=raw;width=next;
 }
 return mips;
}
const textures=new WeakMap();
export function foliageTexture(T,config={}){
 let cache=textures.get(T);if(!cache){cache=new Map();textures.set(T,cache);}
 const kind=foliageTextureKind(config);if(cache.has(kind))return cache.get(kind);
 const size=FOLIAGE_TEXTURE_SIZE,tex=new T.DataTexture(foliagePixels(kind,size),size,size,T.RGBAFormat);
 tex.name='Brume foliage '+kind;tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.mipmaps=foliageMipmaps(tex.image.data,size);tex.generateMipmaps=false;tex.needsUpdate=true;cache.set(kind,tex);return tex;
}
export function foliageMaterial(T,config={}){
 const m=new T.MeshStandardMaterial({map:foliageTexture(T,config),vertexColors:true,roughness:1,color:'#ffffff',side:T.DoubleSide,shadowSide:T.DoubleSide,alphaTest:FOLIAGE_ALPHA_TEST,transparent:false,depthWrite:true});
 // Crown normals represent the foliage volume, not a flat quad. Three's
 // double-sided face flip would otherwise reverse them when seen from behind.
 // Keep the normal identical from either face, including for spatial lamps.
 m.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
 #ifdef DOUBLE_SIDED
  normal *= faceDirection;
 #endif
 `);};
 m.customProgramCacheKey=()=> 'brume-foliage-rounded-v1';
 return m;
}
export function foliageAlphaHit(texture,uv,threshold=FOLIAGE_ALPHA_TEST){
 const {data,width,height}=texture.image;if(!uv||!data)return true;
 // Raycast uses the same base alpha texture; no invisible rectangles to select.
 const x=clamp(Math.floor(uv.x*width),0,width-1),y=clamp(Math.floor(uv.y*height),0,height-1);
 return data[(y*width+x)*4+3]>=threshold*255;
}
export function installFoliagePicking(mesh){
 const raycast=mesh.raycast.bind(mesh);
 mesh.raycast=(raycaster,hits)=>{const start=hits.length;raycast(raycaster,hits);for(let i=hits.length-1;i>=start;i--)if(!foliageAlphaHit(mesh.material.map,hits[i].uv,mesh.material.alphaTest))hits.splice(i,1);};
}
// Each original cluster remains the authoritative fitted volume and damage
// anchor. Cards use its local frame and never exceed its unrotated bounds.
// Low detail samples the same deterministic sequence (no crown popping from RNG).
export function foliageCardGeometry(T,clusters,config,quality='high'){
 const pos=[],col=[],uv=[],norm=[],indices=[],lod=[],lowPos=[],base=new T.Color(config.foliageColor),kind=foliageTextureKind(config),needle=['needle','spruce','pine','scale'].includes(kind),drooping=config.resolved==='drooping',low=quality==='low',horizon=quality.startsWith('horizon-'),high=quality==='horizon-high',forest=quality.startsWith('forest-'),stride=high?1:quality==='horizon-mid'?8:quality==='horizon-far'?16:quality==='forest-far'?8:quality==='forest-distant'?12:4;
 // Respect the configured hue, but lift very dark greens just enough for
 // the shadowed canopy. The lighting itself remains controlled by the scene.
 base.lerp(new T.Color('#a2b67a'),.13);
 for(const c of clusters){
  const random=rng(c.seed),co=Math.cos(c.angle),si=Math.sin(c.angle),extent=Math.max(c.rx,c.ry,c.rz);
  const count=Math.round(clamp(22+extent*19,24,MAX_FOLIAGE_CARDS)*(config.resolved==='light'?.78:1));
  const point=q=>{const a=q[0]*c.rx,b=q[2]*c.ry;return [c.x+a*co-b*si,c.z+q[1]*c.rz,c.y+a*si+b*co]};
  for(let i=0;i<count;i++){
   // Each card consumes exactly nine random values, including discarded
   // cards. Skip their expensive vector/trigonometry work, not their RNG.
   if((low&&i%4)||((horizon||forest)&&i%stride)){for(let j=0;j<9;j++)random();continue}
   const az=i*2.39996323+(random()-.5)*config.foliageIrregularity*.8;
   const rad=.86*Math.cbrt(.06+random()*.94),elev=2*((i*.61803398875+random()*.19)%1)-1,h=Math.sqrt(1-elev*elev);
   const center=[rad*h*Math.cos(az),rad*elev,rad*h*Math.sin(az)];
   const angle=needle&&kind!=='scale'?(random()-.5)*2.8:az+(random()-.5)*2.0;
   const lift=kind==='scale'?.55+random()*1.5:needle?-.62+random()*1.18:drooping?-.95-random()*1.9:(random()-.5)*2.6;
   const v=unit([Math.cos(angle),lift,Math.sin(angle)]),across=unit(cross([0,1,0],v)),perp=unit(cross(v,across));
   const roll=needle?(random()-.5)*2.1:random()*Math.PI*2;
   const u=unit(across.map((a,j)=>a*Math.cos(roll)+perp[j]*Math.sin(roll)));
   // Limits are in world units, so a large oak cannot acquire metre-long
   // individual leaves simply because its crown volume is large.
   const physical=a=>Math.hypot(a[0]*c.rx,a[1]*c.rz,a[2]*c.ry);
   const w=(needle?.39:drooping?.31:config.resolved==='light'?.38:.40)*(.74+random()*.58);
   const l=(needle?.52:drooping?.65:config.resolved==='light'?.48:.50)*(.74+random()*.58);
   const hw=Math.min(.43,w/Math.max(.001,physical(u))),hl=Math.min(.53,l/Math.max(.001,physical(v)));
   const tint=c.shade*(.85+random()*.29),offset=pos.length/3,scale=forest?(quality==='forest-far'?1.45:1.65):low||horizon&&!high?1.80:1;
   const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>center.map((a,j)=>a+u[j]*x*hw*scale+v[j]*y*hl*scale));
   // Preserve a planar parallelogram and fitted collision bounds.
   const fit=Math.max(1,...corners.map(q=>Math.max(Math.hypot(q[0],q[2]),Math.abs(q[1]))));
   const lowCorners=horizon&&high?[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>center.map((a,j)=>a+u[j]*x*hw*1.80+v[j]*y*hl*1.80)):corners;
   const lowFit=Math.max(1,...lowCorners.map(q=>Math.max(Math.hypot(q[0],q[2]),Math.abs(q[1]))));
   for(let j=0;j<corners.length;j++){
    const q=corners[j],local=q.map(a=>a/fit),p=point(local);
    pos.push(...p);col.push(base.r*tint,base.g*tint,base.b*tint);
    if(horizon){lod.push(i%4?3:i%8?2:i%16?1:0);lowPos.push(...point(lowCorners[j].map(a=>a/lowFit)));}

    // Up-biased radial normals give the canopy a soft continuous appearance,
    // without altering the true position or making the leaf emissive.
    const x=local[0]*co-local[2]*si,z=local[0]*si+local[2]*co;
    const n=unit([x*.82,Math.max(-.22,local[1]*.65+.72),z*.82]);norm.push(...n);
   }
   uv.push(0,0,1,0,1,1,0,1);indices.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));g.setIndex(indices);if(horizon){g.setAttribute('horizonRank',new T.Float32BufferAttribute(lod,1));g.setAttribute('horizonLowPosition',new T.Float32BufferAttribute(lowPos,3));}g.computeBoundingBox();g.computeBoundingSphere();return g;
}
