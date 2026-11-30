import {validProjectId} from './project-profiles.mjs';
export const PROJECT_SESSION_KEY='brume-project-demo-session',PROJECT_SELECTION_KEY='brume-project-selection';
export const serverProjectMode=()=>!!document.querySelector('meta[name="brume-storage"][content="server"]');
export function readProjectSession(server){
 try{const s=JSON.parse(sessionStorage.getItem(PROJECT_SESSION_KEY)||'null');return s&&s.server===server?s:null;}catch{return null;}
}
export function storeProjectSession(s){sessionStorage.setItem(PROJECT_SESSION_KEY,JSON.stringify(s));sessionStorage.removeItem(PROJECT_SELECTION_KEY);}
export function clearProjectSession(){sessionStorage.removeItem(PROJECT_SESSION_KEY);sessionStorage.removeItem(PROJECT_SELECTION_KEY);}
export function selectProject(id){if(!validProjectId(id))throw Error('Projet invalide');sessionStorage.setItem(PROJECT_SELECTION_KEY,id);location.assign('./index.html?workspace=1');}
export function createProjectAPI({token,baseURL=globalThis.location?.origin,fetchImpl=globalThis.fetch}={}){
 async function request(path,method='GET',body,auth=token){
  const response=await fetchImpl(new URL('/api/projects/'+path,baseURL),{method,headers:{Authorization:'Bearer '+auth,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(120000)});
  const result=await response.json();if(!response.ok){const e=Error(result.error||'Erreur serveur');e.status=response.status;throw e;}return result;
 }
 return {login:(profile,password,key)=>request('login','POST',{profile,password},key),logout:()=>request('logout','POST'),list:()=>request('list'),get:id=>request(id),create:(name,bundle)=>request('create','POST',{name,bundle}),share:(id,target,enabled)=>request(id+'/share','POST',{target,enabled})};
}
