import * as T from './vendor/three.module.min.js';
// A proper reflected camera sees objects outside the main viewport.
// Oblique near-plane clipping excludes everything below the water,
// without modifying/recompiling each world material.
export function reflectedWaterCamera(main,level,mirror=new T.PerspectiveCamera()){
 if(!main?.isPerspectiveCamera||!Number.isFinite(level))return null;
 main.updateMatrixWorld(true);
 const eye=new T.Vector3().setFromMatrixPosition(main.matrixWorld);
 if(eye.y<=level+.005)return null;
 const dir=main.getWorldDirection(new T.Vector3()),up=new T.Vector3().setFromMatrixColumn(main.matrixWorld,1).normalize();
 eye.y=2*level-eye.y;dir.y=-dir.y;up.y=-up.y;
 mirror.position.copy(eye);mirror.up.copy(up);
 mirror.near=main.near;mirror.far=main.far;mirror.fov=main.fov;mirror.aspect=main.aspect;mirror.layers.mask=main.layers.mask;
 mirror.lookAt(eye.clone().add(dir));mirror.updateMatrixWorld(true);
 mirror.projectionMatrix.copy(main.projectionMatrix);
 const plane=new T.Plane(new T.Vector3(0,1,0),-level-.004).applyMatrix4(mirror.matrixWorldInverse);
 const clip=new T.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant),m=mirror.projectionMatrix.elements;
 const q=new T.Vector4((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14]);
 const denom=clip.dot(q);if(!Number.isFinite(denom)||denom<1e-7)return null;
 clip.multiplyScalar(2/denom);
 m[2]=clip.x;m[6]=clip.y;m[10]=clip.z+1;m[14]=clip.w;
 mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
 return mirror;
}
// Work in camera-relative coordinates to avoid float32 cancellation on
// the 262144-cell world. CPU doubles remove the shared world translation.
export function reflectionViewTransform(main,mirror,out=new T.Matrix4()){
 return out.multiplyMatrices(mirror.matrixWorldInverse,main.matrixWorld).premultiply(mirror.projectionMatrix);
}
