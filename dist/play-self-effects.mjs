import * as W from './world.mjs';
import {vfxProfile} from './vfx-quality.mjs';
import {vfxDimensions,vfxVisualRadius} from './vfx-dimensions.mjs';
const color=(value,fallback)=>typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value)?value:fallback;
const clamp=(v,d,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):d;
const fract=v=>v-Math.floor(v);
// The first-person model is intentionally hidden. Its visible active effects
// need a separate, accessible player-facing presentation.
export function selfEffects(actor,map){
 if(!actor||!map||map.effectsVisible===false||map.camera?.mode!=='first'||actor.visible===false||actor.secret||W.levelOf(actor)!==(map.editLevel||0)||map.groups?.some(g=>g.id===actor.group&&g.visible===false))return [];
 const out=[],fx=actor.effect,def=fx&&Object.hasOwn(W.FX,fx.kind)?W.FX[fx.kind]:null;
 if(def&&!fx.muted)out.push({label:def.name,kind:fx.kind,color:color(fx.color,def.color),size:clamp(fx.size,1,.2,12),...vfxDimensions(fx),speed:clamp(fx.speed,1,.1,3),density:clamp(fx.density,1,.2,3),intensity:1});
 const a=actor.aura;if(a?.enabled)out.push({label:'Aura active',kind:'aura',style:a.kind||'ring',color:color(a.color,'#a4a0ff'),size:clamp(a.radius,1.2,.2,12),speed:clamp(a.speed,1,.1,3),density:1,intensity:clamp(a.intensity,.7,0,1)});
 return out;
}
export function nearbyImpactTint(actor,map,impacts){
 if(!actor||!map||map.camera?.mode!=='first')return null;
 const p=W.center(actor),z=W.elevation(actor,map)+W.eyeHeight(actor);let strongest=null;
 for(const e of impacts||[]){if(e.phase!=='impact'||e.config?.id==='debris'||(e.level??0)!==W.levelOf(actor)||e.age>.65)continue;
  const radius=Math.max(1,vfxVisualRadius(e.config)),d=Math.hypot(e.position.x-p.x,e.position.y-p.y,e.position.z-z);
  const alpha=.55*Math.max(0,1-d/(radius+1.5))*Math.max(0,1-e.age/.65)*Math.min(1,e.config?.strength??1);
  if(alpha>.025&&(!strongest||alpha>strongest.alpha))strongest={alpha,color:color(e.config?.color,'#ffb05b')};
 }return strongest;
}

// Camera-space companion to the real world-space VFX. Cached soft sprites,
// bounded particle count and no second WebGL context. Only the local hero
// gets this pass; the middle of the view stays free for aiming.
const CLOUDS=new Set(['mist','smoke','poison','dust']);
const FALL=new Set(['rain','snow','waterfall']);
const FIRE=new Set(['fire','embers','sparks']);
export function createSelfEffectPainter(createCanvas){
 const sprites=new Map();
 function sprite(tint,style){
  const key=tint+':'+style;if(sprites.has(key))return sprites.get(key);
  const canvas=createCanvas();canvas.width=canvas.height=96;const g=canvas.getContext('2d');
  if(style==='cloud'){
   for(let i=0;i<7;i++){const a=i*2.399963,r=8+(i%3)*5,x=48+Math.cos(a)*r,y=48+Math.sin(a)*r,g0=g.createRadialGradient(x,y,0,x,y,27);g0.addColorStop(0,tint+'59');g0.addColorStop(.42,tint+'30');g0.addColorStop(1,tint+'00');g.fillStyle=g0;g.fillRect(0,0,96,96);}
  }else{
   const grad=g.createRadialGradient(48,48,0,48,48,46);grad.addColorStop(0,'#ffffffed');grad.addColorStop(.18,tint+'df');grad.addColorStop(.45,tint+'75');grad.addColorStop(1,tint+'00');g.fillStyle=grad;g.fillRect(0,0,96,96);
  }
  sprites.set(key,canvas);if(sprites.size>24)sprites.delete(sprites.keys().next().value);return canvas;
 }
 function paint(ctx,w,h,effects,time,quality='balanced'){
  if(!effects.length||w<=0||h<=0)return 0;
  let drawn=0;const short=Math.min(w,h),budget=vfxProfile(quality).self;
  ctx.save();
  for(const e of effects){
   if(e.intensity<=0)continue;
   const cloud=CLOUDS.has(e.kind),aura=e.kind==='aura',fire=FIRE.has(e.kind),fall=FALL.has(e.kind),t=time*e.speed,scale=Math.max(.65,Math.min(1.7,Math.sqrt(e.size)));
   const n=Math.max(4,Math.min(budget,Math.round(budget*(cloud?.8:aura?1:.72)*Math.sqrt(e.density)))),image=sprite(e.color,cloud?'cloud':'spark');
   for(let i=0;i<n;i++){
    const seed=fract(i*.61803398875+.19),phase=fract(t*(cloud?.07:fire?.32:fall?.25:.14)+i*.381966),wave=Math.sin(i*2.399963+t*.8),side=i%2;
    let x,y,sx,sy,alpha;
    if(cloud){
     x=w*(side?.91+.08*wave:.09+.08*wave);y=h*(.12+.92*fract(seed+phase*.28));
     sx=short*(.27+.11*seed)*scale;sy=sx*.67;alpha=(e.kind==='mist'?.54:.64)*(.75+.25*Math.sin(t*.65+i))*e.intensity;
    }else if(aura){
     const a=i/n*Math.PI*2+t*.30;x=w/2+Math.cos(a)*w*.48;y=h/2+Math.sin(a)*h*.47;sx=short*(.038+.055*seed)*scale;sy=sx*(e.style==='energy'||e.style==='azure'||e.style==='crimson'?3.1:1.5);alpha=(.46+.34*Math.sin(phase*Math.PI))*e.intensity;
    }else if(fire){
     x=w*(side?.88+seed*.12:.12-seed*.12);y=h*(1.04-phase*.44);sx=short*(e.kind==='fire'?.10:.024)*scale;sy=sx*(e.kind==='fire'?2.8:1.6);alpha=Math.sin(phase*Math.PI)*.82*e.intensity;
    }else{
     x=w*(side?.83+.17*seed:.17-.17*seed);y=h*(fall?phase:1-phase);sx=short*(e.kind==='snow'?.028:.035)*scale;sy=sx*(e.kind==='rain'||e.kind==='waterfall'?4:1);alpha=(.3+.55*Math.sin(phase*Math.PI))*e.intensity;
    }
    ctx.globalAlpha=Math.max(0,Math.min(.92,alpha));const d=vfxDimensions(e);sx*=Math.min(1.25,d.widthScale);sy*=Math.min(1.5,d.heightScale);ctx.drawImage(image,x-sx/2,y-sy/2,sx,sy);drawn++;
   }
   if(aura){
    // Animated luminous filaments, not a static tinted screen or text label.
    ctx.globalAlpha=.55*e.intensity;ctx.strokeStyle=e.color;ctx.lineWidth=Math.max(1,short*.0025);ctx.lineCap='round';
    for(let i=0;i<8;i++){const a=i*Math.PI/4+t*.23,start=a+.06,len=.24+.16*Math.sin(t*1.6+i);ctx.beginPath();
     for(let j=0;j<=8;j++){const p=start+len*j/8,r=1+.025*Math.sin(p*15-t*4),x=w/2+Math.cos(p)*w*.49*r,y=h/2+Math.sin(p)*h*.48*r;if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();drawn++;}
   }
  }
  ctx.restore();return drawn;
 }
 return {paint,clear(){sprites.clear();}};
}
