// Renderer-local policy. No world/save field or permission changes.
// An explicit OFF is a diagnostic escape hatch; all other values default ON.
export function nexusMode(value){return value==='off'?'off':'on';}
export function resolveNexusMode({override,stressMode,search=''}={}){
 if(override==='on'||override==='off')return override;
 if(stressMode==='on'||stressMode==='off')return stressMode;
 return nexusMode(new URLSearchParams(search).get('nexus'));
}
