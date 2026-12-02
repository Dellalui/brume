// Fixed presets constrain the drawing buffer, not the CSS viewport.
export const RESOLUTION_OPTIONS=[
 ['auto','Selon la carte'],['native','Native · fenêtre / écran'],['0.5','0,5 × CSS'],['0.75','0,75 × CSS'],['1','1 × CSS'],['1.5','1,5 × CSS'],
 ['1280x720','HD · 1280 × 720'],['1600x900','HD+ · 1600 × 900'],['1920x1080','Full HD · 1920 × 1080'],
 ['2560x1440','QHD · 2560 × 1440'],['3840x2160','4K · 3840 × 2160'],
 ['2560x1080','Ultrawide · 2560 × 1080'],['3440x1440','Ultrawide · 3440 × 1440'],['3840x1600','Ultrawide · 3840 × 1600'],['5120x2160','Ultrawide · 5120 × 2160'],
 ['3840x1080','32:9 · 3840 × 1080'],['5120x1440','32:9 · 5120 × 1440'],['7680x2160','32:9 · 7680 × 2160'],
 ['1920x1200','16:10 · 1920 × 1200'],['2560x1600','16:10 · 2560 × 1600']
];
export function normalizeResolution(value){return RESOLUTION_OPTIONS.some(([id])=>id===value)?value:'auto'}
export function resolveRenderRatios(width,height,deviceDpr,choice='auto',mapRatio=1.5,maxSize=16384){
 const native=Number.isFinite(deviceDpr)&&deviceDpr>0?deviceDpr:1;
 if(![width,height].every(n=>Number.isFinite(n)&&n>0))return {render:1,overlay:1};
 const limit=Number.isFinite(maxSize)&&maxSize>0?maxSize:16384;
 const available=Math.min(native,limit/width,limit/height);
 const mode=normalizeResolution(choice);
 let render;
 if(mode==='native')render=available;
 else if(mode.includes('x')){
  const [w,h]=mode.split('x').map(Number);
  render=Math.min(available,w/width,h/height);
 }else{
  const ratio=mode==='auto'?Math.max(.75,Math.min(1.5,Number(mapRatio)||1.5)):Number(mode);
  render=Math.min(available,ratio);
 }
 return {render,overlay:Math.min(2,available)};
}
// Stable GPU buffer sizing, independent of UI layout and browser zoom.
export function createBufferSizer(){
 let previous=null,changes=0;
 return {sync(gpu,overlay,width,height,dpr,overlayDpr=dpr){
  if(![width,height,dpr,overlayDpr].every(Number.isFinite)||width<=0||height<=0||dpr<=0||overlayDpr<=0)return false;
  const w=Math.max(1,Math.floor(width*dpr)),h=Math.max(1,Math.floor(height*dpr));
  const ow=Math.max(1,Math.floor(width*overlayDpr)),oh=Math.max(1,Math.floor(height*overlayDpr));
  const gpuChanged=!previous||previous.w!==w||previous.h!==h||previous.dpr!==dpr;
  if(gpuChanged){
   if(typeof gpu.setDrawingBufferSize==='function')gpu.setDrawingBufferSize(width,height,dpr);
   else {if(previous?.dpr!==dpr)gpu.setPixelRatio(dpr);gpu.setSize(width,height,false)}
   previous={w,h,dpr};changes++;
  }
  const overlayChanged=overlay.width!==ow||overlay.height!==oh;
  if(overlay.width!==ow)overlay.width=ow;
  if(overlay.height!==oh)overlay.height=oh;
  return gpuChanged||overlayChanged;
 },stats:()=>({bufferResizes:changes,bufferWidth:previous?.w||0,bufferHeight:previous?.h||0,pixelRatio:previous?.dpr||1})};
}
