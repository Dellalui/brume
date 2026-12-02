import * as W from './world.mjs';
import * as CT from './creative-tools.mjs';
import * as C from './construction.mjs';
import {usesBlockTrees} from './voxel-tree.mjs';
import {placeTreeBlocks} from './tree-block-placement.mjs';
import {applyTreePlanting} from './tree-neighbors.mjs';
import {advanceTreeSequence} from './tree-types.mjs';
import {breakNaturalTreeBlock} from './natural-forest.mjs';
import {removeUnsupportedTrees} from './tree-support.mjs';
import {rebuildConnections} from './connected-blocks.mjs';

// Conservative edit for the chart reached by a rendered aperture. Never
// change world.active, use the foreground scene's edit token or assume ids
// are globally unique. The caller owns a campaign-wide undo snapshot.
export function breakPortalTarget(map,aim,seen=new Set()){
 const none={changed:false,removed:[]},locked=id=>map.groups?.some(g=>g.id===id&&g.locked);
 if(!map||aim.map!==map||aim.blocked)return none;
 const p=aim.point||{},id=aim.id||p.objectId||p.placedBlock?.id;
 const columns=new Set(),areas=[],removed=[];
 let changed=false;
 function first(key){key='portal:'+map.id+':'+key;if(seen.has(key))return false;seen.add(key);return true;}
 if(id){
  const o=map.objects.find(o=>o.id===id);if(!o)return none;
  if(o.locked||locked(o.group))return {...none,error:'Cet élément ou son groupe est verrouillé.'};
  if(!first('object:'+id))return none;
  if(o.type==='block')areas.push(W.bounds(o));map.objects=map.objects.filter(t=>t.id!==id);removed.push(id);changed=true;
 }else if(p.naturalTree&&p.block){
  const b=p.block;if(!first('tree:'+b.x+','+b.y+','+b.z))return none;
  const result=breakNaturalTreeBlock(map,p);if(!result)return none;
  columns.add(W.cellKey(result.block.x,result.block.y));changed=true;
 }else if(p.block){
  const b=p.block,base=W.blockBase(map,b.x,b.y,b.z);if(base===null)return none;
  const key=b.x+','+b.y+','+base;if(locked(map.blockGroups?.[key]))return {...none,error:'Ce groupe est verrouillé.'};
  if(!first('block:'+key))return none;changed=W.setBlock(map,b.x,b.y,base,null);
  if(changed){columns.add(W.cellKey(b.x,b.y));if(map.blockGroups)delete map.blockGroups[key];}
 }else if(p.ground){
  const b=CT.targetCell(p);if(!b||!W.activeCell(map,b.x,b.y)||!first('ground:'+b.x+','+b.y+','+b.z))return none;
  changed=CT.excavate(map,b.x,b.y,b.z);if(changed)columns.add(W.cellKey(b.x,b.y));
 }
 if(!changed)return none;
 removed.push(...removeUnsupportedTrees(map,W,{columns,areas}));rebuildConnections(map);
 for(const o of map.objects.filter(W.character)){const z=W.surfaceNear(map,o.x,o.y,o.voxelZ??0);if(z!==undefined)o.voxelZ=z;}
 map.buildRevision=(map.buildRevision||0)+1;
 return {changed:true,removed};
}

// Preview and commit use the same destination chart and transformed aim.
// No temporary assignment to world.active, even for forms or tree plans.
export function planPortalPlacement(map,aim,item,world,id=()=>crypto.randomUUID()){
 const empty={parts:[],error:'Aucune surface constructible dans la portée.'},p=aim?.point;
 if(!map||aim.map!==map||aim.blocked||!p||![p.x,p.y,p.z].every(Number.isFinite)||!W.activeCell(map,p.x,p.y))return empty;
 if(!['block','door','object','treeType','schema'].includes(item?.kind))return {...empty,error:'Outil non pris en charge à distance.'};
 const point={...p,formMap:map,treeMap:map,aimDirection:aim.direction};
 const parts=C.placement(item,point,world,id);
 return {parts,error:C.placementError(map,parts),point};
}
export function portalPlacementBounds(map,parts){
 if(!parts?.length)return null;
 const boxes=parts.map(o=>({b:W.bounds(o),z:W.elevation(o,map),h:o.height||1}));
 const x=Math.min(...boxes.map(v=>v.b.x)),y=Math.min(...boxes.map(v=>v.b.y)),z=Math.min(...boxes.map(v=>v.z));
 return {x,y,z,w:Math.max(...boxes.map(v=>v.b.x+v.b.w))-x,d:Math.max(...boxes.map(v=>v.b.y+v.b.h))-y,h:Math.max(...boxes.map(v=>v.z+v.h))-z};
}
export function placePortalTarget(map,aim,item,world,seen=new Set(),id=()=>crypto.randomUUID()){
 const none={changed:false,removed:[]};
 const {parts,error,point}=planPortalPlacement(map,aim,item,world,id);
 if(error)return {...none,error};
 const key='portal:'+map.id+':place:'+parts.map(o=>[o.type,o.x,o.y,o.baseZ??o.voxelZ,o.facing].join(',')).join(';');
 if(seen.has(key))return none;
 if(item.kind==='schema'){
  const schema=world.schematics?.find(s=>s.id===item.id),group=id();
  if(!schema)return none;
  map.groups.push({id:group,name:schema.name,color:'#93b7a0',visible:true,locked:false,kind:'schematic',schemaId:schema.id});
  for(const o of parts)o.group=group;
 }
 if(item.kind==='treeType'&&usesBlockTrees(map)){
  if(!placeTreeBlocks(map,parts[0],{partial:true}))return {...none,error:'Aucun bloc disponible pour cet arbre.'};
 }else{
  if(item.kind==='treeType')applyTreePlanting(map,parts);
  map.objects.push(...parts);
 }
 if(item.kind==='treeType')advanceTreeSequence(world);
 seen.add(key);rebuildConnections(map);map.buildRevision=(map.buildRevision||0)+1;
 for(const o of map.objects.filter(W.character)){const z=W.surfaceNear(map,o.x,o.y,o.voxelZ??0);if(z!==undefined)o.voxelZ=z;}
 return {changed:true,removed:[],parts,point};
}
export function portalBrushBounds(map,aim,item,remove){
 const p=aim?.point;
 if(!map||aim.map!==map||aim.blocked||!p||![p.x,p.y,p.z].every(Number.isFinite)||!W.activeCell(map,p.x,p.y))return null;
 const box=CT.brushBox(p,item,remove);if(box&&item.operation==='terrain'){box.h=1;box.z=Math.floor(p.z)-(remove?1:0);}
 return box;
}
export function paintPortalTarget(map,aim,item,remove,seen=new Set()){
 const none={changed:false,removed:[]},box=portalBrushBounds(map,aim,item,remove);
 if(!box||item.kind!=='brush')return none;
 const key='portal:'+map.id+':brush:'+JSON.stringify([box,remove]);if(seen.has(key))return none;
 const plan=CT.planEdit(map,box,item,remove),changed=CT.applyEdit(map,plan);seen.add(key);
 if(!changed)return none;
 const columns=new Set(plan.voxels.map(p=>W.cellKey(p.x,p.y))),removed=[...plan.removeIds,...removeUnsupportedTrees(map,W,{columns,areas:[{x:box.x,y:box.y,w:box.w,h:box.d}]})];
 rebuildConnections(map);map.buildRevision=(map.buildRevision||0)+1;
 for(const o of map.objects.filter(W.character)){const z=W.surfaceNear(map,o.x,o.y,o.voxelZ??0);if(z!==undefined)o.voxelZ=z;}
 return {changed:true,removed};
}
