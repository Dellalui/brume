// Renderer-local policy. No world/save field or permission changes.
// An explicit OFF is a diagnostic escape hatch; all other values default ON.
export function nexusMode(value){return value==='off'?'off':'on';}
export function resolveNexusMode({override,stressMode,search=''}={}){
 if(override==='on'||override==='off')return override;
 if(stressMode==='on'||stressMode==='off')return stressMode;
 return nexusMode(new URLSearchParams(search).get('nexus'));
}

// Independent switch for A/B against Nexus 04, without losing its cache.
export function resolveTrinityMode(search=''){return new URLSearchParams(search).get('trinity')==='off'?'off':'on';}

// Flow is a separate experimental step; Trinity 01 remains a control.
export function resolveFlowMode(search=''){return new URLSearchParams(search).get('flow')==='off'?'off':'on';}

// Independent rollback for Flow 03; Flow 02 remains the A/B control.
export function resolveFlow3Mode(search=''){return new URLSearchParams(search).get('flow3')==='off'?'off':'on';}
