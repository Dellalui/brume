import * as T from './vendor/three.module.min.js';
// Excavation walls have an outward face toward the excavated cell. A plane
// cannot collapse when its thickness is smaller than the world-coordinate ULP.
export function earthWallGeometry(dx,dy){
 const g=new T.PlaneGeometry(1,1);
 const p=g.attributes.position,n=g.attributes.normal;
 for(let i=0;i<p.count;i++){
  const u=p.getX(i),v=p.getY(i);
  p.setXYZ(i,-dy*u,v,dx*u);n.setXYZ(i,-dx,0,-dy);
 }
 p.needsUpdate=n.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();return g;
}
// Subtract the spatial origin in JS double precision BEFORE packing float32
// vertices. Preserve tiny offsets of rotated shells and irregular water.
export function localSurfacePositions(positions){
 let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
 for(let i=0;i<positions.length;i+=3){
  minX=Math.min(minX,positions[i]);minY=Math.min(minY,positions[i+1]);minZ=Math.min(minZ,positions[i+2]);
  maxX=Math.max(maxX,positions[i]);maxY=Math.max(maxY,positions[i+1]);maxZ=Math.max(maxZ,positions[i+2]);
 }
 const origin=positions.length?[(minX+maxX)/2,(minY+maxY)/2,(minZ+maxZ)/2]:[0,0,0];
 return {origin,positions:Float32Array.from(positions,(v,i)=>v-origin[i%3])};
}

export function reliefBatchOrigin(key,cells){
 const coords=key.split('|')[1]?.split(',').map(Number);
 if(coords?.length===3&&coords.every(Number.isFinite))return [coords[0]*16,coords[2]*16,coords[1]*16];
 if(coords?.length===2&&coords.every(Number.isFinite))return [coords[0]*16,0,coords[1]*16];
 const first=cells[0];return first?[Math.floor((first.x+.5)/16)*16,0,Math.floor((first.y+.5)/16)*16]:[0,0,0];
}

// All three axes must be relative to the batch origin. A vertical slab
// carries its own Y translation; absolute block heights would add it twice.
// Use the same transform for synchronous geometry and transferred matrices.
export function setReliefInstanceTransform(dummy,b,anchor){
 dummy.position.set(b.x+.5-anchor[0],b.z+b.h/2-anchor[1],b.y+.5-anchor[2]);
 dummy.scale.set(b.w||1,b.h,b.d||1);dummy.rotation.y=-(b.angle||0);dummy.updateMatrix();
}
