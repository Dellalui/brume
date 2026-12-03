// Present the canvas loading cover before starting expensive scene preparation.
export function createWorldLoading({requestFrame,schedule,setLoading}){
 let target=null,canRender=false,visible=false,portalTransition=false,serial=0;
 function begin(map,portal=false,restart=false){
  if(target===map&&!restart)return false;
  target=map;canRender=false;visible=true;portalTransition=portal;
  const ticket=++serial;
  setLoading(true,map,portal);
  // A direct render from an input handler may run before the browser paints.
  // Two native refresh callbacks leave a presentation opportunity in between.
  requestFrame(()=>{
   if(ticket!==serial)return;
   requestFrame(()=>{
    if(ticket!==serial)return;
    canRender=true;schedule();
   });
  });
  return true;
 }
 return {
  begin,
  adopt(map){
   // A portal has already prepared the destination scene. Cancel stale
   // loading callbacks and retain input/visibility on this exact handoff.
   ++serial;target=map;canRender=true;visible=false;portalTransition=false;setLoading(false,map);
  },
  beforeRender(map){begin(map);return canRender},
  pending:()=>visible,
  afterRender(map,ready,portalReady=ready){
   if(map!==target||!canRender||!visible||!ready||portalTransition&&!portalReady)return false;
   visible=false;portalTransition=false;setLoading(false,map);return true;
  }
 };
}
