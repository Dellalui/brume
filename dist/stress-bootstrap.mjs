import {createStressWorld,stressProfile,stressTreeMode,stressVideo,stressManifest,createStressMemoryStorage} from './stress-world.mjs';
import {readStressGraphics} from './local-graphics-presets.mjs';
import {createWorkerWorldStorage} from './world-save-client.mjs';
import {createWorldStorage} from './world-storage.mjs';
import {moduleWorkerURL} from './module-worker-url.mjs';
import {nexusMode} from './nexus-mode.mjs';
export function startStressLab(params){
 const started=performance.now(),profile=stressProfile(params.get('profile')),errors=[];
 const note=(type,error)=>{if(errors.length<100)errors.push({type,at:performance.now(),message:String(error?.message||error||type),stack:error?.stack||null});};
 window.addEventListener('error',e=>note('javascript',e.error||e.message));
 window.addEventListener('unhandledrejection',e=>note('promise',e.reason));
 document.getElementById('map')?.addEventListener('webglcontextlost',()=>note('webglcontextlost','Contexte WebGL perdu'));
 const databaseName='brumes-stress-v1-'+(globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2));
 const factory=()=>{const worker=new Worker(moduleWorkerURL('stress-save-worker.mjs'),{type:'module'});worker.postMessage({init:true,databaseName});return worker;};
 const storage=createWorkerWorldStorage(indexedDB,{factory,fallbackFactory:()=>createWorldStorage(indexedDB,{databaseName})});storage.kind='stress';
 const graphics=readStressGraphics(stressVideo(profile),params,profile==='standard'?'high':'custom');
 const trees=stressTreeMode(params.get('trees'));const world=createStressWorld(profile,{trees}),manifest=stressManifest(world),images=new Map(),settingsStorage=createStressMemoryStorage({'brumes-settings-v1':JSON.stringify({video:graphics.video,audio:{sound:false,ambience:false,shake:false}})});
 const stress={started,profile,trees,graphics,nexus:nexusMode(params.get('nexus')),manifest,settingsStorage,errors,auto:params.get('run')!=='0',loops:params.get('loops')==='3'?3:1,stage:'initialisation',running:false,frames:0,signal:null,note};
 // No catalog, project token, personal image store or campaign DB is opened.
 globalThis.brumesStress=stress;globalThis.brumesProject=null;globalThis.brumesWorldStorage=storage;
 globalThis.brumesImageStorage={get:async id=>images.get(id)||null,put:async(id,value)=>images.set(id,value)};
 globalThis.brumesLoadedWorld={world,canSave:true,recovered:false};
 window.addEventListener('pagehide',()=>{storage.dispose();try{indexedDB.deleteDatabase(databaseName);}catch{}},{once:true});
 return stress;
}
