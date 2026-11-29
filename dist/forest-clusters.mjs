// A conservative, CPU-side analogue of cluster-based rendering. Spatial
// instance batches use Three's per-camera frustum tests (including shadow
// cameras); no main-camera visibility flag can accidentally hide shadows.
export function forestClusterSize(mode){
 return mode==='adaptive'?128:['64','128','256'].includes(mode)?Number(mode):0;
}
export function forestClusterAddress(x,y,size){
 if(!size)return {key:'global',x:0,y:0};
 const i=Math.floor(x/size),j=Math.floor(y/size);
 return {key:i+','+j,x:i*size,y:j*size};
}
// Project the largest tree in a batch using the nearest possible point of
// its bounding sphere. This intentionally overestimates detail at edges.
export function projectedForestHeight(height,depth,radius,projectionY,viewportHeight,perspective=true){
 const scale=Math.abs(projectionY)*Math.max(1,viewportHeight)*.5;
 if(!perspective)return height*scale;
 return height*scale/Math.max(.01,depth-radius);
}
// Four levels retain the same real growth graph and leaf-card family.
// Hysteresis avoids toggling when the projected size fluctuates by a pixel.
export const FOREST_CLUSTER_LEVELS=['max','low','far','distant'];
const thresholds=[110,45,18];
export function forestClusterLOD(pixels,previous=null){
 let level=FOREST_CLUSTER_LEVELS.indexOf(previous);
 if(level<0){level=thresholds.findIndex(t=>pixels>=t);return FOREST_CLUSTER_LEVELS[level<0?3:level];}
 while(level>0&&pixels>=thresholds[level-1]*1.15)level--;
 while(level<3&&pixels<thresholds[level]*.85)level++;
 return FOREST_CLUSTER_LEVELS[level];
}
// Count what a camera draw actually submits, not the number of instances
// stored in a buffer. Material groups may produce several draws per mesh.
export function forestDrawTriangles(mesh,geometry,group=null){
 const n=geometry.index?.count??geometry.attributes.position.count;
 const start=Math.max(0,geometry.drawRange.start,group?.start??0);
 const end=Math.min(n,geometry.drawRange.start+geometry.drawRange.count,group?group.start+group.count:Infinity);
 return Math.max(0,Math.floor((end-start)/3))*(mesh.isInstancedMesh?mesh.count:1);
}
