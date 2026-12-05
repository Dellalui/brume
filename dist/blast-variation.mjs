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
 const t=Math.max(0,age),expansion=1-Math.exp(-t*4.2);
 return {width:(.19+1.86*expansion)*v.spread,opacity:(.45+.55*smooth(0,.045,t))*(1-smooth(.34,1.30,t)),
  opticalAlpha:smooth(0,.025,t)*(1-smooth(.20,.65,t))*.62,rotation:v.phase+t*.12};
}
