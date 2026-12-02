import * as W from './world.mjs';
import * as CT from './creative-tools.mjs';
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
