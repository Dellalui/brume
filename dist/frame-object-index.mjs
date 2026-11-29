// One authoritative classification pass per render. Objects remain mutable
// (movement, inspector edits, forest promotion and undo), so revisions alone
// are not sufficient to cache membership. Keep the buffers, not stale facts.
export function createFrameObjectIndex({character,hasBlockForm,isLiquid}){
 const byId=new Map(),models=[],actors=[],effects=[],resident=[];
 function reset(objects,images){
  byId.clear();models.length=actors.length=effects.length=resident.length=0;
  for(const o of objects){
   byId.set(o.id,o);
   if(character(o))actors.push(o);
   const effect=!!(o.effect?.kind||o.aura?.enabled);
   if(effect)effects.push(o);
   if(o.type==='block'&&((!hasBlockForm(o)&&!images.get(o.imageId)&&!effect)||isLiquid(o.material)))continue;
   models.push(o);
  }
 }
 return {byId,models,actors,effects,resident,reset};
}
