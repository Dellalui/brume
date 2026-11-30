import * as W from './world.mjs';
const color=(value,fallback)=>typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value)?value:fallback;
// The first-person model is intentionally hidden. Its visible active effects
// need a separate, accessible player-facing presentation.
export function selfEffects(actor,map){
 if(!actor||!map||map.effectsVisible===false||map.camera?.mode!=='first')return [];
 const out=[],fx=actor.effect,def=fx&&Object.hasOwn(W.FX,fx.kind)?W.FX[fx.kind]:null;
 if(def&&!fx.muted)out.push({label:def.name,color:color(fx.color,def.color)});
 if(actor.aura?.enabled)out.push({label:'Aura active',color:color(actor.aura.color,'#a4a0ff')});
 return out;
}
export function nearbyImpactTint(actor,map,impacts){
 if(!actor||!map||map.camera?.mode!=='first')return null;
 const p=W.center(actor),z=W.elevation(actor,map)+W.eyeHeight(actor);let strongest=null;
 for(const e of impacts||[]){if(e.phase!=='impact'||(e.level??0)!==W.levelOf(actor)||e.age>.65)continue;
  const radius=Math.max(1,(e.config?.radius||1)*(e.config?.visualScale||1)),d=Math.hypot(e.position.x-p.x,e.position.y-p.y,e.position.z-z);
  const alpha=.55*Math.max(0,1-d/(radius+1.5))*Math.max(0,1-e.age/.65)*Math.min(1,e.config?.strength??1);
  if(alpha>.025&&(!strongest||alpha>strongest.alpha))strongest={alpha,color:color(e.config?.color,'#ffb05b')};
 }return strongest;
}
