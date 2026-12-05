// Presentation curves only. No modification of spell recipes, damage,
// collision, clocks, saved state or the nuclear cloud. Ages here are the
// existing three-second artistic time scale, unless explicitly noted.
const sat=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t);};
const gas={
 blast:{life:2.9,spread:1.18,rise:.34,drift:.16,opacity:.83,flatten:.53},
 fire:{life:3,spread:.58,rise:.95,drift:.14,opacity:.68,flatten:1.16},
 ice:{life:2.1,spread:1.15,rise:.11,drift:.09,opacity:.49,flatten:.46},
 storm:{life:1.18,spread:.52,rise:.12,drift:.10,opacity:.38,flatten:.52},
 dust:{life:3,spread:1.55,rise:.19,drift:.16,opacity:.82,flatten:.56},
 toxic:{life:3,spread:1.15,rise:.12,drift:.12,opacity:.58,flatten:.51},
 void:{life:1.9,spread:.9,rise:.18,drift:.06,opacity:.40,flatten:.76}
};
export function billowFrame(kind,style,age){
 const fire=style==='fire',cfg=gas[kind]||gas.blast,life=fire?(kind==='fire'?1.65:1.02):cfg.life,t=sat(age/life);
 const opacity=age>=life?0:fire?(.82+.18*smooth(0,.055,age))*(1-smooth(.22,1,t))*.82:
  smooth(0,.12,t)*(1-smooth(.55,1,t))*cfg.opacity;
 return {kind,fire,age,t,opacity,expansion:1-Math.exp(-age*(fire?5.8:1.8)),spread:fire?(kind==='fire'?.49:.66):cfg.spread,rise:fire?(kind==='fire'?.83:kind==='blast'?.20:.44):cfg.rise,drift:cfg.drift,flatten:fire?(kind==='fire'?1.5:kind==='blast'?.72:1.03):cfg.flatten};
}
export function billowParticle(s,f,radius,out={}){
 const {age,t,expansion:e,fire,kind}=f;
 const a=s.a+age*(kind==='void'?-2.8:.16+.12*s.phase);
 const radial=kind==='void'?1.1-.94*e:fire?.06+.94*e:e;
 const spread=radius*s.r*f.spread*radial;
 const drift=radius*f.drift*t;
 out.x=Math.cos(a)*spread+Math.cos(s.phase*6.28)*drift;
 out.z=Math.sin(a)*spread+Math.sin(s.phase*6.28)*drift*.7;
 out.y=radius*(.035+e*(.10+s.up*.46)*f.rise+f.rise*t*t*.55);
 out.size=radius*s.size*(fire?.15+.46*e+.10*t:.21+.46*e+.48*t);
 out.height=out.size*f.flatten*(.84+.28*s.up);
 out.rotation=s.spin+age*(.18+.28*s.phase);
 return out;
}
export function fragmentLife(kind){return kind==='storm'?.62:kind==='ice'?1.85:kind==='void'?1.35:kind==='holy'||kind==='arcane'?1.65:1.48;}
export function fragmentParticle(s,kind,age,radius,out={}){
 const t=sat(age/fragmentLife(kind)),magic=kind==='arcane'||kind==='holy',inward=kind==='void',electrical=kind==='storm';
 let spread,a=s.a,y,size;
 if(inward){spread=radius*s.r*Math.max(0,1-smooth(0,1,t));a-=t*3.4;y=radius*(.15+.62*s.up)*(1-t);size=.023;}
 else if(magic){spread=radius*s.r*(.23+.72*(1-Math.exp(-age*2.7)));a+=age*(kind==='holy'?.5:2.6);y=radius*(.12+(.28+s.up*.48)*age);size=.020;}
 else{
  // Decelerating horizontal travel and gravity-like fall. Fragments that
  // have landed settle and fade instead of hovering at the outer edge.
  const drag=kind==='ice'?1.5:electrical?3.7:1.9;
  spread=radius*s.r*(1-Math.exp(-age*drag))*(electrical?.72:1.22);
  y=radius*Math.max(.014,(.48+.85*s.up)*age-(electrical?1.8:.78)*age*age);
  size=kind==='ice'?.041:electrical?.013:kind==='fire'?.017:.029;
 }
 out.x=Math.cos(a)*spread;out.z=Math.sin(a)*spread;out.y=y;
 out.size=radius*s.size*size*(1-.70*t);out.angle=a;out.height=out.size*(kind==='ice'?4.8:electrical?3.5:magic?2.3:1.15);
 return out;
}
export function flashFrame(kind,age,pulse=1){
 const strength={blast:.82,fire:.67,ice:.44,storm:1,arcane:.58,holy:.77,void:.42}[kind]||0;
 const life=kind==='storm'?.65:kind==='holy'?.38:.23;
 const intensity=kind==='storm'?strength*pulse:strength*Math.pow(1-sat(age/life),2);
 return {opacity:intensity,size:kind==='storm'?.38+.65*pulse:.32+1.05*smooth(0,life,age)};
}
// The overflow tier preserves recognizable silhouettes with one shared
// instanced quad batch. Values describe a visual proxy, not a damage volume.
export function impactProxy(kind,age,duration,radius,pulse=1){
 const t=sat(age/Math.max(.1,duration)),e=1-Math.exp(-t*9),fade=Math.pow(1-t,1.3);
 if(kind==='storm')return {mode:0,opacity:.72*pulse,width:radius*.65,height:radius*.4,lift:radius*.08,flat:false};
 // Black holes use the dedicated 3D overflow batch, never this sprite proxy.
 if(kind==='shockwave'||kind==='distortion')return {mode:2,opacity:.34*fade,width:radius*(.15+2.4*e),height:radius*(.15+2.4*e),lift:.05,flat:true};
 if(kind==='toxic'||kind==='dust'||kind==='fire'||kind==='blast'||kind==='ice')return {mode:1,opacity:fade*(kind==='toxic'?.46:.68),width:radius*(.30+1.32*e),height:radius*(kind==='fire'?.48+1.1*e:.24+.58*e),lift:radius*(kind==='fire'?.3+.5*e:.13+.2*e),flat:false};
 const inward=kind==='void',size=radius*(inward?1.05-.83*e:.20+1.05*e);
 return {mode:0,opacity:fade*.69,width:size,height:size*(kind==='holy'?1.7:1),lift:radius*.34,flat:false};
}
