// Deliberately fictitious identities. These are not real user credentials.
export const DEMO_PROFILES=Object.freeze([{id:'alice',name:'Alice'},{id:'bob',name:'Bob'}].map(Object.freeze));
export const DEMO_PASSWORD='demo';
export const profileFor=id=>DEMO_PROFILES.find(p=>p.id===id)||null;
export const validProjectId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
export function projectName(value){if(typeof value!=='string'||!value.trim()||value.trim().length>100)throw Error('Nom de projet invalide (1 à 100 caractères)');return value.trim();}
export function requireProfile(id){if(!profileFor(id))throw Error('Profil de démonstration inconnu');return id;}
export function randomProjectId(){
 const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const s=Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');return s.slice(0,8)+'-'+s.slice(8,12)+'-'+s.slice(12,16)+'-'+s.slice(16,20)+'-'+s.slice(20);
}
export function localProjectNames(id){
 if(!validProjectId(id))throw Error('Projet invalide');
 return {world:'brume-project-world-'+id,images:'brume-project-images-'+id};
}
export function projectRole(project,profile){return project?.owner===profile?'owner':project?.sharedWith?.includes(profile)?'editor':null;}
