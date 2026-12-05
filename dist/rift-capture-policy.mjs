// Deterministic capture policy; no GPU timing is inferred from JS wall time.
const profiles={minimal:[384,50,100],low:[768,33,83],medium:[1024,25,66],high:[1600,16,50],ultra:[2048,16,50]};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function riftCaptureSize(width,height,quality='high',maxTexture=Infinity){
 const [cap]=profiles[quality]||profiles.high;
 const overscan=quality==='minimal'?1.06:1.14;
 const scale=Math.min(overscan,cap/Math.max(width,height),maxTexture/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale)),overscan};
}
export function riftCaptureDecision({hasView=false,age=Infinity,distance=0,angle=0,changed=false,quality='high',adaptive=true,cpuMs=0}={}){
 const [,base,idle]=profiles[quality]||profiles.high;
 if(!hasView||changed)return {capture:true,interval:0,reason:'invalidated'};
 const motion=distance>.055||angle>.009;
 const pressure=adaptive&&cpuMs>5?clamp(cpuMs/5,1,2.1):1;
 const interval=adaptive?(motion?base*pressure:idle):base;
 return {capture:age>=interval,interval,reason:motion?'motion':'idle'};
}
