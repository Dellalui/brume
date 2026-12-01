// Visual-only dimensions. Legacy maps and recipes are uniformly scaled.
export const MIN_VFX_AXIS=.1,MAX_VFX_AXIS=8;
export function vfxAxis(value){return typeof value==='number'&&Number.isFinite(value)?Math.min(MAX_VFX_AXIS,Math.max(MIN_VFX_AXIS,value)):1;}
export function vfxLift(value){return typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(32,value)):0;}
export function vfxDimensions(value){return {widthScale:vfxAxis(value?.widthScale),heightScale:vfxAxis(value?.heightScale),lift:vfxLift(value?.lift)};}
export function vfxExtent(value){const d=vfxDimensions(value);return Math.max(d.widthScale,d.heightScale);}
export const MAX_VISUAL_SCALE=8,MAX_IMPACT_VISUAL_RADIUS=256;
export function impactVisualRadius(config){const radius=Number.isFinite(config?.radius)?Math.max(.05,config.radius):1,scale=Number.isFinite(config?.visualScale)?Math.max(.05,Math.min(MAX_VISUAL_SCALE,config.visualScale)):1.25;return Math.min(MAX_IMPACT_VISUAL_RADIUS,radius*scale);}
export function vfxVisualRadius(config){return impactVisualRadius(config)*vfxExtent(config);}
