export function createPlayAPI({token,projectId=null,baseURL=globalThis.location?.origin,fetchImpl=globalThis.fetch}={}){
 const base=projectId?'/api/projects/'+encodeURIComponent(projectId)+'/play/':'/api/guest/';
 return async (action,body={},method='POST')=>{
  const response=await fetchImpl(new URL(base+action,baseURL),{method,headers:{Authorization:'Bearer '+token,...(method==='POST'?{'Content-Type':'application/json'}:{})},body:method==='POST'?JSON.stringify(body):undefined,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(action==='sync'?120000:10000)});
  const result=await response.json();if(!response.ok){const e=Error(result.error||'Erreur de session');e.status=response.status;throw e;}return result;
 };
}
