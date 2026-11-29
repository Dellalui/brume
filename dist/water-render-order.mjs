// Three sorts transparent objects by the innermost Group's renderOrder
// before each mesh's renderOrder. Draw the complete nested VFX subtree
// after the water capture, without changing its depth state.
export function withWaterForegroundGroups(groups,draw){
 if(!groups.some(root=>root?.children.length))return draw();
 const saved=new Map();
 try{
  for(const root of groups)root?.traverse(o=>{
   if(!o.isGroup||saved.has(o))return;
   saved.set(o,o.renderOrder);o.renderOrder=41;
  });
  return draw();
 }finally{
  for(const [o,order]of saved)o.renderOrder=order;
 }
}
