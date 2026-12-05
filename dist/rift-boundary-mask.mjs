import * as T from './vendor/three.module.min.js';
import {createPortalBoundaryQuery} from './navigation.mjs';
import {sampleRiftBoundary} from './rift-boundary-sampling.mjs';
// This texture represents collision permission only, never scene color.
export function createRiftBoundaryMask(map,center,radius){
 const mask=sampleRiftBoundary(center,radius,createPortalBoundaryQuery(map,center,radius));
 const texture=new T.DataTexture(mask.data,mask.width,mask.height,T.RedFormat,T.UnsignedByteType);
 texture.minFilter=T.NearestFilter;texture.magFilter=T.NearestFilter;texture.wrapS=T.RepeatWrapping;texture.generateMipmaps=false;texture.needsUpdate=true;
 return {...mask,texture};
}
