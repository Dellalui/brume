// A Pages deployment versions the full worker module graph in a directory.
// Document import maps are not applied inside a dedicated module worker.
// Development and unversioned local releases still use the normal files.
export function moduleWorkerURL(name,base=import.meta.url){
 const url=new URL(base),revision=url.searchParams.get('v');
 if(/^[a-f0-9]{7,64}$/.test(revision||''))return new URL('./_workers/'+revision+'/'+name,url);
 return new URL('./'+name,url);
}
