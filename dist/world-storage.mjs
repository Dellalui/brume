import {capture} from './history.mjs';
import {packWorldVoxelChunks,restoreWorldVoxelChunk} from './voxel-palette.mjs';
const fields=['blocks','blockHeights','blockGroups','ground','terrain','floor','naturalForest'];
export function partition(world){const records=new Map(),add=(mapId,field,key,value)=>records.set(JSON.stringify([mapId,field,key]),{mapId,field,key,value});
 const {maps,...root}=world;add(null,'world','',{...root,mapIds:maps.map(m=>m.id)});
 for(const map of maps){const head={...map,objectIds:map.objects.map(o=>o.id),recordFields:fields.filter(f=>map[f]!==undefined)};delete head.objects;for(const f of fields)delete head[f];add(map.id,'head','',head);for(const o of map.objects)add(map.id,'objects',o.id,o);const packed=map.terrainGenerator?.treeMode==='blocks'?packWorldVoxelChunks(map):null;if(packed)for(const [k,v]of packed)add(map.id,'voxelChunks',k,v);for(const f of fields)if(map[f]&&!(packed&&(f==='blocks'||f==='blockHeights')))for(const[k,v]of Object.entries(map[f]))add(map.id,f,k,v)}return records;
}
export function assemble(records){const root=records.find(r=>r.field==='world'&&r.mapId===null)?.value;if(!root)return null;const {mapIds,...world}=root,maps=new Map();for(const r of records)if(r.field==='head')maps.set(r.mapId,{...r.value,objects:[],...Object.fromEntries((r.value.recordFields||fields).map(f=>[f,{}]))});
 const objects=new Map();for(const r of records){const map=maps.get(r.mapId);if(!map)continue;if(r.field==='objects')objects.set(JSON.stringify([r.mapId,r.key]),r.value);else if(r.field==='voxelChunks')restoreWorldVoxelChunk(map,r.key,r.value);else if(fields.includes(r.field))map[r.field][r.key]=r.value}
 world.maps=mapIds.map(id=>{const m=maps.get(id);if(!m)throw Error('Carte sauvegardée manquante');m.objects=m.objectIds.map(oid=>objects.get(JSON.stringify([id,oid])));if(m.objects.some(o=>!o))throw Error('Objet sauvegardé manquant');delete m.objectIds;delete m.recordFields;return m});return world;
}
// Detached worker messages are already point-in-time snapshots. Compare
// plain record trees by value rather than reference; otherwise every
// unchanged tree graph would be written again after structured cloning.
// Unknown non-plain values conservatively count as changed.
export function equalStorageValue(a,b){
 if(Object.is(a,b))return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 if(ArrayBuffer.isView(a)||ArrayBuffer.isView(b)){if(a.constructor!==b.constructor||a.length!==b.length||!Number.isInteger(a.length))return false;for(let i=0;i<a.length;i++)if(!Object.is(a[i],b[i]))return false;return true;}
 const aa=Array.isArray(a),ab=Array.isArray(b);
 if(aa!==ab||aa&&a.length!==b.length)return false;
 if(!aa&&(![Object.prototype,null].includes(Object.getPrototypeOf(a))||![Object.prototype,null].includes(Object.getPrototypeOf(b))))return false;
 const ak=Object.keys(a),bk=Object.keys(b);
 if(ak.length!==bk.length)return false;
 for(const k of ak)if(!Object.hasOwn(b,k)||!equalStorageValue(a[k],b[k]))return false;
 return true;
}
export function createWorldStorage(indexedDB,{detached=false,databaseName='brumes-world-records'}={}){
 let previous=new Map(),initialized=false,chain=Promise.resolve();const db=new Promise((resolve,reject)=>{const r=indexedDB.open(databaseName,1);r.onupgradeneeded=()=>r.result.createObjectStore('records');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
 const readRecords=async()=>{const d=await db;return new Promise((resolve,reject)=>{const r=d.transaction('records').objectStore('records').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})};
 const seed=records=>{if(!initialized){previous=new Map(records.map(r=>[JSON.stringify([r.mapId,r.field,r.key]),r]));initialized=true}};
 return {async load(){const records=await readRecords(),world=assemble(records);seed(records);return world},save(world){
  const snapshot=detached?world:capture(world);const write=async()=>{const d=await db;if(!initialized)seed(await readRecords());const next=partition(snapshot),changes=[],removed=[];for(const[k,r]of next){const old=previous.get(k);if(!old||((detached||r.field==='voxelChunks')?!equalStorageValue(old.value,r.value):old.value!==r.value&&(r.field!=='world'&&r.field!=='head'||JSON.stringify(old.value)!==JSON.stringify(r.value))))changes.push([k,r])}for(const k of previous.keys())if(!next.has(k))removed.push(k);
   if(changes.length||removed.length)await new Promise((resolve,reject)=>{const tx=d.transaction('records','readwrite'),store=tx.objectStore('records');for(const[k,r]of changes)store.put(r,k);for(const k of removed)store.delete(k);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error)});previous=next;return{changed:changes.length,removed:removed.length};
  };chain=chain.catch(()=>{}).then(write);return chain;
 },saveCamera(mapId,camera){
  // Read the actual persisted header inside a single read/write transaction.
  // Never recreate deleted maps or overwrite any unrelated world records.
  const snapshot=detached?camera:capture(camera),key=JSON.stringify([mapId,'head','']);
  const write=async()=>{const d=await db;if(!initialized)seed(await readRecords());let next=null,changed=0;
   await new Promise((resolve,reject)=>{const tx=d.transaction('records','readwrite'),store=tx.objectStore('records'),r=store.get(key);
    r.onsuccess=()=>{const old=r.result;if(!old)return;
     if(equalStorageValue(old.value.camera,snapshot)){next=old;return;}
     next={...old,value:{...old.value,camera:snapshot}};store.put(next,key);changed=1;
    };tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
   });
   if(!next)throw Error('Carte non sauvegardée : sauvegarde complète nécessaire');
   previous.set(key,next);return {changed,removed:0};
  };chain=chain.catch(()=>{}).then(write);return chain;
 },saveForest(mapId,patch){
  const snapshot=detached?patch:capture(patch),key=JSON.stringify([mapId,'head','']);
  const write=async()=>{const d=await db;if(!initialized)seed(await readRecords());const changed=[];let failure=null;
   await new Promise((resolve,reject)=>{const tx=d.transaction('records','readwrite'),store=tx.objectStore('records'),r=store.get(key);
    r.onsuccess=()=>{try{
     const old=r.result,h=old?.value,e=snapshot.expected,objects=snapshot.objects,claims=snapshot.claims;
     if(!h||!e||!Array.isArray(h.objectIds)||h.objectIds.length!==e.length||(h.objectIds.at(-1)??null)!==e.lastId||['buildRevision','forestBuildRevision','forestRevision','blockRevision'].some(k=>(h[k]||0)!==e[k]))throw Error('Forêt sauvegardée différente : sauvegarde complète nécessaire');
     if(!Array.isArray(objects)||!Array.isArray(claims)||!claims.length)throw Error('Journal de forêt invalide');
     const ids=new Set(h.objectIds),newIds=[];
     for(const o of objects){if(o?.type!=='tree'||!o.naturalTreeSite||typeof o.id!=='string'||ids.has(o.id))throw Error('Ajout de forêt invalide');ids.add(o.id);newIds.push(o.id);}
     for(const [k,value]of claims)if(typeof k!=='string'||value!==true&&!Array.isArray(value))throw Error('Parcelle de forêt invalide');
     const revisions={};for(const k of ['buildRevision','forestBuildRevision','forestRevision'])if(Object.hasOwn(snapshot.revisions,k))revisions[k]=snapshot.revisions[k];
     const recordFields=[...new Set([...(h.recordFields||fields),'naturalForest'])];
     const next={...old,value:{...h,...revisions,recordFields,objectIds:h.objectIds.concat(newIds),camera:snapshot.camera}};
     const put=(k,r)=>{store.put(r,k);changed.push([k,r]);};
     put(key,next);for(const o of objects)put(JSON.stringify([mapId,'objects',o.id]),{mapId,field:'objects',key:o.id,value:o});
     for(const [k,value]of claims)put(JSON.stringify([mapId,'naturalForest',k]),{mapId,field:'naturalForest',key:k,value});
    }catch(error){failure=error;tx.abort();}};
    tx.oncomplete=resolve;tx.onabort=()=>reject(failure||tx.error||Error('Journal de forêt annulé'));tx.onerror=()=>reject(failure||tx.error);
   });
   for(const [k,r]of changed)previous.set(k,r);return {changed:changed.length,removed:0};
  };chain=chain.catch(()=>{}).then(write);return chain;
 }};
}
