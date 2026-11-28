// Graph-compatible cutout foliage. Concept: EZ-Tree's crossed leaf billboards,
// with independent Brume placement, atlas generation and material integration.
// https://github.com/dgreenheck/ez-tree (MIT). No upstream source/assets bundled.
const rng=seed=>{let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)};
const needleKeys=new Set(['pine','scots-pine','fir','spruce','larch','cedar','cypress']);
export function foliageTextureKind(config={}){
 if(config.resolved==='conifer'||config.foliageStyle==='conifer'||needleKeys.has(config.key))return 'needle';
 if(config.resolved==='drooping'||config.foliageStyle==='drooping'||config.key==='willow')return 'willow';
 if(['birch','fork','poplar','olive','young','ash-tree'].includes(config.key))return 'fine';
 return config.key==='oak'?'oak':'broad';
}
function segmentDistance(x,y,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1),0,1);
 return Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t);
}
// Original procedural sprites: a twig carrying foliage, not an opaque polygon.
// RGBA is generated offline in memory, bottom row first (DataTexture.flipY=false).
export function foliagePixels(kind,size=128){
 const data=new Uint8Array(size*size*4),needle=kind==='needle',willow=kind==='willow',fine=kind==='fine';
 const leaves=[],lines=[{a:[.5,.04],b:[.5,.93],w:needle?.014:.011}];
 if(needle){
  for(let i=0;i<12;i++)for(const sign of [-1,1]){
   const y=.15+i*.061,len=.40*(1-i*.047);
   lines.push({a:[.5,y],b:[.5+sign*len,y+.13-i*.003],w:.0145-i*.00038});
  }
  lines.push({a:[.5,.83],b:[.5,.98],w:.011});
 }else{
  const count=willow?7:fine?6:4;
  for(let i=0;i<count;i++)for(const sign of [-1,1]){
   const y=.17+i*.68/count,len=(willow?.32:fine?.23:.32)*(1-i*.085),width=(willow?.035:fine?.063:.105)*(1-i*.065);
   const a=[.5,y],dx=sign*(willow?.58:.83),dy=willow?.815:.56;
   const b=[a[0]+dx*len,a[1]+dy*len];
   leaves.push({x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,dx,dy,l:len*.54,w:width,phase:i+sign});
   lines.push({a,b,w:.005});
  }
  leaves.push({x:.5,y:.84,dx:0,dy:1,l:.13,w:willow?.028:.069,phase:0});
 }
 const aa=1.1/size;
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const x=(i+.5)/size,y=(j+.5)/size;let alpha=0,shade=.76;
  for(const line of lines){
   const a=clamp((line.w-segmentDistance(x,y,line.a,line.b))/aa+.5,0,1);
   if(a>alpha){alpha=a;shade=needle?.72:.60;}
  }
  for(const leaf of leaves){
   const px=x-leaf.x,py=y-leaf.y,u=px*leaf.dx+py*leaf.dy,v=-px*leaf.dy+py*leaf.dx;
   const w=leaf.w*(kind==='oak'?1+.14*Math.cos(u/leaf.l*12):1);
   const d=(1-Math.hypot(u/leaf.l,v/w))*Math.min(w,leaf.l);
   const a=clamp(d/aa+.5,0,1);
   if(a>=alpha&&a>0){alpha=a;shade=.77+.20*(1-clamp(Math.abs(v)/w,0,1))+.025*Math.sin(i*.71+j*.49+leaf.phase);if(Math.abs(v)<.004)shade*=.86;}
  }
  const k=(j*size+i)*4,value=Math.round(clamp(shade,0,1)*255);
  data[k]=data[k+1]=data[k+2]=value;data[k+3]=Math.round(alpha*255);
 }
 return data;
}
const textures=new WeakMap();
export function foliageTexture(T,config={}){
 let cache=textures.get(T);if(!cache){cache=new Map();textures.set(T,cache);}
 const kind=foliageTextureKind(config);if(cache.has(kind))return cache.get(kind);
 const size=128,tex=new T.DataTexture(foliagePixels(kind,size),size,size,T.RGBAFormat);
 tex.name='Brume foliage '+kind;tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;cache.set(kind,tex);return tex;
}
export const FOLIAGE_ALPHA_TEST=.34;
export function foliageMaterial(T,config={}){
 return new T.MeshStandardMaterial({map:foliageTexture(T,config),vertexColors:true,roughness:.96,color:'#ffffff',side:T.DoubleSide,alphaTest:FOLIAGE_ALPHA_TEST,transparent:false,depthWrite:true});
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
 const pos=[],col=[],uv=[],indices=[],base=new T.Color(config.foliageColor),needle=foliageTextureKind(config)==='needle',drooping=config.resolved==='drooping',low=quality==='low';
 for(const c of clusters){
  const random=rng(c.seed),co=Math.cos(c.angle),si=Math.sin(c.angle);
  const count=needle?14:config.resolved==='light'?10:14;
  const point=q=>{const a=q[0]*c.rx,b=q[2]*c.ry;return [c.x+a*co-b*si,c.z+q[1]*c.rz,c.y+a*si+b*co]};
  for(let i=0;i<count;i++){
   const az=random()*Math.PI*2,rad=.32*Math.cbrt(random()),elev=random()*2-1,h=Math.sqrt(1-elev*elev);
   const center=[rad*h*Math.cos(az),rad*elev,rad*h*Math.sin(az)];
   const angle=needle?(random()-.5)*1.5:random()*Math.PI*2;
   const lift=needle?-.16+random()*.48:drooping?-.82+random()*.52:(random()-.5)*1.5;
   const v=unit([Math.cos(angle),lift,Math.sin(angle)]);
   const across=unit(cross([0,1,0],v)),perp=unit(cross(v,across));
   const roll=needle?(random()-.5)*.9:random()*Math.PI*2;
   const u=unit(across.map((a,j)=>a*Math.cos(roll)+perp[j]*Math.sin(roll)));
   const u2=unit(cross(v,u));
   const hw=.35+random()*.09,hl=.43+random()*.09;
   const tint=c.shade*(.88+random()*.22);
   if(low&&i%2)continue;
   const add=axis=>{
    const offset=pos.length/3,scale=low?1.08:1;
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     const p=point(center.map((a,j)=>clamp(a+axis[j]*x*hw*scale+v[j]*y*hl*scale,-1,1)));
     pos.push(...p);col.push(base.r*tint,base.g*tint,base.b*tint);
    }
    uv.push(0,0,1,0,1,1,0,1);indices.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
   };
   add(u);if(!low)add(u2);
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
}
