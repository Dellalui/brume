// Shared normalized aperture contract for physics, mesh picking and GPU
// shading. The mesh remains a padded, near-plane-safe quad: no separate
// decorative ring can detach from the membrane.
export const PORTAL_SHAPE_OPTIONS=Object.freeze([
 ['circle','Cercle'],['arch','Arche'],['gate','Porte'],['rift','Faille'],
 ['crack','Fissure'],['tear','Déchirure'],['lens','Lentille'],
 ['bubble','Bulle organique'],['shatter','Brèche cristalline']
].map(Object.freeze));
export const PORTAL_SHAPES=Object.freeze(PORTAL_SHAPE_OPTIONS.map(([id])=>id));
export const PORTAL_APERTURE_PAD=1.10;
export const portalHalfWidth=w=>Math.max(.2,w||1)/2;
export const portalHalfHeight=h=>Math.max(.1,h||1)/2;
export const portalShapeIndex=shape=>Math.max(0,PORTAL_SHAPES.indexOf(shape));
export const DEFAULT_PORTAL_FRAME_WIDTH=.075;
export function portalFrameWidth(value){
 return Number.isFinite(value)?Math.max(.015,Math.min(.2,value)):DEFAULT_PORTAL_FRAME_WIDTH;
}
// Each row is [height, left edge, right edge]. Linear interpolation
// defines a closed, simple polygon, including the pointed endpoints.
// CPU and shader are generated from these exact same profile rows.
const strips=Object.freeze({
 crack:[[-1,.10,.10],[-.83,-.18,.09],[-.61,-.32,.16],[-.39,-.10,.39],[-.18,-.38,.22],[0,-.34,.34],[.24,-.15,.42],[.46,-.43,.17],[.68,-.08,.27],[.86,-.25,-.03],[1,.09,.09]],
 tear:[[-1,-.28,-.28],[-.82,-.63,.24],[-.62,-.43,.68],[-.40,-.86,.52],[-.20,-.73,.91],[0,-.9,.84],[.23,-.63,.96],[.44,-.91,.54],[.65,-.48,.77],[.84,-.36,.28],[1,.20,.20]],
 shatter:[[-1,-.12,-.12],[-.79,-.67,.52],[-.53,-.42,.97],[-.29,-.99,.64],[0,-.78,.96],[.26,-.98,.49],[.53,-.44,.88],[.76,-.62,.31],[1,.16,.16]]
});
const RIFT_AMPLITUDE=.0275,LENS_PINCH=.36,BUBBLE_BASE=.94,BUBBLE_3=.045,BUBBLE_5=.035;
function stripRadius(rows,x,y){
 const py=Math.max(-1,Math.min(1,y));let a=rows[0],b=rows[1];
 for(let j=1;j<rows.length;j++){a=rows[j-1];b=rows[j];if(py<=b[0])break;}
 const t=(py-a[0])/(b[0]-a[0]),left=a[1]+(b[1]-a[1])*t,right=a[2]+(b[2]-a[2])*t;
 return Math.max(Math.abs(y),Math.abs(x-(left+right)*.5)/Math.max(.00001,(right-left)*.5));
}
// A value of 1 is the exact silhouette; <1 is the traversable interior.
// Do not use a separate circular Fresnel radius for non-circular portals.
export function portalShapeRadius(shape,x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y))return Infinity;
 if(shape==='gate'||shape==='arch'&&y<0)return Math.max(Math.abs(x),Math.abs(y));
 if(Object.hasOwn(strips,shape))return stripRadius(strips[shape],x,y);
 const r=Math.hypot(x,y);
 if(shape==='lens')return r+LENS_PINCH*Math.abs(x);
 if(shape==='rift'||shape==='bubble'){
  const a=Math.atan2(y,x+.000011);
  if(shape==='rift')return r/(1+RIFT_AMPLITUDE*Math.sin(13*a));
  return r/(BUBBLE_BASE+BUBBLE_3*Math.sin(3*a+.7)+BUBBLE_5*Math.sin(5*a-1.1));
 }
 return r;
}
export const portalShapeContains=(shape,x,y)=>portalShapeRadius(shape,x,y)<1;
export const isPortalItem=item=>item?.kind==='object'&&item.type==='portal';
export const portalSlotShape=item=>PORTAL_SHAPES.includes(item?.portalShape)?item.portalShape:PORTAL_SHAPES.includes(item?.variant)?item.variant:'circle';
export const portalShapeName=shape=>PORTAL_SHAPE_OPTIONS[portalShapeIndex(shape)][1];
// A cached outline of the aperture, shared by UI icons and editor-only
// edge tolerance. No render geometry or per-frame textures are needed.
const outlines=new Map();
export function portalShapeOutline(shape){
 shape=PORTAL_SHAPES[portalShapeIndex(shape)];
 if(outlines.has(shape))return outlines.get(shape);
 let points;
 if(Object.hasOwn(strips,shape)){
  const rows=strips[shape];points=rows.map(([y,left])=>[left,y]).concat(rows.slice(1,-1).reverse().map(([y,,right])=>[right,y]));
 }else if(shape==='gate')points=[[-1,-1],[1,-1],[1,1],[-1,1]];
 else if(shape==='arch')points=[[-1,-1],[1,-1],...Array.from({length:49},(_,j)=>[Math.cos(j*Math.PI/48),Math.sin(j*Math.PI/48)])];
 else points=Array.from({length:128},(_,j)=>{const a=j*Math.PI/64,x=Math.cos(a),y=Math.sin(a),r=portalShapeRadius(shape,x,y);return [x/r,y/r]});
 points=Object.freeze(points.map(Object.freeze));outlines.set(shape,points);return points;
}
const f=n=>Number.isInteger(n)?n.toFixed(1):String(n);
function stripGLSL(id,rows){
 const branches=rows.slice(1).map((b,j)=>{
  const a=rows[j],t='clamp((py-('+f(a[0])+'))/'+f(b[0]-a[0])+',0.,1.)';
  return (j===0?'if':'else if')+'(py<='+f(b[0])+'){edges=mix(vec2('+f(a[1])+','+f(a[2])+'),vec2('+f(b[1])+','+f(b[2])+'),'+t+');}';
 }).join('\n');
 return 'if(s=='+f(portalShapeIndex(id))+'){float py=clamp(p.y,-1.,1.);vec2 edges=vec2(0.);'+branches+'return max(abs(p.y),abs(p.x-(edges.x+edges.y)*.5)/max(.00001,(edges.y-edges.x)*.5));}';
}
export const portalShapeGLSL=[
 'float portalRadius(float s,vec2 p){',
 'if(s=='+f(portalShapeIndex('gate'))+'||(s=='+f(portalShapeIndex('arch'))+'&&p.y<0.))return max(abs(p.x),abs(p.y));',
 ...Object.entries(strips).map(([id,rows])=>stripGLSL(id,rows)),
 'float r=length(p);',
 'if(s=='+f(portalShapeIndex('lens'))+')return r+'+f(LENS_PINCH)+'*abs(p.x);',
 'if(s=='+f(portalShapeIndex('rift'))+')return r/(1.+'+f(RIFT_AMPLITUDE)+'*sin(13.*atan(p.y,p.x+.000011)));',
 'if(s=='+f(portalShapeIndex('bubble'))+'){float a=atan(p.y,p.x+.000011);return r/('+f(BUBBLE_BASE)+'+'+f(BUBBLE_3)+'*sin(3.*a+.7)+'+f(BUBBLE_5)+'*sin(5.*a-1.1));}',
 'return r;}'
].join('\n');
