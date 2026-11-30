import {DatabaseSync} from 'node:sqlite';
import {serialize,deserialize} from 'node:v8';
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {partition,assemble,equalStorageValue} from '../dist/world-storage.mjs';
import {applySnapshotDelta} from '../dist/snapshot-delta.mjs';
import {cameraCheckpoint,forestCheckpoint,validateDelta} from '../dist/server-checkpoints.mjs';
import {validateWorld,validateCampaign,campaignImageIds,validateImageData,buildCampaignBundle,MAX_CAMPAIGN_BYTES,safeKey} from '../dist/campaign-transfer.mjs';
export class StorageError extends Error{constructor(status,message){super(message);this.status=status;}}
const bad=message=>new StorageError(400,message);
function imageBytes(data){
 validateImageData(data);
 const [,mime,encoded]=/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(data),bytes=Buffer.from(encoded,'base64');
 if(bytes.toString('base64')!==encoded)throw bad('Encodage image invalide');
 if(mime==='image/png'&&!bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))||mime==='image/jpeg'&&(bytes[0]!==255||bytes[1]!==216)||mime==='image/webp'&&(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'))throw bad('Signature image invalide');
 return {mime,bytes,hash:createHash('sha256').update(bytes).digest('hex')};
}
function validId(id){if(!safeKey(id)||!id||id.length>200)throw bad('Identifiant image invalide');}
export function createSQLiteStorage(directory){
 const dir=resolve(directory),assets=join(dir,'images'),backups=join(dir,'backups');
 for(const p of [dir,assets,backups])mkdirSync(p,{recursive:true,mode:0o700});
 const db=new DatabaseSync(join(dir,'brume.sqlite'));
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;');
 db.exec('CREATE TABLE IF NOT EXISTS meta(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL,format INTEGER NOT NULL) STRICT; INSERT OR IGNORE INTO meta VALUES(1,0,1); CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,payload BLOB NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS images(id TEXT PRIMARY KEY,hash TEXT NOT NULL,mime TEXT NOT NULL) STRICT;');
 const meta=db.prepare('SELECT revision,format FROM meta WHERE id=1'),all=db.prepare('SELECT id,payload FROM records'),getImageRow=db.prepare('SELECT hash,mime FROM images WHERE id=?'),putImageRow=db.prepare('INSERT INTO images(id,hash,mime) VALUES(?,?,?)'),put=db.prepare('INSERT INTO records(id,payload) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload'),drop=db.prepare('DELETE FROM records WHERE id=?'),advance=db.prepare('UPDATE meta SET revision=revision+1 WHERE id=1');
 let revision=-1,records,world;
 function refresh(){
  const m=meta.get();if(m.format!==1)throw Error('Version SQLite inconnue');
  if(revision!==m.revision){records=new Map(all.all().map(r=>[r.id,deserialize(r.payload)]));world=assemble([...records.values()]);revision=m.revision;}
 }
 refresh();
 function check(expected){refresh();if(!Number.isSafeInteger(expected)||expected!==revision)throw new StorageError(409,'Révision serveur différente : exportez vos modifications et rechargez');}
 function getImage(id){validId(id);const row=getImageRow.get(id);if(!row)return null;if(!/^[a-f0-9]{64}$/.test(row.hash)||!['image/png','image/jpeg','image/webp'].includes(row.mime))throw Error('Index image corrompu');const bytes=readFileSync(join(assets,row.hash));if(createHash('sha256').update(bytes).digest('hex')!==row.hash)throw Error('Image stockée corrompue');return 'data:'+row.mime+';base64,'+bytes.toString('base64');}
 function prepareImage(id,data){
  validId(id);const image=imageBytes(data),old=getImageRow.get(id);
  if(old&&(old.hash!==image.hash||old.mime!==image.mime))throw new StorageError(409,'Identifiant image déjà utilisé : '+id);
  const path=join(assets,image.hash);
  if(!existsSync(path)){const temp=path+'.'+randomBytes(8).toString('hex')+'.tmp';writeFileSync(temp,image.bytes,{flag:'wx',mode:0o600,flush:true});renameSync(temp,path);}
  else if(createHash('sha256').update(readFileSync(path)).digest('hex')!==image.hash)throw Error('Ressource corrompue');
  return {id,hash:image.hash,mime:image.mime,existing:!!old};
 }
 function saveImage(id,data){const image=prepareImage(id,data);if(!image.existing)putImageRow.run(id,image.hash,image.mime);return {ok:true};}
 function commit(next,expected,prepared=[]){
  validateWorld(next);const nextRecords=partition(next),pending=new Set(prepared.map(i=>i.id));
  for(const id of campaignImageIds(next))if(!pending.has(id)&&!getImageRow.get(id))throw bad('Image personnelle absente : '+id);
  db.exec('BEGIN IMMEDIATE');
  let changed=0,removed=0;
  try{
   check(expected);
   for(const image of prepared){const old=getImageRow.get(image.id);if(!old)putImageRow.run(image.id,image.hash,image.mime);else if(old.hash!==image.hash||old.mime!==image.mime)throw new StorageError(409,'Conflit de ressource');}
   for(const [id,r] of nextRecords)if(!records.has(id)||!equalStorageValue(records.get(id),r)){put.run(id,serialize(r));changed++;}
   for(const id of records.keys())if(!nextRecords.has(id)){drop.run(id);removed++;}
   if(changed||removed||prepared.length)advance.run();
   db.exec('COMMIT');revision=meta.get().revision;records=nextRecords;world=next;
   return {revision,changed,removed};
  }catch(error){db.exec('ROLLBACK');throw error;}
 }
 return {load(){refresh();return {world,revision};},save(body){check(body.expected);
  const full=Object.hasOwn(body,'world'),diff=Object.hasOwn(body,'delta');if(full===diff||diff&&!world)throw bad('Sauvegarde invalide');
  if(diff){validateDelta(body.delta);if(body.delta===null)return {revision,changed:0,removed:0};}
  return commit(full?body.world:applySnapshotDelta(world,body.delta),body.expected);},
 camera(body){check(body.expected);return commit(cameraCheckpoint(world,body.mapId,body.camera),body.expected);},
 forest(body){check(body.expected);return commit(forestCheckpoint(world,body.mapId,body.patch),body.expected);},
 getImage,saveImage,
 async importCampaign(bundle,expected){
  check(expected);validateCampaign(bundle);
  // Keep the previous campaign intact on invalid input, or if a backup cannot
  // be written. Images are immutable; orphan files after errors are harmless.
  const prepared=bundle.images.map(i=>prepareImage(i.id,i.data));
  if(world){
   const previous=world,backup=JSON.stringify(await buildCampaignBundle(previous,getImage));
   if(Buffer.byteLength(backup)>MAX_CAMPAIGN_BYTES)throw bad('Sauvegarde précédente trop grande : remplacement refusé');
   const path=join(backups,'campaign-'+expected+'-'+randomBytes(8).toString('hex')+'.json'),temp=path+'.tmp';
   writeFileSync(temp,backup,{flag:'wx',mode:0o600,flush:true});renameSync(temp,path);
  }
  return commit(bundle.world,expected,prepared);
 },close(){db.close();}};
}
