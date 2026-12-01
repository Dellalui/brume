import {BatchedRenderer} from './vendor/three.quarks.mjs';
import {vfxProfile} from './vfx-quality.mjs';

// One renderer per presentation pass, not one renderer per emitter. We
// retain the vendored Quarks simulation and update each admitted system
// with its own speed. Upload the compatible instance batches once/frame.
export function createSharedVfxBatch(fraction=1){
 const batch=new BatchedRenderer();batch.name='Brume VFX · lots mutualisés';
 batch.matrixAutoUpdate=false;batch.matrixWorldAutoUpdate=false;batch.visible=false;
 const active=new Set();let capacity=0,systemLimit=0,remaining=0,simulated=0,dropped=0,uploads=0,visible=0;
 function addSystem(system){system.emitter.visible=false;batch.addSystem(system);}
 function begin(quality){for(const s of active)s.emitter.visible=false;active.clear();capacity=Math.max(1,Math.floor(vfxProfile(quality).particles*fraction));systemLimit=Math.max(1,Math.floor(vfxProfile(quality).systems*fraction));remaining=capacity;simulated=dropped=uploads=visible=0;}
 function update(systems,dt){
  for(const s of systems){
   if(active.has(s)||!batch.systemToBatchIndex.has(s))continue;
   if(remaining<=0||simulated>=systemLimit){s.emitter.visible=false;dropped++;continue;}
   // Existing storage remains pooled. Do not submit stale particles after
   // a visibility change, or allow one emitter to overrun the frame budget.
   s.emitter.visible=true;active.add(s);s.particleNum=Math.min(s.particleNum,remaining);
   s.update(dt);if(!batch.systemToBatchIndex.has(s)){s.emitter.visible=false;continue;}s.particleNum=Math.min(s.particleNum,remaining);
   remaining-=s.particleNum;simulated++;
  }
 }
 function end(){
  for(const b of batch.batches){
   const on=[...b.systems].some(s=>s.emitter.visible&&s.particleNum>0);
   b.visible=on;
   if(on){b.update();uploads++;visible+=b.geometry.instanceCount||0;}
   else b.geometry.instanceCount=0;
  }
  batch.visible=visible>0;
 }
 function dispose(){
  for(const s of active)s.emitter.visible=false;active.clear();
  for(const b of batch.batches){b.geometry.dispose();b.material.dispose();b.settings.material.dispose();batch.remove(b);}
  batch.batches.length=0;batch.systemToBatchIndex.clear();batch.removeFromParent();
 }
 return {batch,addSystem,begin,update,end,dispose,stats:()=>({systems:batch.systemToBatchIndex.size,simulated,particles:visible,budget:capacity,systemLimit,uploads,dropped,batches:batch.batches.length})};
}
