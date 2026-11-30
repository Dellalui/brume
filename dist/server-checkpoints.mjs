// Narrow checkpoint contracts shared by client and server; no state mutation.
import {safeKey} from './campaign-transfer.mjs';
function updateMap(world,mapId,edit){
 if(!world||!Array.isArray(world.maps))throw Error('Campagne absente');
 let found=false;const maps=world.maps.map(m=>{if(m.id!==mapId)return m;found=true;return edit(m);});
 if(!found)throw Error('Carte non sauvegardée : sauvegarde complète nécessaire');
 return {...world,maps};
}
export function cameraCheckpoint(world,mapId,camera){
 if(!camera||typeof camera!=='object'||Array.isArray(camera))throw Error('Caméra invalide');
 return updateMap(world,mapId,m=>({...m,camera}));
}
export function forestCheckpoint(world,mapId,patch){
 return updateMap(world,mapId,m=>{
  const e=patch?.expected,objects=patch?.objects,claims=patch?.claims;
  if(!e||m.objects.length!==e.length||(m.objects.at(-1)?.id??null)!==e.lastId||['buildRevision','forestBuildRevision','forestRevision','blockRevision'].some(k=>(m[k]||0)!==e[k]))throw Error('Forêt sauvegardée différente : sauvegarde complète nécessaire');
  if(!Array.isArray(objects)||!Array.isArray(claims)||!claims.length||!patch.revisions||typeof patch.camera!=='object')throw Error('Journal de forêt invalide');
  const ids=new Set(m.objects.map(o=>o.id));
  for(const o of objects){if(o?.type!=='tree'||!o.naturalTreeSite||typeof o.id!=='string'||ids.has(o.id))throw Error('Ajout de forêt invalide');ids.add(o.id);}
  const naturalForest={...m.naturalForest};
  for(const [k,value] of claims){if(!safeKey(k)||!/^\d+,\d+$/.test(k)||value!==true&&(!Array.isArray(value)||value.some(x=>typeof x!=='string')))throw Error('Parcelle de forêt invalide');naturalForest[k]=value;}
  const revisions={};for(const k of ['buildRevision','forestBuildRevision','forestRevision'])if(Object.hasOwn(patch.revisions,k))revisions[k]=patch.revisions[k];
  return {...m,...revisions,objects:m.objects.concat(objects),naturalForest,camera:patch.camera};
 });
}
export function validateDelta(delta,depth=0){
 if(delta===null)return;
 if(depth>96||!delta||typeof delta!=='object')throw Error('Delta invalide');
 if(delta.kind==='replace'){if(!Object.hasOwn(delta,'value'))throw Error('Valeur de delta absente');return;}
 if(!['object','array','keyed'].includes(delta.kind)||!Array.isArray(delta.edits))throw Error('Delta invalide');
 if(delta.kind==='keyed'){if(!Array.isArray(delta.order)||delta.order.some(k=>!safeKey(k))||new Set(delta.order).size!==delta.order.length)throw Error('Ordre invalide');}
 else if(!Array.isArray(delta.removed)||delta.removed.some(k=>!safeKey(k)))throw Error('Suppression invalide');
 if(delta.kind==='array'&&(!Number.isInteger(delta.length)||delta.length<0||delta.length>1000000))throw Error('Longueur invalide');
 const keys=new Set();
 for(const entry of delta.edits){if(!Array.isArray(entry)||entry.length!==2||!safeKey(entry[0])||keys.has(entry[0]))throw Error('Clé de delta invalide');if(delta.kind==='array'&&(!/^(0|[1-9]\d*)$/.test(entry[0])||Number(entry[0])>=delta.length))throw Error('Indice de delta invalide');keys.add(entry[0]);validateDelta(entry[1],depth+1);}
}
