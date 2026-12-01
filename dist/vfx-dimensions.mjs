// Visual-only dimensions. Legacy maps and recipes are uniformly scaled.
export const MIN_VFX_AXIS=.1,MAX_VFX_AXIS=8;
export function vfxAxis(value){return typeof value==='number'&&Number.isFinite(value)?Math.min(MAX_VFX_AXIS,Math.max(MIN_VFX_AXIS,value)):1;}
export function vfxLift(value){return typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(32,value)):0;}
export function vfxDimensions(value){return {widthScale:vfxAxis(value?.widthScale),heightScale:vfxAxis(value?.heightScale),lift:vfxLift(value?.lift)};}
export function vfxExtent(value){const d=vfxDimensions(value);return Math.max(d.widthScale,d.heightScale);}
export function vfxVisualRadius(config){return (config?.radius||1)*(config?.visualScale??1.25)*vfxExtent(config);}
