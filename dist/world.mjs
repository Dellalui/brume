import {activeRiftProtection,shieldAllowsActor,shieldContains} from './rift-shield.mjs';
import {minBlockHeight,maxBlockHeight} from './vertical-limits.mjs';
import {portalLanding,applyPortalLanding,clearPortalLink,normalizePortalConfig} from './portals.mjs';
import {DEFAULT_PLAYER_VIEW_DISTANCE} from './render-detail.mjs';
export {minBlockHeight,maxBlockHeight,minFlyHeight,maxFlyHeight,hasTallTerrain} from './vertical-limits.mjs';
import {treeBlocksVoxel} from './tree-construction-collision.mjs';
import {doorwayOccupied} from './door-interaction.mjs';
import {lightCandidates} from './light-index.mjs';
import {beamFactor,lightKind} from './carried-light.mjs';
import {ASSETS} from './asset-catalog.mjs';
import {blockLightSources,lightSpace,exposedLightPosition} from './block-tools.mjs';
import * as V from './blocks.mjs';
import {hasBlockForm,shapeGridBlocked,shapeGridStepBlocked,shapeRayEntry} from './block-forms.mjs';
import {activeCell,chunkMembership,isInfiniteMap,INFINITE_MAP_SIZE} from './chunk-index.mjs';
import {hasGeneratedTerrain,normalizeGeneration} from './terrain-generator.mjs';
export {activeCell,isInfiniteMap,INFINITE_MAP_SIZE} from './chunk-index.mjs';
export {BLOCKS,BLOCK_CATEGORIES,MAX_BLOCK_HEIGHT,MIN_BLOCK_HEIGHT,groundAt,digGround,blockSize,blockBase,prepareBlocks,blockAt,setBlock,blockHeight,surfaceNear,surfaces,clearBody} from './blocks.mjs';
export const TAU=Math.PI*2,CHUNK=16;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const mod=(v,m)=>((v%m)+m)%m;
export const cellKey=(x,y)=>`${Math.floor(x)},${Math.floor(y)}`;
// Fog of war as a Set, rebuilt only when map.fog changes. Editors replace the
// array on every edit (map.fog=[...]); the length check also catches an
// in-place push or splice. Same answers as map.fog.includes(key), in O(1).
const fogIndexes=new WeakMap(),NO_FOG=new Set();let fogBuilds=0;
function fogEntry(map){const fog=map?.fog;if(!fog?.length)return null;let e=fogIndexes.get(fog);if(!e||e.length!==fog.length){e={length:fog.length,set:new Set(fog),revision:++fogBuilds};fogIndexes.set(fog,e)}return e}
export function fogCells(map){return fogEntry(map)?.set||NO_FOG}
// A cheap cache key for the current fog (0 when there is none); replaces
// JSON.stringify(map.fog), which serialized every fogged cell on each frame.
export function fogRevision(map){return fogEntry(map)?.revision||0}
export const fogged=(map,x,y)=>fogCells(map).has(cellKey(x,y));
export const isSegment=o=>o.type==='wall'||o.type==='door';
export const character=o=>['hero','enemy','npc'].includes(o.type);
export function footprint(o){let w=o.w||1,d=o.d||1,cx=o.x+w/2,cy=o.y+d/2,a=character(o)?0:o.facing||0,c=Math.cos(a),s=Math.sin(a);return[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([x,y])=>({x:cx+x*c-y*s,y:cy+x*s+y*c}))}
export function bounds(o){if(isSegment(o))return{x:Math.min(o.x,o.x2)-.06,y:Math.min(o.y,o.y2)-.06,w:Math.abs(o.x2-o.x)+.12,h:Math.abs(o.y2-o.y)+.12};let ps=footprint(o),xs=ps.map(p=>p.x),ys=ps.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys);return{x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y}}
export const center=o=>isSegment(o)?{x:(o.x+o.x2)/2,y:(o.y+o.y2)/2}:{x:o.x+(o.w||1)/2,y:o.y+(o.d||1)/2};
export function allChunks(w,h){let a=[];for(let y=0;y<Math.ceil(h/CHUNK);y++)for(let x=0;x<Math.ceil(w/CHUNK);x++)a.push(`${x},${y}`);return a}
export function project(x,y,z,v){let dx=x-v.cx,dy=y-v.cy,c=Math.cos(v.angle),s=Math.sin(v.angle),u=dx*c-dy*s,t=dx*s+dy*c;return{x:v.ox+(u-t)*v.scale,y:v.oy+(u+t)*v.scale*v.tilt-z*v.scale}}
export function unproject(x,y,v){let a=(x-v.ox)/v.scale,b=(y-v.oy)/(v.scale*v.tilt),u=(a+b)/2,t=(b-a)/2,c=Math.cos(v.angle),s=Math.sin(v.angle);return{x:u*c+t*s+v.cx,y:-u*s+t*c+v.cy}}
export function depth(o,v){let p=center(o),c=Math.cos(v.angle),s=Math.sin(v.angle);return(p.x-v.cx)*(c+s)+(p.y-v.cy)*(c-s)}
export function bearing(dx,dy){return mod(Math.atan2(dx,-dy),TAU)}
export function frameIndex(o,angle){let count=o.frameCount||1;return count===1?0:mod(Math.round(mod((o.facing||0)+angle,TAU)/TAU*count),count)}
export function imageId(o,angle){return o.frames?.[frameIndex(o,angle)]||o.imageId||null}
export function validFrameCount(n){return Number.isSafeInteger(n)&&n>=1&&n<=4096}
function cross(a,b,c){return(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)}
export function segmentHit(a,b,c,d){let r={x:b.x-a.x,y:b.y-a.y},s={x:d.x-c.x,y:d.y-c.y},den=r.x*s.y-r.y*s.x;if(Math.abs(den)<1e-9){if(Math.abs(cross(a,b,c))>1e-8)return null;let len=r.x*r.x+r.y*r.y;if(!len)return null;let t1=((c.x-a.x)*r.x+(c.y-a.y)*r.y)/len,t2=((d.x-a.x)*r.x+(d.y-a.y)*r.y)/len,lo=Math.max(0,Math.min(t1,t2)),hi=Math.min(1,Math.max(t1,t2));return lo<=hi?lo:null}let q={x:c.x-a.x,y:c.y-a.y},t=(q.x*s.y-q.y*s.x)/den,u=(q.x*r.y-q.y*r.x)/den;return t>=-1e-8&&t<=1+1e-8&&u>=-1e-8&&u<=1+1e-8?clamp(t,0,1):null}
function pointDistance(p,a,b){let dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=l?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/l,0,1):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)}
function segmentDistance(a,b,c,d){if(segmentHit(a,b,c,d)!==null)return 0;return Math.min(pointDistance(a,c,d),pointDistance(b,c,d),pointDistance(c,a,b),pointDistance(d,a,b))}
export function collisionBounds(o){if(o.type!=='tree')return bounds(o);let p=center(o),r=o.trunkRadius??.13;return{x:p.x-r,y:p.y-r,w:r*2,h:r*2}}
// The planting anchor is distinct from the model extent. Horizontal
// cut logs retain their full footprint; only standing trees overhang.
export const isUprightTree=o=>o?.type==='tree'&&Array.isArray(o.treeGraph)&&o.treeGraph.length>=2&&o.treeGraph[0]?.[5]!=='broken';
export function plantingFootprint(o){
 if(!isUprightTree(o))return footprint(o);
 const p=center(o),r=Math.max(.065,Math.min(.55,o.trunkRadius||.13));
 return Array.from({length:12},(_,i)=>({x:p.x+Math.cos(i*TAU/12)*r,y:p.y+Math.sin(i*TAU/12)*r}));
}
export function screenStep(dx,dy,angle,tilt=.5){let best=null,score=-Infinity;for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++){if(!x&&!y)continue;let c=Math.cos(angle),s=Math.sin(angle),u=x*c-y*s,v=x*s+y*c,sx=u-v,sy=(u+v)*tilt,dot=(sx*dx+sy*dy)/(Math.hypot(sx,sy)*Math.hypot(dx,dy));if(dot>score){score=dot;best={x,y}}}return best}
export const isDoor=o=>o?.type==='door'||o?.type==='build_door';
export function canCloseDoor(map,door){return !doorwayOccupied(map,door,{character,levelOf,elevation,center,actorCells})}
function boxSegments(o){if(o.type!=='tree'){let ps=footprint(o);return ps.map((p,i)=>[p,ps[(i+1)%4]])}let b=collisionBounds(o),a={x:b.x,y:b.y},c={x:b.x+b.w,y:b.y},d={x:b.x+b.w,y:b.y+b.h},e={x:b.x,y:b.y+b.h};return[[a,c],[c,d],[d,e],[e,a]]}
function containsPoint(p,o){let ps=boxSegments(o).map(s=>s[0]),sign=0;for(let i=0;i<4;i++){let n=cross(ps[i],ps[(i+1)%4],p);if(Math.abs(n)<1e-9)continue;let s=Math.sign(n);if(sign&&s!==sign)return false;sign=s}return true}
export function obstacles(map,kind='blocking',level=map.editLevel||0){return map.objects.filter(o=>levelOf(o)===level&&(o[kind]||kind==='blocking'&&character(o)&&o.occupancy)&&!((o.type==='door'||o.type==='build_door')&&o.open)).flatMap(o=>kind==='blocking'&&character(o)&&o.occupancy?actorVolumes(o,map):[o])}
const obstacleIndices=new WeakMap();
function nearObstacles(objects,a,b,padding=0){if(objects.length<12)return objects;let index=obstacleIndices.get(objects);if(!index){index=new Map();for(let o of objects){let r=collisionBounds(o);for(let x=Math.floor(r.x/4);x<=Math.floor((r.x+r.w)/4);x++)for(let y=Math.floor(r.y/4);y<=Math.floor((r.y+r.h)/4);y++){let k=x+','+y;if(!index.has(k))index.set(k,[]);index.get(k).push(o)}}obstacleIndices.set(objects,index)}let candidates=new Set();for(let x=Math.floor((Math.min(a.x,b.x)-padding)/4);x<=Math.floor((Math.max(a.x,b.x)+padding)/4);x++)for(let y=Math.floor((Math.min(a.y,b.y)-padding)/4);y<=Math.floor((Math.max(a.y,b.y)+padding)/4);y++)for(let o of index.get(x+','+y)||[])candidates.add(o);return candidates}
export function rayHit(a,b,objects,ignore){let nearest=null;for(let o of nearObstacles(objects,a,b)){if(o.id===ignore)continue;let bo=collisionBounds(o);if(Math.max(a.x,b.x)<bo.x||Math.min(a.x,b.x)>bo.x+bo.w||Math.max(a.y,b.y)<bo.y||Math.min(a.y,b.y)>bo.y+bo.h)continue;let segs=isSegment(o)?[[{x:o.x,y:o.y},{x:o.x2,y:o.y2}]]:boxSegments(o);for(let [c,d]of segs){let t=segmentHit(a,b,c,d);if(t!==null&&t>.001&&t<.999&&(!nearest||t<nearest.t))nearest={t,object:o,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}}}return nearest}
export const lineOfSight=(a,b,objects,ignore)=>!rayHit(a,b,objects,ignore);
function cellFreeSingle(map,x,y,actor,objects=obstacles(map,'blocking',levelOf(actor)),air=false){if(air?!activeCell(map,x,y):!walkableAt(map,x,y,levelOf(actor)))return false;if(map.blocks&&!V.clearBody(map,x,y,actor?.voxelZ??V.blockHeight(map,x,y),actor?.bodyHeight||1.6))return false;let p={x:x+.5,y:y+.5},radius=clamp((actor?.w||1)*.22,.12,.45);for(let o of nearObstacles(objects,p,p,radius)){if(o.id===actor?.id||levelOf(o)!==levelOf(actor))continue;if(hasBlockForm(o)){if(shapeGridBlocked(o,p.x,p.y,actor.voxelZ??terrainHeight(map,x,y),actor?.bodyHeight||1.6,radius,elevation(o,map)))return false;continue}if(((actor.voxelZ??terrainHeight(map,x,y))+(actor?.bodyHeight||1.6)<=elevation(o,map)||(actor.voxelZ??terrainHeight(map,x,y))>=elevation(o,map)+(o.height||1)-.001))continue;if(isSegment(o)){if(pointDistance(p,{x:o.x,y:o.y},{x:o.x2,y:o.y2})<radius+.05)return false}else{if(containsPoint(p,o)||boxSegments(o).some(([a,b])=>pointDistance(p,a,b)<radius))return false}}return true}
function stepFreeSingle(map,from,to,actor,objects=obstacles(map,'blocking',levelOf(actor))){let crossingZ;if(map.blocks){let z=from.z??actor.voxelZ??V.blockHeight(map,from.x,from.y),nz=to.z??V.surfaceNear(map,to.x,to.y,z,1);if(nz===undefined||Math.abs(nz-z)>1||!V.clearBody(map,from.x,from.y,Math.max(z,nz),actor?.bodyHeight||1.6)||!V.clearBody(map,to.x,to.y,Math.max(z,nz),actor?.bodyHeight||1.6))return false;crossingZ=Math.max(z,nz);actor={...actor,voxelZ:nz}}else if(!levelOf(actor)&&Math.abs(terrainHeight(map,to.x,to.y)-terrainHeight(map,from.x,from.y))>1)return false;if(!cellFreeSingle(map,to.x,to.y,actor,objects))return false;let a={x:from.x+.5,y:from.y+.5},b={x:to.x+.5,y:to.y+.5},radius=clamp((actor?.w||1)*.22,.12,.45);for(let o of nearObstacles(objects,a,b,radius)){if(o.id===actor?.id||levelOf(o)!==levelOf(actor))continue;const foot=crossingZ??actor.voxelZ??0;if(hasBlockForm(o)){if(shapeGridStepBlocked(o,a,b,foot,actor?.bodyHeight||1.6,radius,elevation(o,map)))return false;continue}if(foot+(actor?.bodyHeight||1.6)<=elevation(o,map)||foot>=elevation(o,map)+(o.height||1)-.001)continue;let segments=isSegment(o)?[[{x:o.x,y:o.y},{x:o.x2,y:o.y2}]]:boxSegments(o);for(let [c,d]of segments)if(segmentDistance(a,b,c,d)<radius+.025)return false}return true}
class Heap{constructor(){this.a=[]}push(v){let a=this.a,i=a.push(v)-1;while(i){let p=(i-1)>>1;if(a[p].f<=v.f)break;a[i]=a[p];i=p}a[i]=v}pop(){let a=this.a,first=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1].f<a[c].f)c++;if(last.f<=a[c].f)break;a[i]=a[c];i=c}a[i]=last}return first}get size(){return this.a.length}}
export function* pathSearch(map,actor,destination){if(map.blocks){let obs=movementObstacles(map,actor,obstacles(map,'blocking',levelOf(actor)));return yield* V.voxelPath(map,actor,destination,(a,b)=>stepFree(map,a,b,actor,obs),Heap);}let start={x:Math.floor(actor.x),y:Math.floor(actor.y)},end={x:Math.floor(destination.x),y:Math.floor(destination.y)},obs=movementObstacles(map,actor,obstacles(map,'blocking',levelOf(actor)));if(!cellFree(map,end.x,end.y,actor,obs))return[];if(start.x===end.x&&start.y===end.y)return[start];let open=new Heap(),best=new Map(),parent=new Map(),closed=new Set(),goal=cellKey(end.x,end.y),origin=cellKey(start.x,start.y);const heuristic=(x,y)=>Math.max(Math.abs(end.x-x),Math.abs(end.y-y))+.4142*Math.min(Math.abs(end.x-x),Math.abs(end.y-y));open.push({...start,g:0,f:heuristic(start.x,start.y)});best.set(origin,0);let n=0,edges=new Map();const legal=(a,b)=>{let k=((a.y*map.width+a.x)*9)+(b.x-a.x+1)*3+b.y-a.y+1;if(!edges.has(k))edges.set(k,stepFree(map,a,b,actor,obs));return edges.get(k)};
 while(open.size&&n++<65536){if(n%128===0)yield null;let c=open.pop(),key=cellKey(c.x,c.y);if(closed.has(key))continue;if(key===goal){let path=[end],k=goal;while(k!==origin){let p=parent.get(k);if(!p)return[];path.push(p);k=cellKey(p.x,p.y)}return path.reverse()}closed.add(key);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){if(!dx&&!dy)continue;let p={x:c.x+dx,y:c.y+dy},pk=cellKey(p.x,p.y);if(closed.has(pk)||!legal(c,p))continue;if(dx&&dy&&(!legal(c,{x:c.x+dx,y:c.y})||!legal(c,{x:c.x,y:c.y+dy})))continue;let ng=c.g+(dx&&dy?Math.SQRT2:1);if(ng>=(best.get(pk)??Infinity))continue;best.set(pk,ng);parent.set(pk,{x:c.x,y:c.y});open.push({...p,g:ng,f:ng+heuristic(p.x,p.y)})}}return[]}
export function buildLights(map,level=map.editLevel||0,edit=null){
 const walls=obstacles(map,'blocksSight',level),sources=[],space=lightSpace(map);
 for(const o of map.objects){
  if(levelOf(o)!==level||!o.light||lightKind(o.light)==='off'||!(o.light.power>0)||o.visible===false||space.hidden.has(o.group)||o.type==='block'&&(map.blockLighting?.enabled===false||map.blockLighting?.power===0))continue;
  const c=center(o),base=elevation(o,map),h=o.height||1;
  let position={x:c.x,y:c.y,z:base+.85};
  if(o.type==='block'){
   position=exposedLightPosition(map,{x:c.x,y:c.y,z:base+h/2,w:o.w||1,d:o.d||1,h,angle:o.facing||0,owner:o.id,liquid:o.material==='lava'},space);
   if(!position)continue;
  }else if(o.surface){
   const {block:b,normal:n}=o.surface,extent=V.blockSize(map,b.x,b.y,b.z)/2;
   if(!V.blockAt(map,b.x,b.y,b.z))continue;
   position={x:b.x+.5+n.x*.66,y:b.y+.5+n.y*.66,z:b.z+extent+n.z*(extent+.16)};
  }
  sources.push({...position,...(o.type==='block'&&V.BLOCKS[o.material]?.emissive?{renderPosition:{x:c.x,y:c.y,z:base+h/2}}:{}),radius:o.type==='block'?(map.blockLighting?.radius??o.light.radius??5):(o.light.radius||5),power:o.light.power*(o.type==='block'?(map.blockLighting?.power??1):1),color:o.light.color||'#ffcf88',owner:o.id,kind:character(o)?lightKind(o.light):'lantern',heading:o.facing||0,angle:o.light.angle||60,secondary:false,block:o.type==='block'});
 }
 sources.push(...blockLightSources(map,space,edit));if(map.lighting.bounce){let secondary=[];for(let source of sources.filter(s=>!s.block&&s.kind!=='flashlight')){let used=new Set();for(let i=0;i<24;i++){let a=i/24*TAU,end={x:source.x+Math.cos(a)*source.radius,y:source.y+Math.sin(a)*source.radius},hit=rayHit(source,end,walls,source.owner);if(!hit||used.has(hit.object.id))continue;used.add(hit.object.id);let dist=Math.hypot(hit.x-source.x,hit.y-source.y);secondary.push({x:hit.x-Math.cos(a)*.18,y:hit.y-Math.sin(a)*.18,radius:2.8,power:source.power*.22*(1-dist/source.radius),color:hit.object.color||map.groups.find(g=>g.id===hit.object.group)?.color||source.color,owner:null,secondary:true});if(used.size>=5)break}}sources.push(...secondary)}return{sources,walls,samples:new Map()}}
export function illumination(map,p,lights){const key=p.x.toFixed(3)+','+p.y.toFixed(3);if(lights.samples?.has(key))return lights.samples.get(key);let level=map.lighting.ambient,r=0,g=0,b=0;for(let s of lightCandidates(lights.sources,p.x,p.y)){let distance=Math.hypot(s.x-p.x,s.y-p.y);if(distance>=s.radius)continue;const beam=beamFactor(s,p);if(beam===0||!lineOfSight(s,p,lights.walls,s.owner)||!terrainLineClear(map,s,p,s.z??1,terrainHeight(map,p.x,p.y)+.1))continue;let amount=beam*s.power*(1-distance/s.radius)**1.5*(s.secondary?.8:1);level+=amount;let color=s.color.replace('#',''),n=parseInt(color,16);r+=(n>>16&255)*amount;g+=(n>>8&255)*amount;b+=(n&255)*amount}const result={level:clamp(level,.025,1.4),r,g,b};lights.samples?.set(key,result);return result}
export function sees(map,actor,x,y,lights,ignoreFog=false){if(!activeCell(map,x,y)||(!ignoreFog&&fogged(map,x,y)))return false;let a=center(actor),p={x:x+.5,y:y+.5},dx=p.x-a.x,dy=p.y-a.y,dist=Math.hypot(dx,dy);if(dist>.01&&dist>(actor.vision?.range||12))return false;let angle=mod(bearing(dx,dy)-(actor.facing||0)+Math.PI,TAU)-Math.PI,cone=(actor.vision?.angle??180)*Math.PI/180;if(dist>1&&Math.abs(angle)>cone/2)return false;let hit=rayHit(a,p,lights.walls,actor.id),litPoint=p;if(hit){let b=collisionBounds(hit.object);if(isSegment(hit.object)||!containsPoint(p,hit.object))return false;litPoint={x:hit.x-dx/Math.max(dist,.01)*.12,y:hit.y-dy/Math.max(dist,.01)*.12}}return dist<1.1||dist<=(actor.vision?.dark||0)||illumination(map,litPoint,lights).level>=.13}
export function validObject(map,o){if(isUprightTree(o)){const p=center(o);return activeCell(map,p.x,p.y)}let b=bounds(o);if(isSegment(o)){if(Math.min(o.x,o.x2)<0||Math.min(o.y,o.y2)<0||Math.max(o.x,o.x2)>map.width||Math.max(o.y,o.y2)>map.height)return false;let steps=Math.max(1,Math.ceil(Math.hypot(o.x2-o.x,o.y2-o.y)*2));for(let i=0;i<=steps;i++){let x=clamp(o.x+(o.x2-o.x)*i/steps,0,map.width-.001),y=clamp(o.y+(o.y2-o.y)*i/steps,0,map.height-.001);if(!activeCell(map,x,y))return false}return true;}return b.x>=0&&b.y>=0&&b.x+b.w<=map.width&&b.y+b.h<=map.height&&activeCell(map,b.x,b.y)&&activeCell(map,b.x+b.w-.01,b.y+b.h-.01)}
export function addChunk(map,cx,cy){if(isInfiniteMap(map))return false;if(!Number.isInteger(cx)||!Number.isInteger(cy)||cx<0||cy<0||cx>=MAX_MAP/16||cy>=MAX_MAP/16)return false;let key=`${cx},${cy}`;const present=chunkMembership(map.chunks).has(key);if(present&&map.width>=(cx+1)*CHUNK&&map.height>=(cy+1)*CHUNK)return false;map.width=Math.max(map.width,(cx+1)*CHUNK);map.height=Math.max(map.height,(cy+1)*CHUNK);if(!present)map.chunks.push(key);return true}
export const TYPES={hero:'Aventurier',enemy:'Ennemi',npc:'PNJ',wall:'Mur',door:'Porte',tree:'Arbre',column:'Colonne',rock:'Rocher',chest:'Coffre',light:'Lumière',image:'Image',portal:'Portail',altar:'Autel'};
export function newObject(type,x,y,id){let actor=['hero','enemy','npc'].includes(type);return{id,type,name:TYPES[type],x,y,w:1,d:1,height:actor?1.8:type==='tree'?2.7:1,scale:1,facing:0,frameCount:1,frames:{},group:actor?'actors':'decor',color:actor?type==='enemy'?'#c58c76':'#97bca2':null,opacity:1,locked:false,visible:true,blocking:!actor&&!['light','image','portal'].includes(type),blocksSight:!actor&&!['light','image','portal'].includes(type),shadow:true,...(actor?{hp:20,max:20,init:10,vision:{range:12,angle:180,dark:2,renderDistance:DEFAULT_PLAYER_VIEW_DISTANCE}}:{}),...(type==='light'?{light:{radius:6,power:.9,color:'#ffd294'},height:.6}:{}),...(['wall','door'].includes(type)?{x2:x+1,y2:y,height:1.6,group:'architecture',open:false}:{}),...(type==='tree'?{variant:'oak',canopy:1.35,trunkRadius:.13,height:3.2}:{} )}}
export function newMap(id,name,w=32,h=24){return{id,name,width:w,height:h,chunks:allChunks(w,h),objects:[],floor:{},fog:[],groups:[{id:'actors',name:'Personnages',color:'#98bda3',visible:true,locked:false},{id:'architecture',name:'Architecture',color:'#9da68e',visible:true,locked:false},{id:'decor',name:'Décors',color:'#75946e',visible:true,locked:false}],lighting:{ambient:.32,bounce:true,shadows:true,sunAngle:2.4,sunPower:.45},camera:{angle:0,tilt:.5,zoom:1,panX:0,panY:0},notes:''}}
// Remove an entire independent map without leaving dangling live portals.
export function removeMap(world,id){
 const at=world.maps.findIndex(m=>m.id===id);
 if(at<0||world.maps.length<=1)return null;
 const removed=world.maps[at];
 world.maps.splice(at,1);
 let disconnected=0;
 for(const m of world.maps)for(const o of m.objects)if(o.type==='portal'&&o.target===id){
  clearPortalLink(o);disconnected++;
 }
 if(world.active===id||!world.maps.some(m=>m.id===world.active)){
  world.active=world.maps[Math.min(at,world.maps.length-1)].id;world.turn=0;
 }
 return {removed,disconnected,active:world.active};
}
// New worlds are intentionally empty and flat: no generated trees or relief.
export function newInfiniteMap(id,name){
 const map=newMap(id,name,16,16),center=INFINITE_MAP_SIZE/2;
 Object.assign(map,{worldType:'infinite',width:INFINITE_MAP_SIZE,height:INFINITE_MAP_SIZE,chunks:[],extensions:[]});
 map.camera={...map.camera,mode:'fly',tilt:.6,fly:{x:center,y:12,z:center}};
 return map;
}
export function mapSpawn(map){if(hasGeneratedTerrain(map))return {x:Math.max(0,Math.min(map.width-1,map.terrainGenerator.originX)),y:Math.max(0,Math.min(map.height-1,map.terrainGenerator.originY))};const v=isInfiniteMap(map)?INFINITE_MAP_SIZE/2:1;return {x:v,y:v}}
export function homeCamera(map){const generated=hasGeneratedTerrain(map),p=isInfiniteMap(map)||generated?mapSpawn(map):{x:map.width/2,y:map.height/2};return {x:p.x,y:12+(generated?Math.max(0,V.groundAt(map,p.x,p.y)):0),z:p.y}}
export function defaultWorld(){let m=newMap('ruins','Le sanctuaire oublié',32,24),forest=newMap('forest','La clairière',32,24),counter=0;const add=(map,type,x,y,extra={})=>{let o={...applyProp(newObject(type,x,y,'seed-'+counter++)),...extra};map.objects.push(o);return o};const rooms=[{x:5,y:12,w:8,h:7},{x:9,y:6,w:12,h:6},{x:11,y:2,w:8,h:4},{x:21,y:8,w:6,h:7}];let tiles=new Set();for(let room of rooms)for(let x=room.x;x<room.x+room.w;x++)for(let y=room.y;y<room.y+room.h;y++){tiles.add(cellKey(x,y));m.floor[cellKey(x,y)]='#74816a'}
 for(let key of tiles){let [x,y]=key.split(',').map(Number);for(let [dx,dy,a,b]of [[0,-1,[x,y],[x+1,y]],[0,1,[x,y+1],[x+1,y+1]],[-1,0,[x,y],[x,y+1]],[1,0,[x+1,y],[x+1,y+1]]])if(!tiles.has(cellKey(x+dx,y+dy))){if(y===18&&x===8&&dy===1)continue;add(m,'wall',...a,{x2:b[0],y2:b[1],locked:true})}}
 for(let [x,y]of [[10,7],[18,7],[10,10],[18,10]])add(m,'column',x,y,{w:.7,d:.7,height:2,locked:true});for(let[x,y]of [[6,13],[12,13],[12,3],[19,9],[24,10]])add(m,'light',x,y);for(let[x,y]of [[2,4],[4,9],[3,19],[15,20],[26,19],[29,6]])add(m,'tree',x,y,{locked:true});
 add(m,'hero',7,16,{name:'Éléna',hp:24,max:28,init:18,facing:0});add(m,'hero',10,16,{name:'Thorne',hp:32,max:32,init:15,facing:0});add(m,'enemy',15,8,{name:'Gardien',hp:18,max:18,init:12,facing:Math.PI});add(m,'enemy',24,11,{name:'Éclaireur',hp:7,max:7,init:8});add(m,'chest',24,13);for(let y=2;y<6;y++)for(let x=11;x<19;x++)m.fog.push(cellKey(x,y));
 for(let i=0;i<35;i++){let x=(i*17)%30+1,y=(i*11)%22+1;if((x-16)**2+(y-12)**2<40)continue;add(forest,'tree',x,y,{height:2.4+i%3*.3,locked:true})}add(forest,'campfire',16,12,{name:'Feu de camp'});add(m,'portal',8,20,{name:'Vers la clairière',target:'forest',spawnX:15,spawnY:13,blocking:false,blocksSight:false});add(forest,'portal',15,14,{name:'Vers le sanctuaire',target:'ruins',spawnX:8,spawnY:20,blocking:false,blocksSight:false});return{version:4,active:'ruins',maps:[m,forest],log:[],round:1,turn:0}}
export function migrate(old){if(old?.version===4)return old;if(!old?.tokens)return defaultWorld();let fresh=defaultWorld();fresh.active=old.scene||'ruins';for(let map of fresh.maps){map.width=24;map.height=18;map.chunks=allChunks(24,18);map.objects=[];map.floor={};map.fog=[];}let m=fresh.maps.find(m=>m.id==='ruins');for(let r of [{x:4,y:11,w:8,h:5},{x:8,y:5,w:10,h:6},{x:9,y:1,w:7,h:4},{x:18,y:7,w:4,h:5}])for(let x=r.x;x<r.x+r.w;x++)for(let y=r.y;y<r.y+r.h;y++)m.floor[cellKey(x,y)]='#74816a';
 const hiddenRooms={entry:[4,11,8,5],hall:[8,5,10,6],sanctum:[9,1,7,4],vault:[18,7,4,5]};for(let id of old.hidden||[]){let r=hiddenRooms[id];if(r)for(let x=r[0];x<r[0]+r[2];x++)for(let y=r[1];y<r[1]+r[3];y++)m.fog.push(cellKey(x,y))}
 for(let prev of [...old.tokens,...(old.decor||[])]){let map=fresh.maps.find(m=>m.id===(prev.scene||old.scene||'ruins'))||m,type=prev.type==='torch'?'light':prev.type;let o={...newObject(type,prev.x,prev.y,String(prev.id)),...prev,id:String(prev.id),d:prev.h||1,facing:(prev.facing||0)*Math.PI/4,frames:prev.views||{},frameCount:Object.keys(prev.views||{}).length?8:1,visible:true,group:character(prev)?'actors':type==='wall'?'architecture':'decor',type};delete o.scene;if(type==='wall'){o.x2=o.x+(prev.w>=(prev.h||1)?prev.w:0);o.y2=o.y+(prev.w<(prev.h||1)?prev.h:0);o.height=1.6;o.blocking=true;o.blocksSight=true;}map.objects.push(o)}m.notes=old.notes||'';fresh.log=old.log||[];fresh.round=old.round||1;return fresh}

export function upgradePhysics(world){if(world.physicsRevision>=2)return;for(let m of world.maps){for(let o of m.objects){if(o.type==='tree'){o.variant??='oak';o.canopy??=1.35;o.trunkRadius??=.13;o.height=Math.max(o.height||0,2.8)}if(o.type==='door'){o.x2??=o.x+1;o.y2??=o.y;o.open??=false}}}world.physicsRevision=2}
export function repairEmbeddedActors(world){
 let repaired=0;
 for(const m of world.maps)for(const actor of m.objects.filter(character)){
  if(actor.portalFalling&&actorSpaceFree(m,actor.x,actor.y,actor)||cellFree(m,Math.floor(actor.x),Math.floor(actor.y),actor))continue;
  const x=Math.floor(actor.x),y=Math.floor(actor.y),altitude=actor.voxelZ??0;let found=null;
  for(let radius=1;radius<=8&&!found;radius++){
   const ring=[];
   for(let dx=-radius;dx<=radius;dx++)for(let dy=-radius;dy<=radius;dy++){
    if(Math.max(Math.abs(dx),Math.abs(dy))!==radius)continue;
    const nx=x+dx,ny=y+dy,z=m.blocks?V.surfaceNear(m,nx,ny,altitude):undefined;
    if(m.blocks&&z===undefined)continue;
    if(cellFree(m,nx,ny,{...actor,...(m.blocks?{voxelZ:z}:{})}))ring.push({x:nx,y:ny,z,dist:dx*dx+dy*dy+(m.blocks?Math.abs(z-altitude):0)});
   }
   ring.sort((a,b)=>a.dist-b.dist);found=ring[0];
  }
  if(found){actor.x=found.x;actor.y=found.y;if(m.blocks)actor.voxelZ=found.z;repaired++}
 }
 return repaired;
}
export const smoothstep=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
export function perception(map,actor,x,y,lights){const none={detail:0,haze:0,allowed:false};if(!activeCell(map,x,y)||fogged(map,x,y))return none;let a=center(actor),p={x:x+.5,y:y+.5},dx=p.x-a.x,dy=p.y-a.y,dist=Math.hypot(dx,dy),near=actor.vision?.near??3.5,range=actor.vision?.range||12,far=Math.max(range,Math.min(96,actor.vision?.far??64));if(dist>Math.max(far,near+1))return none;let eye=elevation(actor,map)+eyeHeight(actor),surface=map.blocks?(V.surfaceNear(map,x,y,actor.voxelZ??0)??terrainHeight(map,x,y)):terrainHeight(map,x,y),targetZ=Math.min(eye,surface+.04),target=p;if(map.blocks&&V.BLOCKS[V.blockAt(map,x,y,eye)]?.opaque){let span=Math.max(Math.abs(dx),Math.abs(dy));if(span>.5){let t=1-.501/span;target={x:a.x+dx*t,y:a.y+dy*t};targetZ=eye}}if(!terrainLineClear(map,a,target,eye,targetZ))return none;let hit=sightHit(map,a,target,lights.walls,actor.id,eye,targetZ),lit=p;if(hit){let b=collisionBounds(hit.object);if(isSegment(hit.object)||!containsPoint(p,hit.object))return none;lit={x:hit.x-dx/Math.max(dist,.01)*.12,y:hit.y-dy/Math.max(dist,.01)*.12}}let angle=Math.abs(mod(bearing(dx,dy)-(actor.facing||0)+Math.PI,TAU)-Math.PI),cone=(actor.vision?.angle??180)*Math.PI/180,angular=cone>=TAU-.001?1:1-smoothstep(Math.max(0,cone/2-.15),cone/2,angle),bubble=1-smoothstep(Math.max(.5,near-.9),near+.65,dist),lum=illumination(map,lit,lights).level,dark=1-smoothstep(Math.max(0,(actor.vision?.dark||0)-.5),(actor.vision?.dark||0)+.5,dist),detail=Math.max(bubble,angular*(1-smoothstep(far*.8,far,dist))*Math.max(dark,smoothstep(.06,.3,lum))),haze=angular*(1-smoothstep(Math.max(near,far*.65),far,dist))*.38;return{detail:clamp(detail,0,1),haze:clamp(haze,0,.38),allowed:true}}

export function findPath(...args){let search=pathSearch(...args),r;do{r=search.next()}while(!r.done);return r.value}
export const PROPS={
 table:['Table',1.6,.9,.75,'#936e46'],bench:['Banc',2,.6,.45,'#806641'],chair:['Chaise',.65,.65,.65,'#9b7a4e'],bed:['Lit',1,2,.5,'#997768'],shelf:['Bibliothèque',2,.6,2,'#806044'],barrel:['Tonneau',.7,.7,.85,'#916b42'],crate:['Caisse',1,1,.85,'#a28756'],tent:['Tente',3,3,2,'#ac9571'],house:['Maison',4,4,3,'#a29479'],well:['Puits',1.5,1.5,1,'#989b88'],statue:['Statue',1,1,2.3,'#a4ac9c'],grave:['Tombe',1,1.5,.8,'#899285'],bush:['Buisson',1.5,1.5,.8,'#62854d'],flowers:['Fleurs',1,1,.3,'#bc92a0'],grass:['Herbes',1,1,.4,'#86a05b'],mushroom:['Champignons',1,1,.5,'#b97053'],crystal:['Cristaux',1,1,1.4,'#86bfc3'],campfire:['Feu de camp',1,1,.5,'#db9a55'],rug:['Tapis',2,3,.025,'#995d54'],pond:['Mare',3,2,.04,'#527f89'],fence:['Palissade',2,.3,1.2,'#9b805b'],cart:['Charrette',2,3,1,'#8e724d'],sacks:['Sacs',1,1,.7,'#b3a27e'],bridge:['Passerelle',2,4,.15,'#947a53']};
for(let [k,v]of Object.entries(PROPS))TYPES[k]=v[0];
export function applyProp(o){let p=PROPS[o.type];if(!p)return o;[o.name,o.w,o.d,o.height,o.color]=p;o.blocksSight=['house','tent','shelf','statue'].includes(o.type);o.blocking=!['flowers','grass','mushroom','rug','bridge','campfire'].includes(o.type);o.shadow=!['rug','pond','bridge'].includes(o.type);if(['stairs','platform','balcony',...ROOFS].includes(o.type)){o.blocking=false;o.blocksSight=false;if(o.type==='stairs')o.rise=1;}if(o.type.startsWith('fx_')){let kind=o.type.slice(3);o.blocking=false;o.blocksSight=false;o.shadow=false;o.effect={kind,color:FX[kind].color,size:1,speed:1,density:1};if(kind==='fire')o.light={radius:6,power:.8,color:'#ffbe70'};}if(o.type==='campfire'){o.effect={kind:'fire',color:'#ffac43',size:1,speed:1,density:1};}if(ASSETS[o.type]){o.blocksSight=false;o.color=null;if(ASSETS[o.type].source==='lantern'){o.light={radius:6,power:.7,color:'#ffd294'};o.effect={kind:'fire',size:.18,color:'#ffb854',density:.5};o.blocking=false}}if(o.type==='campfire')o.light={radius:7,power:1,color:'#ffc178'};return o}
// Explicit increment in cells; legacy callers without a step retain doubling.
export function extendMap(m,direction,step=null){
 if(isInfiniteMap(m))return false;
 if(!['east','south'].includes(direction)||step!==null&&(!Number.isInteger(step)||step<1))return false;
 const w=m.width,h=m.height,nw=direction==='east'?Math.min(MAX_MAP,w+(step??w)):w,nh=direction==='south'?Math.min(MAX_MAP,h+(step??h)):h;
 if(nw===w&&nh===h)return false;
 m.extensions??=[];m.extensions.push({width:w,height:h,chunks:[...m.chunks],direction});
 const chunks=new Set(m.chunks);
 // Visit only the newly added strip, including a previously partial edge.
 if(direction==='east'){for(let cy=0;cy<Math.ceil(nh/16);cy++)for(let cx=Math.floor(w/16);cx<Math.ceil(nw/16);cx++)chunks.add(cx+','+cy)}
 else {for(let cy=Math.floor(h/16);cy<Math.ceil(nh/16);cy++)for(let cx=0;cx<Math.ceil(nw/16);cx++)chunks.add(cx+','+cy)}
 m.width=nw;m.height=nh;m.chunks=[...chunks];return true;
}
export function extensionImpact(m){if(isInfiniteMap(m))return[];let last=m.extensions?.at(-1);if(!last)return[];let candidate={...m,width:last.width,height:last.height,chunks:last.chunks};return m.objects.filter(o=>!validObject(candidate,o))}
export function removeExtension(m){if(isInfiniteMap(m))return false;let last=m.extensions?.pop();if(!last)return false;Object.assign(m,{width:last.width,height:last.height,chunks:last.chunks});m.objects=m.objects.filter(o=>validObject(m,o));if(m.blocks)m.blocks=Object.fromEntries(Object.entries(m.blocks).filter(([k])=>{let[x,y]=k.split(',').map(Number);return activeCell(m,x,y)}));for(let field of ['ground','blockHeights','blockGroups'])if(m[field])m[field]=Object.fromEntries(Object.entries(m[field]).filter(([k])=>{let[x,y]=k.split(',').map(Number);return activeCell(m,x,y)}));m.blockRevision=(m.blockRevision||0)+1;m.terrain=Object.fromEntries(Object.entries(m.terrain||{}).filter(([k])=>{let[x,y]=k.split(",").map(Number);return activeCell(m,x,y)}));m.effects=(m.effects||[]).filter(e=>activeCell(m,e.x,e.y));m.floor=Object.fromEntries(Object.entries(m.floor).filter(([k])=>{let[x,y]=k.split(',').map(Number);return activeCell(m,x,y)}));m.fog=m.fog.filter(k=>{let[x,y]=k.split(',').map(Number);return activeCell(m,x,y)});return true}

export const CATEGORIES=[
 {id:'actors',name:'Personnages',types:['hero','enemy','npc']},
 {id:'architecture',name:'Architecture',types:['door','column','house','fence','bridge','well','statue','grave','altar']},
 {id:'furniture',name:'Mobilier et rangement',types:['table','chair','bench','bed','shelf','chest','barrel','crate','sacks','rug']},
 {id:'nature',name:'Nature',types:['tree','rock','bush','flowers','grass','mushroom','crystal','pond']},
 {id:'camp',name:'Campement',types:['tent','cart','campfire']},
 {id:'tools',name:'Lumières et images',types:['light','image']},
 {id:'movement',name:'Déplacement · Portails',types:['portal']}
];
export function placementError(map,o){if(!validObject(map,o))return 'Hors de la carte ou dans une zone inactive';if(character(o)){const candidate={...map,objects:map.objects.filter(t=>t.id!==o.id)};if(!cellFree(candidate,o.x,o.y,o))return 'Un obstacle occupe cette position'}if(o.blocking&&!((o.type==='door'||o.type==='build_door')&&o.open)){const obs=[o];for(const a of map.objects)if(a.id!==o.id&&character(a)&&!cellFree(map,a.x,a.y,a,obs))return 'Cet obstacle bloquerait un personnage'}return ''}

export const MAX_MAP=4096,LEVEL_HEIGHT=2.6;
export const levelOf=o=>Math.max(0,Math.round(o?.level||0));
export const elevation=(o,map)=>!character(o||{})&&Number.isFinite(o?.baseZ)?o.baseZ+(o.offsetZ||0):o?.surface?(o.surface.block.z+V.blockSize(map,o.surface.block.x,o.surface.block.y,o.surface.block.z)/2+o.surface.normal.z*(V.blockSize(map,o.surface.block.x,o.surface.block.y,o.surface.block.z)/2+.02)):(o?.travelZ??(levelOf(o)*(map?.levelHeight||LEVEL_HEIGHT)+(o?.offsetZ||0)+terrainSurface(o,map)));
export const ROOFS=['roof_gable','roof_hip','roof_shed','roof_flat','roof_cone','roof_dome'];
export const FX={lightning:{name:'Foudre ramifiée',color:'#a5dfff'},heal:{name:'Soin lumineux',color:'#83ffc0'},fire:{name:'Flammes',color:'#ffad43'},smoke:{name:'Fumée',color:'#9ba4a1'},mist:{name:'Brume au sol',color:'#b4c9c5'},embers:{name:'Braises',color:'#ff8d43'},sparks:{name:'Étincelles',color:'#ffe9a2'},rain:{name:'Pluie',color:'#9ac4d8'},snow:{name:'Neige',color:'#eef6ff'},dust:{name:'Poussière',color:'#c8b78d'},fireflies:{name:'Lucioles',color:'#d4ee7e'},magic:{name:'Particules magiques',color:'#a4a0ff'},poison:{name:'Nuage toxique',color:'#a0c76a'},waterfall:{name:'Cascade',color:'#9ce0ed'},vortex:{name:'Tourbillon',color:'#c39ce6'},beam:{name:'Rayon lumineux',color:'#ffe7a9'}};
export const AURAS={energy:'Énergie dorée',azure:'Énergie azur',crimson:'Énergie écarlate',ring:'Anneau',pulse:'Pulsation',shield:'Bouclier',runes:'Cercle runique',flame:'Aura de feu',holy:'Halo sacré'};
Object.assign(PROPS,{stairs:['Escalier',2,4,LEVEL_HEIGHT,'#9e9279'],platform:['Plancher',4,4,.15,'#977e59'],balcony:['Balcon',4,3,.15,'#aa9271'],roof_gable:['Toit à deux pans',4,4,1.5,'#8a6952'],roof_hip:['Toit à quatre pans',4,4,1.6,'#88765d'],roof_shed:['Toit en appentis',4,4,1.2,'#8b785d'],roof_flat:['Toit terrasse',4,4,.2,'#9a9c87'],roof_cone:['Toit conique',4,4,2,'#8a6f64'],roof_dome:['Dôme',4,4,2,'#789897']});
for(let [kind,fx]of Object.entries(FX))PROPS['fx_'+kind]=[fx.name,2,2,1.5,fx.color];for(let[k,v]of Object.entries(PROPS))TYPES[k]=v[0];
CATEGORIES.splice(2,0,{id:'levels',name:'Architecture et toits',types:['stairs','platform','balcony',...ROOFS]});CATEGORIES.push({id:'effects',name:'Effets animés',types:Object.keys(FX).map(k=>'fx_'+k)});
export function walkableAt(map,x,y,level=0){if(!activeCell(map,x,y))return false;if(!level)return true;let p={x:x+.5,y:y+.5};return map.objects.some(o=>levelOf(o)===level&&['platform','balcony'].includes(o.type)&&containsPoint(p,o))}
export function stairEnds(o){let p=center(o),a=o.facing||0,dx=-Math.sin(a),dy=Math.cos(a),r=(o.d||4)/2+.5;return{bottom:{x:Math.floor(p.x+dx*r),y:Math.floor(p.y+dy*r),level:levelOf(o)},top:{x:Math.floor(p.x-dx*r),y:Math.floor(p.y-dy*r),level:levelOf(o)+(o.rise||1)}}}
export function landingAt(map,actor,x,y,level=0,radius=4){let walker={...actor,level},cells=[];for(let dx=-radius;dx<=radius;dx++)for(let dy=-radius;dy<=radius;dy++){let xx=Math.floor(x)+dx,yy=Math.floor(y)+dy;let z=map.blocks?V.surfaceNear(map,xx,yy,V.blockHeight(map,xx,yy)):undefined;if(map.blocks&&z===undefined)continue;if(!cellFree(map,xx,yy,{...walker,...(z!==undefined?{voxelZ:z}:{})}))continue;if(map.objects.some(o=>o.id!==actor.id&&character(o)&&levelOf(o)===level&&Math.hypot(center(o).x-(xx+.5),center(o).y-(yy+.5))<.7))continue;cells.push({x:xx,y:yy,level,...(z!==undefined?{z}:{}),d:dx*dx+dy*dy})}cells.sort((a,b)=>a.d-b.d||a.y-b.y||a.x-b.x);return cells[0]||null}
export function transferActor(world,from,actor,portal,options={}){
 const api={center,levelOf,elevation,mapSpawn,activeCell,cellKey,validObject,cellFree,actorSpaceFree,landingAt,character,minBlockHeight,maxBlockHeight,blockHeight:V.blockHeight};
 const result=portalLanding(world,from,actor,portal,api,options);if(result.error)return result;
 const {target,landing}=result;
 if(target!==from){from.objects=from.objects.filter(o=>o.id!==actor.id);target.objects=target.objects.filter(o=>o.id!==actor.id);actor.group=target.groups.find(g=>g.id==='actors')?.id||target.groups[0].id;target.objects.push(actor);}
 applyPortalLanding(actor,result);target.editLevel=landing.level;world.active=target.id;return result;
}
export function upgradePresentation(world){if(world.presentationRevision>=1)return;for(let m of world.maps){m.levelHeight??=LEVEL_HEIGHT;m.editLevel??=0;for(let o of m.objects){if(o.type==='light'&&o.name==='Feu de camp'){o.type='campfire';o.height=.5;o.w=o.d=1;}o.level??=0;let old={table:[2,1,.8],chair:[.7,.7,.8],barrel:[.8,.8,1]}[o.type];if(old&&o.w===old[0]&&o.d===old[1]&&o.height===old[2]){let p=PROPS[o.type];o.w=p[1];o.d=p[2];o.height=p[3]}if(o.type==='campfire')o.effect??={kind:'fire',color:'#ffad43',size:1,speed:1,density:1}}}world.presentationRevision=1}


export const terrainHeight=(map,x,y)=>map?.blocks?V.blockHeight(map,x,y):Math.max(0,Math.min(12,Number(map?.terrain?.[cellKey(x,y)]?.height)||0));
export function terrainSurface(o,map){if(map?.blocks){let p=center(o);return character(o)?(o.voxelZ??V.blockHeight(map,p.x,p.y)):V.blockHeight(map,p.x,p.y)}if(levelOf(o))return 0;if(!character(o)){let p=center(o);return terrainHeight(map,p.x,p.y)}let x=Math.floor(o.x),y=Math.floor(o.y),u=o.x-x,v=o.y-y;return terrainHeight(map,x,y)*(1-u)*(1-v)+terrainHeight(map,x+1,y)*u*(1-v)+terrainHeight(map,x,y+1)*(1-u)*v+terrainHeight(map,x+1,y+1)*u*v}
export function paintRelief(map,x,y,operation,material,height=1,visited=new Set()){if(map.blocks){let k=cellKey(x,y);if(visited.has(k)||!activeCell(map,x,y))return false;visited.add(k);let h=V.blockHeight(map,x,y);if(operation==='raise')return V.setBlock(map,x,y,h,material);if(operation==='lower')return V.setBlock(map,x,y,h-1,null);if(operation==='material')return V.setBlock(map,x,y,Math.max(0,h-1),material);let target=clamp(Math.round(Number(height)||0),0,maxBlockHeight(map));for(let z=0;z<Math.max(target,h);z++)V.setBlock(map,x,y,z,z<target?material:null);return true}x=Math.floor(x);y=Math.floor(y);let k=cellKey(x,y);if(!activeCell(map,x,y)||visited.has(k))return false;visited.add(k);map.terrain??={};let old=terrainHeight(map,x,y),next=operation==='raise'?old+1:operation==='lower'?old-1:operation==='flatten'?Number(height):old;next=clamp(Math.round(next),0,12);map.terrain[k]={height:next,material:V.BLOCKS[material]?material:'grass'};return true}
export function terrainLineClear(map,a,b,z0,z1){if(map.blocks)return V.voxelRayClear(map,a,b,z0,z1);if(!map.terrain)return true;let n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)*4);for(let i=1;i<n;i++){let t=i/n,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;if(cellKey(x,y)===cellKey(a.x,a.y)||cellKey(x,y)===cellKey(b.x,b.y))continue;if(terrainHeight(map,x,y)>z0+(z1-z0)*t)return false}return true}
export function ambientStrength(o,opts){if(opts.mode==='mj')return 1;if(o.secret||levelOf(o)!==(opts.map.editLevel||0))return 0;let p=center(o),k=cellKey(p.x,p.y);if(fogCells(opts.map).has(k)||!opts.sightAllowed?.has(k))return 0;let observers=opts.observers||[];if(!observers.length)return opts.vision?.has(k)?1:0;return Math.max(0,...observers.map(a=>{let c=center(a),d=Math.hypot(p.x-c.x,p.y-c.y),r=Math.min(18,a.vision?.range||12);if(!lineOfSight(c,p,opts.lights?.walls||[],a.id)||!terrainLineClear(opts.map,c,p,elevation(a,opts.map)+1.4,terrainHeight(opts.map,p.x,p.y)+.7))return 0;return 1-smoothstep(Math.max(3,r*.65),r+2,d)}))}
export const AMBIENT_FX=new Set(['mist','smoke','rain','snow','dust','embers','fireflies']);
export function extensionRegions(m,step=null){if(isInfiniteMap(m))return[];return[{direction:'east',x:m.width,y:0,w:Math.min(step??m.width,MAX_MAP-m.width),h:m.height},{direction:'south',x:0,y:m.height,w:m.width,h:Math.min(step??m.height,MAX_MAP-m.height)}].filter(r=>r.w>0&&r.h>0)}

// One-time migration: preserve every legacy floor as a distinct editable map.
export function upgradeBlockWorld(world){if(world.blockWorldRevision>=1){for(let m of world.maps)V.prepareBlocks(m);return 0}let originals=[...world.maps],routes=new Map(),count=0;
 for(let m of originals){let levels=new Set([0,...m.objects.map(levelOf),...(m.effects||[]).map(e=>e.level||0)]);for(let o of m.objects)if(o.type==='stairs')levels.add(levelOf(o)+(o.rise||1));let originalObjects=[...m.objects],originalEffects=[...(m.effects||[])];for(let level of [...levels].sort((a,b)=>a-b)){let target=m;if(level){let id=m.id+'-room-'+level;while(world.maps.some(t=>t.id===id))id+='x';target={...structuredClone(m),id,name:m.name+' · Annexe '+level,objects:[],effects:[],terrain:{},blocks:{},floor:{},fog:[],extensions:[],combat:null};world.maps.push(target);count++}routes.set(m.id+':'+level,target);target.objects=originalObjects.filter(o=>levelOf(o)===level);target.effects=originalEffects.filter(e=>(e.level||0)===level);target.editLevel=0;target.showUpper=false;delete target.transitionLevel;V.prepareBlocks(target);}
 for(let o of originalObjects)if(o.type==='stairs'){let ends=stairEnds(o),bottom=routes.get(m.id+':'+ends.bottom.level),top=routes.get(m.id+':'+ends.top.level);if(bottom&&top){for(let [from,to,entry,exit]of [[bottom,top,ends.bottom,ends.top],[top,bottom,ends.top,ends.bottom]]){let x=clamp(entry.x,0,from.width-1),y=clamp(entry.y,0,from.height-1),portal=newObject('portal',x,y,o.id+'-passage-'+from.id);portal.name='Vers '+to.name;portal.target=to.id;portal.spawnX=clamp(exit.x,0,to.width-1);portal.spawnY=clamp(exit.y,0,to.height-1);portal.spawnLevel=0;portal.level=0;from.objects.push(portal)}}}
 }
 for(let m of world.maps){if(m.combat){m.combat.ids=m.combat.ids.filter(id=>m.objects.some(o=>o.id===id));if(!m.combat.ids.length)m.combat.active=false}for(let o of m.objects){if(o.type==='portal'&&o.target){let target=routes.get(o.target+':'+(o.spawnLevel||0));if(target)o.target=target.id;o.spawnLevel=0}o.level=0;delete o.travelZ;if(character(o))o.voxelZ=V.blockHeight(m,o.x,o.y)}for(let e of m.effects||[])e.level=0;}world.blockWorldRevision=1;return count}
export function blockPlacementError(map,x,y,z,material,height=1){if(![x,y,z,height].every(Number.isFinite)||!activeCell(map,x,y)||z<minBlockHeight(map)||z+(material?height:0)>maxBlockHeight(map)||z>=maxBlockHeight(map))return 'Hors des limites de construction.';if(material&&V.BLOCKS[material]?.solid&&map.objects.some(o=>character(o)&&actorVolumes(o,map).some(v=>x<v.x+1&&x+1>v.x&&y<v.y+1&&y+1>v.y&&z+height>v.baseZ&&z<v.baseZ+v.height)))return 'Un personnage occupe cet emplacement.';if(material&&material!=='air'&&map.objects.some(o=>o.type==='tree'&&treeBlocksVoxel(o,elevation(o,map),x,y,z,height)))return 'Un arbre occupe ce volume.';return null}

export const eyeHeight=o=>clamp(o?.vision?.eye??((o?.height||1.8)*(o?.scale||1)*.85),.25,12);
export function sightHit(map,a,b,objects,ignore,z0,z1){let nearest=null,length=Math.hypot(b.x-a.x,b.y-a.y);for(let o of nearObstacles(objects,a,b)){if(hasBlockForm(o)){if(o.id===ignore)continue;const t=shapeRayEntry(o,{x:a.x,y:a.y,z:z0},{x:b.x-a.x,y:b.y-a.y,z:z1-z0},1,elevation(o,map));if(t<1-1e-6){const distance=t*length;if(!nearest||distance<nearest.distance)nearest={t,object:o,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,distance}}continue}let hit=rayHit(a,b,[o],ignore);if(!hit)continue;let distance=length*hit.t,z=z0+(z1-z0)*hit.t,bottom=elevation(o,map);if(z<bottom||z>bottom+(o.height||1.6))continue;if(!nearest||distance<nearest.distance)nearest={...hit,distance}}return nearest}

export function displayBars(o){let bars=[];if(o.showHealth)bars.push({name:'PV',value:clamp(o.hp??o.max??20,0,Math.max(1,o.max||20)),max:Math.max(1,o.max||20),color:'#a6d192'});for(let b of o.bars||[])if(b.visible!==false){let max=Math.max(1,Number(b.max)||1);bars.push({name:String(b.name||'Ressource'),value:clamp(Number(b.value)||0,0,max),max,color:/^#[0-9a-f]{6}$/i.test(b.color)?b.color:'#78b7db'})}return bars}

// Read saved worlds before running migrations. Preserve damaged data before any fallback save.
export function readSavedWorld(storage){
 let raw=null;
 try{
  raw=storage.getItem('brumes-v4');
  let world=raw?JSON.parse(raw):migrate(JSON.parse(storage.getItem('brumes-v1')));
  if(!world||world.version!==4||!Array.isArray(world.maps)||!world.maps.length)throw Error('Structure du monde invalide');
  const ids=new Set(),record=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  if(world.throwPresets!==undefined&&(!Array.isArray(world.throwPresets)||world.throwPresets.some(p=>!record(p)||typeof p.id!=='string'||!Array.isArray(p.layers))))throw Error('Presets d’effets invalides');
  if(world.schematics!==undefined&&(!Array.isArray(world.schematics)||world.schematics.some(s=>!record(s)||!Array.isArray(s.objects))))throw Error('Schémas invalides');
  if(world.builder!==undefined&&(!record(world.builder)||!Array.isArray(world.builder.slots)||world.builder.slots.length!==9||world.builder.slots.some(s=>!record(s))))throw Error('Inventaire invalide');
  for(const m of world.maps){
   if(!record(m)||typeof m.id!=='string'||ids.has(m.id)||!Number.isInteger(m.width)||!Number.isInteger(m.height)||m.width<1||m.height<1||(isInfiniteMap(m)?m.width!==INFINITE_MAP_SIZE||m.height!==INFINITE_MAP_SIZE:m.width>MAX_MAP||m.height>MAX_MAP)||!Array.isArray(m.objects))throw Error('Carte invalide');
   ids.add(m.id);
   const defaults=isInfiniteMap(m)?newInfiniteMap(m.id,String(m.name||'Monde')):newMap(m.id,String(m.name||'Carte'),m.width,m.height),objectIds=new Set();
   for(const o of m.objects){
    if(!record(o)||typeof o.id!=='string'||objectIds.has(o.id)||typeof o.type!=='string'||!Number.isFinite(o.x)||!Number.isFinite(o.y))throw Error('Élément invalide');
    objectIds.add(o.id);o.name=String(o.name||TYPES[o.type]||'Élément');
    if(o.type==='portal'&&o.portalConfig!==undefined){o.portalConfig=normalizePortalConfig(o.portalConfig);o.blocking=false;o.blocksSight=false;o.shadow=false;if(o.targetPortal!==undefined&&typeof o.targetPortal!=='string')clearPortalLink(o);}
    if(o.bars!==undefined&&(!Array.isArray(o.bars)||o.bars.some(b=>!record(b))))throw Error('Barres invalides');
   }
   for(const key of ['chunks','groups','fog']){if(m[key]===undefined)m[key]=defaults[key];if(!Array.isArray(m[key]))throw Error('Liste de carte invalide')}
   if(m.groups.some(g=>!record(g)||typeof g.id!=='string')||m.chunks.some(k=>typeof k!=='string')||m.fog.some(k=>typeof k!=='string'))throw Error('Calques invalides');
   for(const key of ['floor','lighting','camera']){if(m[key]===undefined)m[key]=defaults[key];if(!record(m[key]))throw Error('Paramètres de carte invalides')}
   if(m.naturalForest!==undefined&&(!record(m.naturalForest)||Object.entries(m.naturalForest).some(([k,v])=>!/^\d+,\d+$/.test(k)||v!==true&&(!Array.isArray(v)||v.some(id=>typeof id!=='string')))))throw Error('Index de forêt invalide');
   if(m.terrainGenerator!==undefined){if(!record(m.terrainGenerator)||!hasGeneratedTerrain(m))throw Error('Version de génération inconnue');m.terrainGenerator=normalizeGeneration(m.terrainGenerator);}
   if(isInfiniteMap(m)){m.chunks=[];m.extensions=[];}
   m.camera={...defaults.camera,...m.camera};m.lighting={...defaults.lighting,...m.lighting};
   for(const key of ['angle','tilt','zoom','panX','panY'])if(!Number.isFinite(m.camera[key]))m.camera[key]=defaults.camera[key];
   if(m.camera.fly&&!['x','y','z'].every(k=>Number.isFinite(m.camera.fly[k])))delete m.camera.fly;
   if(m.camera.anchor&&!['x','y','z'].every(k=>Number.isFinite(m.camera.anchor[k])))delete m.camera.anchor;
   if(isInfiniteMap(m)){m.camera.fly??=homeCamera(m);m.camera.fly.x=clamp(m.camera.fly.x,.5,m.width-.5);m.camera.fly.z=clamp(m.camera.fly.z,.5,m.height-.5);}
   if(m.effects!==undefined&&(!Array.isArray(m.effects)||m.effects.some(e=>!record(e))))throw Error('Effets invalides');
   if(m.blocks!==undefined&&(!record(m.blocks)||Object.values(m.blocks).some(c=>!record(c))))throw Error('Blocs invalides');
   m.notes=String(m.notes||'');
  }
  if(!ids.has(world.active))world.active=world.maps[0].id;
  world.log=Array.isArray(world.log)?world.log.filter(v=>record(v)&&typeof v.text==='string'):[];
  world.round=Number.isInteger(world.round)&&world.round>0?world.round:1;
  world.turn=Number.isInteger(world.turn)&&world.turn>=0?world.turn:0;
  return{world,canSave:true,recovered:false};
 }catch{
  let canSave=!raw;
  if(raw)try{const backup=storage.getItem('brumes-v4-recovery');if(backup===raw)canSave=true;else if(!backup){storage.setItem('brumes-v4-recovery',raw);canSave=storage.getItem('brumes-v4-recovery')===raw}}catch{}
  return{world:defaultWorld(),canSave,recovered:true};
 }
}

TYPES.block='Bloc';TYPES.build_door='Porte de construction';

// Frame zero is the front of the actor; angles are relative to its facing.
export function viewerFrame(o,viewer){let p=center(o),a=mod(bearing(viewer.x-p.x,viewer.y-p.y)-(o.facing||0)+(o.frameOffset||0)*Math.PI/180,TAU);return mod(Math.round(a/TAU*(o.frameCount||1)),o.frameCount||1)}
export function viewerImage(o,viewer){return o.frames?.[viewerFrame(o,viewer)]||o.imageId||null}
export function frameLabel(i,n){let degrees=mod(i*360/n,360),names={0:'Face',45:'Trois-quarts droit',90:'Profil droit',135:'Dos trois-quarts droit',180:'Dos',225:'Dos trois-quarts gauche',270:'Profil gauche',315:'Trois-quarts gauche'};return `${i+1} · ${names[degrees]||'Angle intermédiaire'} · ${Math.round(degrees*10)/10}°`}

export function actorCells(o){let w=Math.max(1,Math.min(12,Math.round(o.w||1))),d=Math.max(1,Math.min(12,Math.round(o.d||1)));let cells=[];for(let y=0;y<d;y++)for(let x=0;x<w;x++){let kind=o.occupancy?.[y*w+x]??1;if(kind)cells.push({x,y,kind})}return cells}
export function actorVolumes(o,map){let bottom=elevation(o,map),h=o.bodyHeight||o.height||1.8;return actorCells(o).map(c=>{let lift=c.kind===2?Math.min(o.underClearance??2.5,h):0;return{id:o.id,type:'actor-volume',x:o.x+c.x,y:o.y+c.y,w:1,d:1,facing:0,level:levelOf(o),baseZ:bottom+lift,height:Math.max(.01,h-lift),blocking:true}})}
function footprintParts(actor,x,y,z){if(!actor?.occupancy)return[{actor,x,y}];return actorCells(actor).map(c=>{let lift=c.kind===2?Math.min(actor.underClearance??2.5,actor.bodyHeight||actor.height||1.8):0;return{x:x+c.x,y:y+c.y,actor:{...actor,occupancy:null,w:1,d:1,voxelZ:z+lift,bodyHeight:Math.max(.01,(actor.bodyHeight||actor.height||1.8)-lift),_lift:lift}}})}
function movementObstacles(map,actor,objects){if(!actor?.occupancy)return objects;let ids=new Set(objects.map(o=>o.id));let extra=map.objects.filter(o=>character(o)&&o.id!==actor.id&&!ids.has(o.id)&&levelOf(o)===levelOf(actor));return extra.length?[...objects,...extra.flatMap(o=>actorVolumes(o,map))]:objects}
export function cellFree(map,x,y,actor,objects=obstacles(map,'blocking',levelOf(actor))){const shield=activeRiftProtection(map,levelOf(actor));if(shield&&!shield.shared&&shield.incoming!==false&&actor&&['enemy','npc'].includes(actor.type)){const from={...center(actor),z:elevation(actor,map)+.8},to={x:x+(actor.w||1)/2,y:y+(actor.d||1)/2,z:(actor.voxelZ??terrainHeight(map,x,y))+.8};if(!shieldContains(shield,from)&&shieldContains(shield,to))return false;}objects=movementObstacles(map,actor,objects);if(actor?.occupancy&&!validObject(map,{...actor,x,y}))return false;let z=actor?.voxelZ??terrainHeight(map,x,y);return footprintParts(actor,x,y,z).every(p=>cellFreeSingle(map,p.x,p.y,p.actor,objects)&&(!actor?.occupancy||p.actor._lift>0||!map.blocks||V.surfaceNear(map,p.x,p.y,z,.1)!==undefined))}
// Free volume is not the same as a walkable surface. Portal exits and
// vertical gravity must allow unsupported bodies, including large tokens.
export function actorSpaceFree(map,x,y,actor){
 if(!actor||!map.blocks||!Number.isFinite(actor.voxelZ))return false;
 const a={...actor,x,y,bodyHeight:actor.bodyHeight||actor.height||1.8};delete a.travelZ;
 if(!validObject(map,a)||a.voxelZ<minBlockHeight(map)||a.voxelZ+a.bodyHeight>maxBlockHeight(map))return false;
 const others=map.objects.filter(o=>character(o)&&o.id!==a.id&&levelOf(o)===levelOf(a)),objects=obstacles(map,'blocking',levelOf(a));
 const ids=new Set(objects.map(o=>o.id));for(const o of others)if(!ids.has(o.id))objects.push(...actorVolumes(o,map));
 const footprint=a.occupancy||a.w>1||a.d>1?footprintParts({...a,occupancy:a.occupancy||actorCells(a).map(c=>c.kind)},x,y,a.voxelZ):[{actor:a,x,y}];
 return footprint.length>0&&footprint.every(p=>cellFreeSingle(map,p.x,p.y,p.actor,objects,true));
}
export function stepFree(map,from,to,actor,objects=obstacles(map,'blocking',levelOf(actor))){const shield=activeRiftProtection(map,levelOf(actor));if(shield&&actor){const point=p=>({x:p.x+(actor.w||1)/2,y:p.y+(actor.d||1)/2,z:(p.z??terrainHeight(map,p.x,p.y))+.8});if(!shieldAllowsActor(shield,actor,point(from),point(to)))return false;}if(!actor?.occupancy)return stepFreeSingle(map,from,to,actor,objects);objects=movementObstacles(map,actor,objects);let z=to.z??actor.voxelZ??terrainHeight(map,to.x,to.y);if(!cellFree(map,to.x,to.y,{...actor,voxelZ:z},objects))return false;return footprintParts(actor,to.x,to.y,z).every(p=>{let dx=p.x-to.x,dy=p.y-to.y,lift=p.actor._lift||0;return stepFreeSingle(map,{...from,x:from.x+dx,y:from.y+dy,z:(from.z??actor.voxelZ??0)+lift},{...to,x:p.x,y:p.y,z:z+lift},p.actor,objects)})}

for(const [id,a] of Object.entries(ASSETS)){PROPS[id]=[a.name,a.w,a.d,a.height,'#ffffff'];TYPES[id]=a.name;}
CATEGORIES.push({id:'kenney-furniture',name:'Mobilier 3D · Kenney',types:Object.keys(ASSETS).filter(k=>ASSETS[k].pack==='furniture-kit')},{id:'kenney-town',name:'Village et nature 3D · Kenney',types:Object.keys(ASSETS).filter(k=>ASSETS[k].pack==='fantasy-town-kit')});

export {ASSETS};
