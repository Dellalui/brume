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

// Fixed-position panorama: one face per eligible frame, irrespective of local motion.
const panoramaCaps={minimal:256,low:384,medium:512,high:768,ultra:1024};
export const RIFT_CUBE_FACES=Object.freeze([
 [[1,0,0],[0,-1,0]],[[-1,0,0],[0,-1,0]],[[0,1,0],[0,0,1]],[[0,-1,0],[0,0,-1]],[[0,0,1],[0,-1,0]],[[0,0,-1],[0,-1,0]]
].map(face=>Object.freeze(face.map(v=>Object.freeze(v)))));
export function riftPanoramaSize(width,height,quality='high',maxCube=Infinity){
 return Math.max(1,Math.min(panoramaCaps[quality]||panoramaCaps.high,maxCube,Math.max(128,Math.ceil(Math.max(width,height)/2))));
}
export function riftPanoramaDue({mask=0,age=Infinity,quality='high',cpuMs=0,adaptive=true}={}){
 const interval=adaptive?Math.max(0,Math.min(70,cpuMs*2-6)):0;
 return age>=interval&&(mask!==63||age>=({minimal:500,low:350,medium:250,high:180,ultra:150}[quality]||180));
}

// Spatial capture uses the exact local projection, no overscan/cube faces.
export function riftSpatialSize(width,height,quality='high',maxTexture=Infinity){
 const cap=(profiles[quality]||profiles.high)[0],scale=Math.min(1,cap/Math.max(width,height),maxTexture/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
export function riftSpatialDue({samePose=false,age=Infinity,quality='high',cpuMs=0,adaptive=true}={}){
 if(!samePose)return true;
 const [,base,idle]=profiles[quality]||profiles.high;
 return age>=(adaptive?Math.max(idle,Math.min(150,cpuMs*2)):base);
}
