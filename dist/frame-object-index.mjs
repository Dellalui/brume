// The editor's structural revisions cover static-object edits. Natural
// forest promotion is append-only and increments both build revisions.
// Unversioned callers retain the conservative mutable per-frame scan.
const CELL=16,MAX_CELLS=64;
const isStaticTree=o=>o.type==='tree'&&!!o.naturalTreeSite&&!o.effect?.kind&&!o.aura?.enabled&&!o.light;
export function createFrameObjectIndex({character,hasBlockForm,isLiquid}){
 const byId=new Map(),models=[],actors=[],effects=[],resident=[],dynamic=[],dynamicModels=[],trees=[],overflow=[],bins=new Map(),candidates=[],merged=[];
 let previous=null,queryRegion=null,queryValid=false,fullBuilds=0,appended=0,impactReuses=0,treeCandidates=0,dynamicVisits=0;
 function classify(o,out){
  byId.set(o.id,o);
  if(character(o))actors.push(o);
  const effect=!!(o.effect?.kind||o.aura?.enabled);
  if(effect)effects.push(o);
  if(o.type==='block'&&((!hasBlockForm(o)&&!imagesForFrame.get(o.imageId)&&!effect)||isLiquid(o.material)))return;
  out.push(o);
 }
 let imagesForFrame;
 function insert(o,rank){
  if(!isStaticTree(o)){dynamic.push({o,rank});return;}
  const entry={o,rank};trees.push(entry);byId.set(o.id,o);
  const w=o.w||1,d=o.d||1,x=o.x+w/2,y=o.y+d/2,r=Math.hypot(w,d)/2;
  const x0=Math.floor((x-r)/CELL),x1=Math.floor((x+r)/CELL),y0=Math.floor((y-r)/CELL),y1=Math.floor((y+r)/CELL);
  if(![x0,x1,y0,y1].every(Number.isSafeInteger)||(x1-x0+1)*(y1-y0+1)>MAX_CELLS){overflow.push(entry);return;}
  for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){
   const k=cx+','+cy;let list=bins.get(k);if(!list)bins.set(k,list=[]);list.push(entry);
  }
 }
 function clearIndex(){
  byId.clear();dynamic.length=trees.length=overflow.length=candidates.length=0;bins.clear();queryValid=false;queryRegion=null;previous=null;
 }
 function reset(objects,images,stamp=null){
  imagesForFrame=images;models.length=actors.length=effects.length=resident.length=dynamicModels.length=merged.length=0;dynamicVisits=treeCandidates=0;
  if(!stamp){clearIndex();for(const o of objects){classify(o,models);dynamicVisits++;}return;}
  const {map,epoch}=stamp,build=map.buildRevision||0,forest=map.forestBuildRevision||0,block=map.blockRevision||0;
  const stable=previous?.map===map&&previous.objects===objects&&previous.epoch===epoch&&previous.block===block;
  const edit=stamp.impactEdit,impactUnchanged=previous?.map===map&&previous.objects===objects&&previous.length===objects.length&&edit?.impactOnly&&edit.map===map&&edit.previousObjects===objects&&edit.from===previous.epoch&&edit.to===epoch&&edit.previousBuildRevision===previous.build&&edit.buildRevision===build&&edit.previousBlockRevision===previous.block&&edit.blockRevision===block&&previous.forest===forest&&edit.changes.objects.length===0&&Array.isArray(edit.changes.treesCut)&&edit.changes.treesCut.length===0;
  if(impactUnchanged){previous={...previous,epoch,build,block};impactReuses++;}
  const unchanged=impactUnchanged||stable&&previous.build===build&&previous.forest===forest&&previous.length===objects.length;
  if(!unchanged){
   const added=stable?objects.length-previous.length:0;
   let append=stable&&added>0&&build>previous.build&&build-previous.build<=added&&forest-previous.forest===build-previous.build;
   if(append)for(let i=previous.length;i<objects.length;i++)if(!isStaticTree(objects[i])){append=false;break;}
   if(append){for(let i=previous.length;i<objects.length;i++)insert(objects[i],i);appended+=added;}
   else{clearIndex();for(let i=0;i<objects.length;i++)insert(objects[i],i);fullBuilds++;}
   previous={map,objects,epoch,build,forest,block,length:objects.length};queryValid=false;
  }
  // Actors, effects, non-natural decor and block forms are intentionally
  // refreshed every frame; their fields may be mutated without a revision.
  for(const entry of dynamic){dynamicVisits++;const n=models.length;classify(entry.o,models);if(models.length!==n)dynamicModels.push(entry);}
 }
 function modelsFor(region){
  if(!previous)return models;
  if(!queryValid||queryRegion!==region){
   candidates.length=0;
   const b=region?.objectBounds;
   if(!b){for(const e of trees)candidates.push(e);}
   else{
    const x0=Math.floor(b.x0/CELL),x1=Math.floor(b.x1/CELL),y0=Math.floor(b.y0/CELL),y1=Math.floor(b.y1/CELL);
    if(![x0,x1,y0,y1].every(Number.isSafeInteger)||(x1-x0+1)*(y1-y0+1)>bins.size*4+64){
     for(const e of trees)if(region.object(e.o))candidates.push(e);
    }else{
     const seen=new Set();
     const add=e=>{if(!seen.has(e)&&region.object(e.o)){seen.add(e);candidates.push(e);}};
     for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++)for(const e of bins.get(cx+','+cy)||[])add(e);
     for(const e of overflow)add(e);
     candidates.sort((a,b)=>a.rank-b.rank);
    }
   }
   queryRegion=region;queryValid=true;
  }
  treeCandidates=candidates.length;merged.length=0;
  let i=0,j=0;
  while(i<dynamicModels.length||j<candidates.length){
   if(j>=candidates.length||i<dynamicModels.length&&dynamicModels[i].rank<candidates[j].rank)merged.push(dynamicModels[i++].o);
   else merged.push(candidates[j++].o);
  }
  return merged;
 }
 return {byId,models,actors,effects,resident,reset,modelsFor,stats:()=>({objectIndexBuilds:fullBuilds,objectIndexForestAppends:appended,objectIndexImpactReuses:impactReuses,objectIndexStaticTrees:trees.length,objectIndexTreeCandidates:treeCandidates,objectIndexDynamicVisits:dynamicVisits})};
}
