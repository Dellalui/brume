import * as W from './world.mjs';
import {treeFoliage} from './tree-foliage.mjs';
import {treeWorldBlocks,naturalBlockTreeWorldBlocks} from './voxel-tree.mjs';
// Never overwrite construction or excavate terrain during automatic growth.
export function treeBlockPlan(map,tree,{partial=false,scale=1,gridAligned=false,onPlan=null}={}){
 const p=W.center(tree),blocks=(gridAligned?naturalBlockTreeWorldBlocks:treeWorldBlocks)(tree.treeGraph,treeFoliage(tree),{...tree.treeConfig,material:tree.material},tree.treeVariantSeed??tree.treeConfig?.seed??0,{x:p.x,y:p.y,z:W.elevation(tree,map),angle:tree.facing||0,scale});
 const minX=Math.min(Infinity,...blocks.map(b=>b.x)),maxX=Math.max(-Infinity,...blocks.map(b=>b.x+1)),minY=Math.min(Infinity,...blocks.map(b=>b.y)),maxY=Math.max(-Infinity,...blocks.map(b=>b.y+1));
 const obstacles=map.objects.filter(o=>o.blocking!==false||W.character(o)).map(o=>({a:W.bounds(o),z:W.elevation(o,map),height:o.height||1})).filter(({a})=>a.x<maxX&&a.x+a.w>minX&&a.y<maxY&&a.y+a.h>minY);
 const valid=b=>W.activeCell(map,b.x,b.y)&&b.z>=W.groundAt(map,b.x,b.y)&&b.z+b.height<=W.maxBlockHeight(map)&&W.BLOCKS[b.material]&&[b.z,b.z+.5].slice(0,b.height===1?2:1).every(z=>W.blockBase(map,b.x,b.y,z)===null)&&!obstacles.some(({a,z,height})=>b.x<a.x+a.w&&b.x+1>a.x&&b.y<a.y+a.h&&b.y+1>a.y&&b.z<z+height&&b.z+b.height>z);
 const safe=blocks.filter(valid);onPlan?.({blocks,safe});return partial?safe:safe.length===blocks.length?safe:[];
}
export function placeTreeBlocks(map,tree,options){
 const blocks=treeBlockPlan(map,tree,options);let count=0;
 for(const b of blocks)if(W.setBlock(map,b.x,b.y,b.z,b.material,b.height)){count++;options?.onPlaced?.(b);}
 return count;
}
