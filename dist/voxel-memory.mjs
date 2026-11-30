// Byte counts of actual typed-array allocations, not a claim about driver
// VRAM or total browser RSS. Shared buffers are counted once.
export function geometryBufferBytes(geometry,seen=new Set()){
 let bytes=0;for(const attr of [geometry?.index,...Object.values(geometry?.attributes||{})]){const array=attr?.array||attr?.data?.array,buffer=array?.buffer;if(buffer&&!seen.has(buffer)){seen.add(buffer);bytes+=buffer.byteLength;}}return bytes;
}
export function meshBufferBytes(mesh,seen=new Set()){
 let bytes=geometryBufferBytes(mesh.geometry,seen);for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){const buffer=attr?.array?.buffer;if(buffer&&!seen.has(buffer)){seen.add(buffer);bytes+=buffer.byteLength;}}return bytes;
}
export function measureSceneBuffers(scene){
 const seen=new Set(),geometries=new Set();let bytes=0,instances=0,capacity=0;
 scene.traverse(m=>{if(!m.geometry)return;geometries.add(m.geometry);bytes+=meshBufferBytes(m,seen);if(m.isInstancedMesh){instances+=m.count;capacity+=m.instanceMatrix.count;}else if(m.geometry.isInstancedBufferGeometry&&Number.isFinite(m.geometry.instanceCount)){instances+=m.geometry.instanceCount;capacity+=m.geometry.attributes.voxelFace?.count??m.geometry.instanceCount;}});
 return {profileResidentBufferBytes:bytes,profileResidentGeometryCount:geometries.size,profileResidentInstances:instances,profileResidentInstanceCapacity:capacity};
}
export function countWorldVoxels(map){
 let columns=0,voxels=0;for(const c in map.blocks||{})if(Object.hasOwn(map.blocks,c)){columns++;for(const z in map.blocks[c])if(Object.hasOwn(map.blocks[c],z))voxels++;}
 return {profileWorldVoxelColumns:columns,profileWorldVoxels:voxels};
}

// HUD measurements deliberately do not sum heap and geometry buffers:
 // typed-array backing stores may already contribute to browser accounting.
export function formatMemoryHud(heapBytes,bufferBytes){
 const mib=n=>Number.isFinite(n)&&n>=0?Math.round(n/1048576)+' Mio':'—';
 return {heap:'RAM JS '+mib(heapBytes),buffers:'Buffers '+mib(bufferBytes)};
}
// A geometry traversal can be expensive in large scenes. Reuse a fresh
// profiler measurement or sample at most every two seconds, independently
// of the display refresh rate. No scan of the world's block dictionary.
export function createMemoryHudSampler(readBuffers,clock=()=>performance.now(),interval=2000){
 let last=-Infinity,bytes;
 return (profileBytes,profileAt=-Infinity)=>{
  const now=clock();
  if(Number.isFinite(profileBytes)&&now-profileAt<=interval){last=profileAt;bytes=profileBytes;}
  else if(now-last>=interval){bytes=readBuffers();last=now;}
  return bytes;
 };
}
