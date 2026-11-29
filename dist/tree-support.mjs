// Standing procedural trees require a real contact below the foot of their
// trunk. Crown bounds and the distant ends of surface roots do not count
// as support. This is a construction rule, not a physics simulation.
import {validTreeGraph} from './unified-trees.mjs';
import {nearbyBlocks,containsBlock} from './placed-geometry.mjs';
import {hasBlockForm,shapeIntervals} from './block-forms.mjs';
const GAP=.045;
export const needsTreeSupport=o=>o?.type==='tree'&&Number.isFinite(o.baseZ)&&validTreeGraph(o.treeGraph)&&o.treeGraph[0][5]!=='broken';
function foot(o,W){
 const c=W.center(o),n=o.treeGraph[0],a=o.facing||0,co=Math.cos(a),si=Math.sin(a);
 return {x:c.x+n[0]*co-n[1]*si,y:c.y+n[0]*si+n[1]*co,r:Math.max(.035,Math.min(.55,n[3]*1.22))};
}
function solidBelow(map,x,y,z,W,extra){
 if(!W.activeCell(map,x,y))return false;
 // The probe is just below the visible trunk's lower cap. Half voxels,
 // negative ground levels and actual tops of shaped blocks all count.
 if(z-GAP<W.groundAt(map,x,y)&&W.groundAt(map,x,y)>W.minBlockHeight(map))return true;
 if(W.BLOCKS[W.blockAt(map,x,y,z-GAP)]?.solid)return true;
 const candidates=extra?.length?[...nearbyBlocks(map,x,y),...extra]:nearbyBlocks(map,x,y);
 for(const o of candidates){
  if(o.type!=='block'||o.blocking===false||!W.BLOCKS[o.material||'stone']?.solid)continue;
  const base=W.elevation(o,map);
  const intervals=hasBlockForm(o)?shapeIntervals(o,x,y,base):containsBlock(o,x,y)?[[base,base+(o.height||1)]]:[];
  if(intervals.some(([lo,hi])=>lo<z-.001&&hi>=z-GAP))return true;
 }
 return false;
}
export function treeFootSupported(map,o,W,extra=[]){
 if(!needsTreeSupport(o))return true;
 const p=foot(o,W),z=W.elevation(o,map);
 if(!Number.isFinite(z)||!W.activeCell(map,p.x,p.y))return false;
 if(solidBelow(map,p.x,p.y,z,W,extra))return true;
 // Allow a trunk resting on an edge if at least half of its footprint
 // actually touches solid material. One stray root is not enough.
 let supported=0;
 for(let i=0;i<8;i++){const a=i*Math.PI/4;if(solidBelow(map,p.x+Math.cos(a)*p.r*.7,p.y+Math.sin(a)*p.r*.7,z,W,extra))supported++}
 return supported>=4;
}
function affected(p,columns,areas){
 if(columns==null&&areas==null)return true;
 for(let x=Math.floor(p.x-p.r);x<=Math.floor(p.x+p.r);x++)for(let y=Math.floor(p.y-p.r);y<=Math.floor(p.y+p.r);y++)if(columns?.has(x+','+y))return true;
 return !!areas?.some(b=>p.x+p.r>=b.x&&p.x-p.r<=b.x+b.w&&p.y+p.r>=b.y&&p.y-p.r<=b.y+b.h);
}
// Run only at edit boundaries. For impacts and individual block removals,
// the changed columns/removed block footprints restrict support checks.
export function removeUnsupportedTrees(map,W,{columns=null,areas=null}={}){
 if(columns!=null&&!columns.size&&!areas?.length)return [];
 if(areas!=null&&!areas.length&&!columns?.size)return [];
 const locks=new Set((map.groups||[]).filter(g=>g.locked||g.protected).map(g=>g.id)),removed=[];
 for(const o of map.objects||[]){
  // Full graph validation belongs only to potentially affected trees.
  if(o.type!=='tree'||!Number.isFinite(o.baseZ)||!Array.isArray(o.treeGraph?.[0])||o.treeGraph[0][5]==='broken'||o.locked||o.protected||locks.has(o.group) )continue;
  const p=foot(o,W);if(![p.x,p.y,p.r].every(Number.isFinite)||!affected(p,columns,areas)||!needsTreeSupport(o))continue;
  if(!treeFootSupported(map,o,W))removed.push(o.id);
 }
 if(removed.length){const ids=new Set(removed);map.objects=map.objects.filter(o=>!ids.has(o.id))}
 return removed;
}
