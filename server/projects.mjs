import {DatabaseSync} from 'node:sqlite';
import {randomUUID,randomBytes} from 'node:crypto';
import {mkdirSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createSQLiteStorage,StorageError} from './storage.mjs';
import {DEMO_PASSWORD,profileFor,requireProfile,projectName,validProjectId} from '../dist/project-profiles.mjs';
import {validateCampaign} from '../dist/campaign-transfer.mjs';

export function createProjectService(directory){
 const root=resolve(directory,'projects');mkdirSync(root,{recursive:true,mode:0o700});
 const db=new DatabaseSync(join(root,'catalog.sqlite'));db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,name TEXT NOT NULL,owner TEXT NOT NULL,created INTEGER NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS shares(project_id TEXT NOT NULL REFERENCES projects(id),profile TEXT NOT NULL,PRIMARY KEY(project_id,profile)) STRICT;');
 const sessions=new Map(),stores=new Map(),ttl=8*60*60*1000;
 const row=db.prepare('SELECT * FROM projects WHERE id=?'),shares=db.prepare('SELECT profile FROM shares WHERE project_id=? ORDER BY profile');
 function login(profile,password){
  if(!profileFor(profile)||password!==DEMO_PASSWORD)throw new StorageError(401,'Profil ou mot de passe de démonstration incorrect');
  for(const [key,s]of sessions)if(s.expires<=Date.now())sessions.delete(key);
  if(sessions.size>=500)throw new StorageError(429,'Trop de sessions de démonstration');
  const token=randomBytes(32).toString('hex'),session={token,profile,expires:Date.now()+ttl};sessions.set(token,session);return session;
 }
 function session(auth){
  const token=typeof auth==='string'&&auth.startsWith('Bearer ')?auth.slice(7):'',s=sessions.get(token);
  if(!s||s.expires<=Date.now()){sessions.delete(token);throw new StorageError(401,'Session expirée : reconnectez-vous');}return s;
 }
 function logout(token){sessions.delete(token);return {ok:true};}
 function describe(r,profile){
  const sharedWith=shares.all(r.id).map(x=>x.profile),role=r.owner===profile?'owner':sharedWith.includes(profile)?'editor':null;
  if(!role)throw new StorageError(404,'Projet inaccessible');
  return {...r,sharedWith,role};
 }
 function get(profile,id){
  requireProfile(profile);const r=validProjectId(id)?row.get(id):null;if(!r)throw new StorageError(404,'Projet inaccessible');return describe(r,profile);
 }
 function list(profile){
  requireProfile(profile);
  return db.prepare('SELECT DISTINCT p.* FROM projects p LEFT JOIN shares s ON s.project_id=p.id WHERE p.owner=? OR s.profile=? ORDER BY p.created DESC').all(profile,profile).map(r=>describe(r,profile));
 }
 async function create(profile,name,bundle){
  requireProfile(profile);name=projectName(name);validateCampaign(bundle);
  if(db.prepare('SELECT count(*) AS n FROM projects WHERE owner=?').get(profile).n>=100)throw new StorageError(400,'Limite de 100 projets par profil de démonstration');
  const id=randomUUID(),dir=join(root,id),store=createSQLiteStorage(dir);
  try{await store.importCampaign(bundle,0);db.prepare('INSERT INTO projects(id,name,owner,created) VALUES(?,?,?,?)').run(id,name,profile,Date.now());stores.set(id,store);return get(profile,id);}
  catch(error){store.close();rmSync(dir,{recursive:true,force:true});throw error;}
 }
 function share(profile,id,target,enabled){
  const p=get(profile,id);if(p.role!=='owner')throw new StorageError(403,'Seul le propriétaire peut gérer le partage');
  requireProfile(target);if(target===profile||typeof enabled!=='boolean')throw new StorageError(400,'Partage invalide');
  if(enabled)db.prepare('INSERT OR IGNORE INTO shares VALUES(?,?)').run(id,target);
  else db.prepare('DELETE FROM shares WHERE project_id=? AND profile=?').run(id,target);
  return get(profile,id);
 }
 function storage(profile,id){get(profile,id);if(!stores.has(id))stores.set(id,createSQLiteStorage(join(root,id)));return stores.get(id);}
 return {login,session,logout,list,get,create,share,storage,close(){for(const store of stores.values())store.close();sessions.clear();db.close();}};
}
