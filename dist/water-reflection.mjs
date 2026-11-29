import {INLAND_WATER_LEVEL} from './terrain-biomes.mjs';
import {normalizeWaterReflectionSharpness,normalizeWaterDecor} from './render-detail.mjs';

// Artistic quality is shared by both screen-space techniques. No camera
// or world-rendering code belongs to this module.
export const NATURAL_WATER_LEVEL=.002;
export const NATURAL_WATER_LEVELS=Object.freeze([NATURAL_WATER_LEVEL,INLAND_WATER_LEVEL+NATURAL_WATER_LEVEL]);
export function naturalWaterPlaneIndex(y){return NATURAL_WATER_LEVELS.findIndex(level=>Math.abs(y-level)<.02);}
export const WATER_REFLECTION_PROFILES=Object.freeze({
 soft:Object.freeze({scale:1/3,maxSize:480,mix:.48,floor:0,blur:2.4,distortion:.025}),
 balanced:Object.freeze({scale:.5,maxSize:960,mix:.64,floor:.18,blur:1.6,distortion:.016}),
 mirror:Object.freeze({scale:.75,maxSize:1280,mix:.94,floor:.72,blur:.65,distortion:.007}),
 extreme:Object.freeze({scale:1,maxSize:2048,mix:1,floor:.98,blur:0,distortion:.002})
});
const SHARPNESS=Object.freeze({soft:{blur:3.4,distortion:.032},standard:{blur:1.6,distortion:.016},sharp:{blur:.55,distortion:.006},crisp:{blur:0,distortion:0}});
export function reflectionSurface(profile,sharpness){return SHARPNESS[normalizeWaterReflectionSharpness(sharpness)]||profile;}
export function reflectionPixelBudget(w,h,mode,maxTextureSize=2048,planes=1){
 const p=WATER_REFLECTION_PROFILES[normalizeWaterDecor(mode)];
 if(!p||!Number.isFinite(w)||!Number.isFinite(h)||w<1||h<1)return {w:0,h:0,count:0};
 const scale=Math.min(p.scale,p.maxSize/Math.max(w,h),maxTextureSize/Math.max(w,h))/Math.sqrt(Math.max(1,Math.min(NATURAL_WATER_LEVELS.length,planes)));
 const x=Math.max(1,Math.floor(w*scale)),y=Math.max(1,Math.floor(h*scale));
 return {w:x,h:y,count:x*y};
}
