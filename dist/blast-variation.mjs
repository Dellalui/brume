// Visual-only seeded variation. Identical event IDs reproduce the same
// silhouette for MJ and guests, independently of time, quality and pooling.
export function blastVariation(id){
 let s=2166136261;
 const key=String(id??'blast-preview');
 for(let i=0;i<key.length;i++)s=Math.imul(s^key.charCodeAt(i),16777619)>>>0;
 const seed=s,rand=()=>{s=(s+0x6d2b79f5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
 return {seed,phase:rand()*Math.PI*2,noise:rand()*97+1,spread:.88+rand()*.28,rise:.78+rand()*.32,
  stretch:.83+rand()*.34,turbulence:.75+rand()*.5,dust:.82+rand()*.25,heat:.88+rand()*.24};
}
const sat=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t);};
// Normalized artistic time (3 seconds), not a physical blast simulation.
// Dust follows the pressure front but remains visible after the brief flash.
export function blastFront(age,v){
 const t=Math.max(0,age),expansion=1-Math.exp(-t*8);
 return {width:(.19+2.35*expansion)*v.spread,opacity:(.45+.55*smooth(0,.045,t))*(1-smooth(.18,.92,t)),
  opticalAlpha:smooth(0,.015,t)*(1-smooth(.12,.48,t))*.62,rotation:v.phase+t*.12};
}

// Independent authored dust trajectories, deterministic per event. Eight
// outward ground dust billows and four ascending soot wakes. No particle simulation or network state.
export const BLAST_LOBES=12;
export function blastLobes(v){
 let state=v.seed>>>0;
 const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 return Array.from({length:BLAST_LOBES},(_,i)=>{
  const outer=i<8,angle=v.phase+(outer?i/8:(i-8)/4)*Math.PI*2+(rand()-.5)*(outer?.94:1.04);
  return {outer,dx:Math.cos(angle),dz:Math.sin(angle),distance:outer?.46+.31*rand():.08+.25*rand(),
   width:outer?.24+.12*rand():.25+.13*rand(),height:.37+.27*rand(),depth:.84+.40*rand(),
   drift:.84+.30*rand(),roll:rand()*Math.PI*2,lift:.30+.46*rand(),
   delay:rand()*.12,life:1.84+rand()*.94,tint:rand(),density:.58+.42*rand(),
   wake:outer?0:(i-8)/3,entrain:rand(),shear:rand()-.5};
 });
}
export function blastLobeFrame(l,age,f,out={}){
 const t=Math.max(0,age-l.delay),growth=1-Math.exp(-t*6);
 const travel=f.dustRadius*l.distance*(.32+.68*growth)*l.drift;
 const width=Math.max(.035,(.075+f.dustRadius*l.width)*(.30+.70*growth)*(l.outer?1:.86));
 const height=Math.max(.035,(.07+f.dustHeight*l.height*(l.outer?1.32:1.75))*(.38+.62*growth));
 const roll=Math.sin(l.roll+t*3.2)*.08*growth;
 const twist=l.shear*(1-Math.exp(-t*1.6))*(l.outer?.18:.44);
 out.x=l.dx*travel-l.dz*(roll+twist);out.z=l.dz*travel+l.dx*(roll+twist);
 // Dust remains ground-hugging and settles; the separate soot wakes lift.
 const settle=1-smooth(.74,2.7,t)*.68;
 out.y=l.outer?height*(.50+l.lift*.46+.14*Math.sin(l.roll+t*2.7))*settle:f.smokeRise*(.48+.38*l.wake+.22*l.lift)+height*.30;
 out.rx=width*(l.outer?1:.78+.31*l.entrain);
 // The lower wakes extend into the red dust; upper wakes spread and curl.
 out.ry=height*(l.outer?settle:1.20+.50*(1-l.wake));out.rz=width*l.depth;
 out.mix=l.outer?.12*l.entrain*smooth(.25,1.1,t):.48+.48*smooth(.16+.12*l.wake,.85+.15*l.wake,t);
 out.density=l.density*(.12+.88*growth)*(1-smooth(l.life*.62,l.life,t));
 out.tint=l.tint;
 return out;
}
