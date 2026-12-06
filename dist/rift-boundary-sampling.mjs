// Deterministic angular sampling of a collision permission field.
export function boundaryDirection(u,v){
 const a=(u-.5)*Math.PI*2,b=(v-.5)*Math.PI,c=Math.cos(b);
 return {x:c*Math.cos(a),y:Math.sin(b),z:c*Math.sin(a)};
}
export function sampleRiftBoundary(center,radius,query,width=Math.max(256,Math.min(640,Math.ceil(radius*32/32)*32))){
 const height=width/2,data=new Uint8Array(width*height);let blocked=0;
 const lon=Array.from({length:width},(_,x)=>{const a=((x+.5)/width-.5)*Math.PI*2;return [Math.cos(a),Math.sin(a)];});
 for(let y=0;y<height;y++){
  const b=((y+.5)/height-.5)*Math.PI,c=Math.cos(b),py=center.y+radius*Math.sin(b);
  for(let x=0;x<width;x++){
   const allowed=query({x:center.x+radius*(c*lon[x][0]),y:py,z:center.z+radius*(c*lon[x][1])});
   if(!allowed){data[y*width+x]=255;blocked++;}
  }
 }
 return {data,width,height,blocked};
}
