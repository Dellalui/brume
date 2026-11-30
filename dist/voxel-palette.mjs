// Lossless indexed voxel chunks. Air is reference zero. Column patterns
// are immutable and shared only by exact equality; coordinates and each
// original block boundary are retained, including two adjacent half blocks.
export const VOXEL_CHUNK_SIDE=16;
export function packVoxelColumns(columns){
 const palette=[],materials=new Map(),patterns=new Map(),refs=new Uint16Array(256),runs=[],offsets=[0,0];
 for(const {x,y,blocks}of columns){
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=16||y>=16||refs[y*16+x])throw Error('Invalid voxel column');
  const data=[];let last=null,end=-Infinity;
  for(const b of [...blocks].sort((a,b)=>a.z-b.z)){
   const z=b.z*2,h=b.height*2;if(!Number.isInteger(z)||z< -2147483648||z>2147483645||![1,2].includes(h)||typeof b.material!=='string'||!b.material||z<end)throw Error('Invalid voxel block');
   let m=materials.get(b.material);if(m===undefined){m=palette.length;materials.set(b.material,m);palette.push(b.material);}
   if(last&&last[1]===h&&last[3]===m&&last[0]+last[1]*last[2]===z)last[2]++;
   else{last=[z,h,1,m];data.push(last);}
   end=z+h;
  }
  if(!data.length)continue;
  const flat=data.flat(),key=flat.join(',');let id=patterns.get(key);
  if(id===undefined){id=offsets.length-1;patterns.set(key,id);for(const n of flat)runs.push(n);offsets.push(runs.length);}
  refs[y*16+x]=id;
 }
 return {version:1,palette,refs,offsets:Uint32Array.from(offsets),runs:Int32Array.from(runs)};
}
export function unpackVoxelColumns(chunk){
 if(chunk?.version!==1||!Array.isArray(chunk.palette)||!(chunk.refs instanceof Uint16Array)||chunk.refs.length!==256||!(chunk.offsets instanceof Uint32Array)||!(chunk.runs instanceof Int32Array)||chunk.offsets.length<2||chunk.offsets[0]!==0||chunk.offsets[1]!==0||chunk.offsets.at(-1)!==chunk.runs.length)throw Error('Invalid voxel chunk');
 const out=[];
 for(let i=0;i<256;i++){
  const ref=chunk.refs[i];if(!ref)continue;
  if(ref+1>=chunk.offsets.length)throw Error('Invalid voxel pattern');
  const blocks=[],start=chunk.offsets[ref],end=chunk.offsets[ref+1];if(start>end||(end-start)%4||end>chunk.runs.length)throw Error('Invalid voxel runs');
  let previous=-Infinity;
  for(let j=start;j<end;j+=4){
   const [z,h,n,m]=chunk.runs.subarray(j,j+4);if(![1,2].includes(h)||n<1||n>100000||m<0||m>=chunk.palette.length||typeof chunk.palette[m]!=='string'||z<previous)throw Error('Invalid voxel run');
   for(let k=0;k<n;k++)blocks.push({z:(z+k*h)/2,height:h/2,material:chunk.palette[m]});previous=z+h*n;
  }
  out.push({x:i%16,y:Math.floor(i/16),blocks});
 }
 return out;
}
export function voxelChunkBytes(chunk){return chunk.refs.byteLength+chunk.offsets.byteLength+chunk.runs.byteLength+chunk.palette.reduce((n,s)=>n+s.length*2,0);}
export function packWorldVoxelChunks(map){
 if(!map.blocks||typeof map.blocks!=='object'||Array.isArray(map.blocks))return null;
 const chunks=new Map(),heights=map.blockHeights||{},seenHeights=new Set();
 try{
  for(const [key,column]of Object.entries(map.blocks)){
   const [x,y]=key.split(',').map(Number);if(!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||key!==x+','+y||!column||!Object.keys(column).length)return null;
   const sx=Math.floor(x/16),sy=Math.floor(y/16),id=sx+','+sy,blocks=[];
   for(const [k,material]of Object.entries(column)){
    const z=Number(k),hkey=key+','+k;if(String(z)!==k||!Number.isInteger(z*2))return null;
    const height=Object.hasOwn(heights,hkey)?heights[hkey]:1;
    if(Object.hasOwn(heights,hkey)){if(height!==.5)return null;seenHeights.add(hkey);}
    blocks.push({z,material,height});
   }
   if(!chunks.has(id))chunks.set(id,[]);chunks.get(id).push({x:x-sx*16,y:y-sy*16,blocks});
  }
  if(seenHeights.size!==Object.keys(heights).length)return null;
  for(const [k,columns]of chunks)chunks.set(k,packVoxelColumns(columns.sort((a,b)=>a.y-b.y||a.x-b.x)));
  return chunks;
 }catch{return null;}
}
export function restoreWorldVoxelChunk(map,key,packed){
 const [sx,sy]=key.split(',').map(Number);if(!Number.isSafeInteger(sx)||!Number.isSafeInteger(sy)||key!==sx+','+sy||!map.blocks)throw Error('Invalid voxel chunk address');
 for(const c of unpackVoxelColumns(packed)){
  const k=(sx*16+c.x)+','+(sy*16+c.y);if(Object.hasOwn(map.blocks,k))throw Error('Duplicate voxel column');
  const column={};for(const b of c.blocks){column[b.z]=b.material;if(b.height===.5){if(!map.blockHeights)throw Error('Missing voxel heights');map.blockHeights[k+','+b.z]=.5;}}
  map.blocks[k]=column;
 }
}
