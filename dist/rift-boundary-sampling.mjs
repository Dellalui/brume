// Deterministic angular sampling of a collision permission field.
export function boundaryDirection(u,v){
 const a=(u-.5)*Math.PI*2,b=(v-.5)*Math.PI,c=Math.cos(b);
 return {x:c*Math.cos(a),y:Math.sin(b),z:c*Math.sin(a)};
}
export function sampleRiftBoundary(center,radius,query,width=Math.max(128,Math.min(512,Math.ceil(radius*24/32)*32))){
 const height=width/2,data=new Uint8Array(width*height);let blocked=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const n=boundaryDirection((x+.5)/width,(y+.5)/height);
  const allowed=query({x:center.x+radius*n.x,y:center.y+radius*n.y,z:center.z+radius*n.z});
  if(!allowed){data[y*width+x]=255;blocked++;}
 }
 return {data,width,height,blocked};
}
