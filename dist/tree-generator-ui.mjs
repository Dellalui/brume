import {TREE_GENERATOR_PROFILES,normalizeTreeConfig,generateLeaflessTree} from './organic-trees.mjs';
import {treeTypeConfig} from './tree-types.mjs';
import {packTreeGraph} from './unified-trees.mjs';
import {voxelTree,greedyTreeFaces} from './voxel-tree.mjs';
import {foliageClusters,foliageConfig,foliageGeometry} from './tree-foliage.mjs';
import {foliagePixels,foliageTextureKind,FOLIAGE_ALPHA_TEST,FOLIAGE_TEXTURE_SIZE} from './foliage-cards.mjs';
import * as T from './vendor/three.module.min.js';
export function mountTreeGenerator(root,{materials,onSave,onEquip,getSaved=()=>[]}){
 const select=root.querySelector('#treeProfile'),material=root.querySelector('#treeMaterial'),canvas=root.querySelector('#treePreview'),status=root.querySelector('#treeReport');
 const fields=['name','seed','height','radius','branches','reach','depth','spread','roots','budget','lean','curvature','taper','droop','tipStyle','variation','twigDensity','dominance','asymmetry','irregularity','flexibility','rootFlare','foliageStyle','foliageDensity','foliageSize','foliageIrregularity','foliageStart','foliageColor','foliageDetail','foliageShadow'];
 const field=k=>root.querySelector('#tree-'+k),adapt=root.querySelector('#treeAdaptCrowns');
 for(const p of TREE_GENERATOR_PROFILES){const o=document.createElement('option');o.value=p.key;o.textContent=p.name;select.append(o)}
 for(const [id,b] of Object.entries(materials)){if(['water','lava','air'].includes(id)||b.solid===false)continue;const o=document.createElement('option');o.value=id;o.textContent=b.name||id;material.append(o)}
 function config(){return treeTypeConfig({key:select.value,material:material.value,adaptCrowns:adapt.checked,...Object.fromEntries(fields.map(k=>[k,field(k).value]))})}
 const voxelMode=root.querySelector('#treeVoxelPreview');
 let view=0,drag=null,current=null,previewCache=null,voxelCache=null;
 function drawVoxel(c,nodes,ctx){
  const key=JSON.stringify(c);if(voxelCache?.key!==key){const graph=packTreeGraph(nodes),cells=voxelTree(graph,foliageClusters(graph,c,c.seed),{density:c.foliageDensity,seed:c.seed});voxelCache={key,cells,faces:greedyTreeFaces(cells)}}
  const {cells,faces}=voxelCache,co=Math.cos(view+.7),si=Math.sin(view+.7),project=([x,y,z])=>[x*co-y*si,z+(x*si+y*co)*.35];
  const visible=faces.filter(f=>f.axis===2?f.sign>0:f.axis===0?f.sign*si<0:f.sign*co<0),points=faces.flatMap(f=>f.points.map(project)),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(0,...ys),maxY=Math.max(...ys),w=canvas.width,h=canvas.height,s=Math.min((w-40)/Math.max(1,maxX-minX),(h-40)/Math.max(1,maxY-minY));
  const screen=p=>[w/2+(p[0]-(minX+maxX)/2)*s,h-20-(p[1]-minY)*s];
  ctx.fillStyle='#12211d';ctx.fillRect(0,0,w,h);
  const depth=f=>f.points.reduce((n,[x,y,z])=>n+(x*si+y*co)-z*.35,0)/4;
  for(const f of visible.sort((a,b)=>depth(b)-depth(a))){const color=f.m?c.foliageColor:materials[c.material]?.side||'#92724d',rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)),shade=f.axis===2?1.12:f.axis===0?.84:.68;ctx.fillStyle=rgb.every(Number.isFinite)?'rgb('+rgb.map(v=>Math.min(255,Math.round(v*shade))).join(',')+')':color;ctx.beginPath();f.points.forEach((p,i)=>{const q=screen(project(p));i?ctx.lineTo(...q):ctx.moveTo(...q)});ctx.closePath();ctx.fill()}
  status.textContent='Prototype voxel · '+cells.size+' cellules · '+faces.length*2+' triangles fusionnés · géométrie fixe';
 }
 function crownPreview(c,nodes){
  const key=JSON.stringify(c);
  if(previewCache?.key===key)return previewCache;
  const clusters=foliageClusters(packTreeGraph(nodes),c,c.seed);
  if(!clusters.length)return previewCache={key,clusters,positions:[],image:null};
  const geometry=foliageGeometry(T,clusters,c,c.foliageDetail==='low'?'low':'high'),positions=geometry.attributes.position.array.slice();
  geometry.dispose();
  const image=document.createElement('canvas'),size=FOLIAGE_TEXTURE_SIZE;image.width=image.height=size;
  const context=image.getContext('2d'),data=context.createImageData(size,size),pixels=foliagePixels(foliageTextureKind({...c,...foliageConfig(c)}),size);
  const rgb=[1,3,5].map(i=>parseInt(c.foliageColor.slice(i,i+2),16));
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const from=((size-1-y)*size+x)*4,to=(y*size+x)*4;
   for(let k=0;k<3;k++)data.data[to+k]=rgb[k]*pixels[from+k]/255;
   data.data[to+3]=pixels[from+3]>=255*FOLIAGE_ALPHA_TEST?pixels[from+3]:0;
  }
  context.putImageData(data,0,0);
  previewCache={key,clusters,positions,image};return previewCache;
 }
 function draw(){
  const c=config(),nodes=generateLeaflessTree(c),ctx=canvas.getContext('2d');current=c;if(voxelMode?.checked){drawVoxel(c,nodes,ctx);return;}
  const project=n=>{const [x,y,z]=n.pos.map((v,i)=>v+n.offset[i]);return [x*Math.cos(view)-y*Math.sin(view),z+.5+(x*Math.sin(view)+y*Math.cos(view))*.13]};
  const crown=crownPreview(c,nodes),origin=nodes[0].pos.map((v,i)=>v+nodes[0].offset[i]),cards=[];
  const projectCard=(x,z,y)=>project({pos:[x+origin[0],y+origin[1],z-.5],offset:[0,0,0]});
  const points=nodes.map(project);
  for(let i=0;i<crown.positions.length;i+=12){
   const corners=[];let depth=0;
   for(let j=0;j<12;j+=3){const x=crown.positions[i+j],z=crown.positions[i+j+1],y=crown.positions[i+j+2];corners.push(projectCard(x,z,y));depth+=(x*Math.sin(view)+y*Math.cos(view))*.25;}
   points.push(...corners);cards.push({corners,depth});
  }
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),maxY=Math.max(...ys),minY=Math.min(0,...ys),w=canvas.width,h=canvas.height,s=Math.min((w-50)/Math.max(1,maxX-minX),(h-40)/Math.max(1,maxY-minY));
  const screen=([x,y])=>[w/2+(x-(minX+maxX)/2)*s,h-20-(y-minY)*s],p=n=>screen(project(n));
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#12211d';ctx.fillRect(0,0,w,h);ctx.lineCap='round';
  const color=materials[c.material]?.side||materials[c.material]?.top||'#92724d';
  for(const n of nodes){const a=p(n);for(const child of n.children){const b=p(child);ctx.strokeStyle=color;ctx.lineWidth=Math.max(1,(n.radius+child.radius)*s);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()}ctx.fillStyle=color;ctx.beginPath();ctx.arc(...a,Math.max(.6,n.radius*s),0,Math.PI*2);ctx.fill();if(n.root){ctx.strokeStyle=color;ctx.lineWidth=n.radius*2*s;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(a[0],a[1]+s*.5);ctx.stroke()}}
  for(const {corners} of cards.sort((a,b)=>a.depth-b.depth)){
   const [a,b,,d]=corners.map(screen),ux=b[0]-a[0],uy=b[1]-a[1],vx=a[0]-d[0],vy=a[1]-d[1];
   if(Math.abs(ux*vy-uy*vx)<.15)continue;
   ctx.save();ctx.transform(ux,uy,vx,vy,d[0],d[1]);ctx.drawImage(crown.image,0,0,1,1);ctx.restore();
  }
  status.textContent='1 objet · '+nodes.length+' points de croissance · '+crown.clusters.length+' zones de feuillage · '+cards.length+' cartes · graine '+c.seed;
 }
 function load(){const p=TREE_GENERATOR_PROFILES.find(p=>p.key===select.value)||TREE_GENERATOR_PROFILES[0],c=treeTypeConfig(p);material.value=c.material;for(const k of fields)field(k).value=c[k];adapt.checked=c.adaptCrowns;draw()}
 voxelMode?.addEventListener('change',draw);
 select.addEventListener('change',load);material.addEventListener('change',draw);for(const k of fields)field(k).addEventListener('input',draw);adapt.addEventListener('change',draw);
 root.querySelector('#treeRandom').addEventListener('click',()=>{field('seed').value=String(Math.floor(Math.random()*4294967296));draw()});
 const saved=root.querySelector('#treeSaved'),update=root.querySelector('#treeUpdate');function refreshSaved(value=saved.value){saved.replaceChildren();const first=document.createElement('option');first.value='';first.textContent='Choisir un type enregistré';saved.append(first);for(const p of getSaved()){const opt=document.createElement('option');opt.value=p.id;opt.textContent=p.config.name;saved.append(opt)}saved.value=[...saved.options].some(o=>o.value===value)?value:'';update.disabled=!saved.value;}saved.addEventListener('focus',()=>refreshSaved());saved.addEventListener('change',()=>{const p=getSaved().find(p=>p.id===saved.value);update.disabled=!p;if(!p)return;const c=treeTypeConfig(p.config);select.value=c.key;material.value=c.material;for(const k of fields)field(k).value=c[k];adapt.checked=c.adaptCrowns;draw()});root.querySelector('#treeSave').addEventListener('click',()=>{try{refreshSaved(onSave(config()))}catch(e){status.textContent=e.message}});update.addEventListener('click',()=>{if(!saved.value)return;try{refreshSaved(onSave(config(),saved.value))}catch(e){status.textContent=e.message}});root.querySelector('#treeEquip').addEventListener('click',()=>{try{onEquip(config())}catch(e){status.textContent=e.message}});refreshSaved();
 canvas.addEventListener('pointerdown',e=>{drag=e.clientX;canvas.setPointerCapture?.(e.pointerId)});
 canvas.addEventListener('pointermove',e=>{if(drag===null)return;view+=(e.clientX-drag)*.015;drag=e.clientX;draw()});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>drag=null);
 root.querySelector('#treeRotate').addEventListener('click',()=>{view+=Math.PI/4;draw()});
 const list=root.querySelector('#treeCatalogList'),family=root.querySelector('#treeCatalogFamily'),catalog=root.querySelector('#treeCatalog'),custom=root.querySelector('#treeCustom'),ct=root.querySelector('#treeCatalogTab'),ut=root.querySelector('#treeCustomTab');
 function show(customMode){catalog.hidden=customMode;custom.hidden=!customMode;ct.classList.toggle('primary',!customMode);ut.classList.toggle('primary',customMode);if(!customMode)renderCatalog()}
 function renderCatalog(){
  list.replaceChildren();
  const entries=family.value==='saved'?getSaved().map(p=>p.config):TREE_GENERATOR_PROFILES.filter(p=>{const a=normalizeTreeConfig(p).architecture;return family.value==='all'||(family.value==='dead'?['cut','log','dead'].includes(a):family.value==='conifer'?p.material==='pinewood'&&!['cut','log','dead'].includes(a):p.material!=='pinewood'&&!['cut','log','dead'].includes(a))});
  for(const p of entries){const c=treeTypeConfig(p),row=document.createElement('div'),name=document.createElement('strong'),info=document.createElement('small'),equip=document.createElement('button'),edit=document.createElement('button');row.className='tree-catalog-card';name.textContent=c.name;info.textContent=c.architecture==='log'?'Bois au sol':c.height+' unités · '+(foliageConfig(c).resolved==='none'?'sans feuilles':foliageConfig(c).resolved==='conifer'?'conifère':'avec feuillage');equip.textContent=c.architecture==='log'?'Poser':'Planter';equip.addEventListener('click',()=>onEquip(c));edit.textContent='Personnaliser';edit.addEventListener('click',()=>{select.value=c.key;material.value=c.material;for(const k of fields)field(k).value=c[k];adapt.checked=c.adaptCrowns;saved.value='';update.disabled=true;show(true);draw()});row.append(name,info,equip,edit);list.append(row)}
  if(!entries.length)list.textContent='Aucun type personnalisé enregistré.';
 }
 ct.addEventListener('click',()=>show(false));ut.addEventListener('click',()=>{refreshSaved();show(true)});family.addEventListener('change',renderCatalog);
 load();show(false);return {draw,config,refreshSaved};
}
