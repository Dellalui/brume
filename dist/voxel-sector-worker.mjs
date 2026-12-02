import {packVoxelSectors} from './voxel-sector-meshing.mjs';
import {biomeTreeRecipe} from './biome-vegetation.mjs';
self.onmessage=({data})=>{
 const start=performance.now();try{const plans=packVoxelSectors(data.sites,biomeTreeRecipe,data.blocks,{size:data.size,known:data.known,cluster:data.cluster!==false,farDetail:data.farDetail}),transfers=[];
 for(const p of plans){for(const g of p.groups||[])transfers.push(g.data.buffer);if(p.collision)transfers.push(p.collision.offsets.buffer,p.collision.runs.buffer);}
 self.postMessage({id:data.id,plans,ms:performance.now()-start},transfers);
 }catch(error){self.postMessage({id:data.id,error:String(error)});}
};
