import * as T from './vendor/three.module.min.js';
import {BIOMES} from './terrain-biomes.mjs';
import {hashSeed} from './terrain-generator.mjs';
const GRID=6;
function hash(x,y,seed,salt=0){let h=Math.imul(x^seed,0x45d9f3b)^Math.imul(y+salt,0x119de1f3);h=Math.imul(h^(h>>>16),0x45d9f3b);return (h^(h>>>16))>>>0}
// Fixed world-space sites. Exact terrain and coarse LOD share the same
// candidate coordinates; use the displayed ground height to avoid floating
// vegetation over a coarse voxel. No objects or voxel columns are saved.
export function biomeVegetationSites(map,rects,origin,radius=320,maxSites=3000){
 const g=map.terrainGenerator;if(g?.version!==5||!(g.vegetation>0))return [];
 const seed=hashSeed(g.seed),sites=[],density=g.vegetation/100;
 const x0=origin.x-radius,x1=origin.x+radius,y0=origin.y-radius,y1=origin.y+radius;
 const occupied=new Set();
 for(const o of map.objects||[]){
  if(!['block','tree','build_door','stairs','wall'].includes(o.type))continue;
  const a=Math.max(x0,o.x),b=Math.min(x1,o.x+(o.w||1)),c=Math.max(y0,o.y),d=Math.min(y1,o.y+(o.d||1));if(b<=a||d<=c)continue;
  for(let j=Math.floor(c/GRID);j<=Math.floor(d/GRID);j++)for(let i=Math.floor(a/GRID);i<=Math.floor(b/GRID);i++)occupied.add(i+','+j);
 }
 for(const r of rects){
  const biome=BIOMES[r.biome];if(!biome?.density||Number.isFinite(r.water)||r.x>=x1||r.x+r.w<=x0||r.y>=y1||r.y+r.d<=y0)continue;
  for(let j=Math.floor(Math.max(y0,r.y)/GRID);j<=Math.floor(Math.min(y1,r.y+r.d-.001)/GRID);j++)for(let i=Math.floor(Math.max(x0,r.x)/GRID);i<=Math.floor(Math.min(x1,r.x+r.w-.001)/GRID);i++){
   const x=i*GRID+hash(i,j,seed,17)%GRID+.5,y=j*GRID+hash(i,j,seed,39)%GRID+.5;
   if(x<r.x||x>=r.x+r.w||y<r.y||y>=r.y+r.d||Math.hypot(x-origin.x,y-origin.y)>radius)continue;
   if(occupied.has(i+','+j)||hash(i,j,seed,73)/4294967296>=biome.density*density)continue;
   const k=Math.floor(x)+','+Math.floor(y);if(map.ground?.[k]!==undefined||map.floor?.[k]||map.blocks?.[k])continue;
   const size=.78+.55*(hash(i,j,seed,109)/4294967296);
   sites.push({x,y,z:r.height,kind:biome.vegetation,size,angle:hash(i,j,seed,127)/4294967296*Math.PI*2});
  }
 }
 if(sites.length>maxSites){sites.sort((a,b)=>Math.hypot(a.x-origin.x,a.y-origin.y)-Math.hypot(b.x-origin.x,b.y-origin.y));sites.length=maxSites;}
 return sites;
}
export function createBiomeVegetation(parent,setupMaterial=null){
 let meshes=[],key=null,previousMap=null,count=0;
 const geometries={wood:new T.CylinderGeometry(.36,.5,1,5),crown:new T.IcosahedronGeometry(.5,0),cone:new T.ConeGeometry(.5,1,6),box:new T.BoxGeometry(1,1,1)};
 const material=new T.MeshStandardMaterial({roughness:1,color:0xffffff});setupMaterial?.(material);
 function clear(){for(const mesh of meshes){parent.remove(mesh);mesh.dispose()}meshes=[];key=null;previousMap=null;count=0}
 function rebuild(map,rects,origin,radius,maxSites,signature,casts=false){
  if(signature===key&&previousMap===map)return false;clear();key=signature;previousMap=map;
  const sites=biomeVegetationSites(map,rects,origin,radius,maxSites);count=sites.length;
  const bins=new Map(),dummy=new T.Object3D(),colors=new Map();
  function shape(s,kind,x,y,z,w,h,d,color){
   if(!bins.has(kind))bins.set(kind,[]);
   const c=Math.cos(s.angle),si=Math.sin(s.angle);
   bins.get(kind).push({x:s.x+x*c-y*si,y:s.y+x*si+y*c,z:s.z+z,w:w*s.size,h:h*s.size,d:d*s.size,color,angle:s.angle});
  }
  for(const s of sites){
   const k=s.size;
   if(s.kind==='conifer'){
    shape(s,'wood',0,0,1.8*k,.30,3.6,.30,'#785a3d');
    shape(s,'cone',0,0,3.2*k,3.3,3.6,3.3,'#315f49');shape(s,'cone',0,0,4.8*k,2.4,3.4,2.4,'#477653');
   }else if(['deciduous','tropical','savanna'].includes(s.kind)){
    const tropical=s.kind==='tropical',savanna=s.kind==='savanna',h=tropical?5.5:savanna?3.5:3.8;
    shape(s,'wood',0,0,h*.5*k,tropical?.42:.34,h,tropical?.42:.34,'#73563d');
    const color=tropical?'#398047':savanna?'#849342':'#547b43',spread=tropical?4.6:savanna?4.0:3.6;
    shape(s,'crown',0,0,h*k,spread,savanna?1.5:2.8,spread,color);
    if(!savanna)shape(s,'crown',.85*k,-.45*k,(h+.7)*k,spread*.65,2.1,spread*.68,tropical?'#50994c':'#719251');
   }else if(s.kind==='cactus'){
    shape(s,'box',0,0,1.0*k,.42,2,.42,'#6a9251');shape(s,'box',.4*k,0,1.05*k,.36,.30,.32,'#759b58');shape(s,'box',.58*k,0,1.36*k,.32,.88,.32,'#759b58');
   }else if(s.kind==='reeds'){
    for(let i=-1;i<=1;i++)shape(s,'wood',i*.23*k,0,.48*k,.08,.95,.08,'#809454');
   }else shape(s,'crown',0,0,.30*k,1.25,.65,1.0,'#83965b');
  }
  for(const [kind,list]of bins){
   const mesh=new T.InstancedMesh(geometries[kind],material,list.length);mesh.position.set(origin.x,0,origin.y);mesh.receiveShadow=true;mesh.castShadow=casts;mesh.userData.biomeVegetation=true;mesh.raycast=()=>{};
   for(let i=0;i<list.length;i++){const s=list[i];dummy.position.set(s.x-origin.x,s.z,s.y-origin.y);dummy.scale.set(s.w,s.h,s.d);dummy.rotation.set(0,s.angle,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);if(!colors.has(s.color))colors.set(s.color,new T.Color(s.color));mesh.setColorAt(i,colors.get(s.color))}
   mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere();parent.add(mesh);meshes.push(mesh);
  }
  return true;
 }
 return {rebuild,clear,stats:()=>count,dispose(){clear();for(const g of Object.values(geometries))g.dispose();material.dispose()}};
}
