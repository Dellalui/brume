import * as T from './vendor/three.module.min.js';
import {generatedGroundValue,hasGeneratedTerrain} from './terrain-generator.mjs';
import {groundAt} from './blocks.mjs';
import {seasonColor} from './environment.mjs';

// The cover belongs to the higher column, not the lower wall owner.
export function wallCoverForSurface(surface,season='summer'){
 const kind={0:'grass',3:'snow',4:'sand'}[surface?.type];
 if(!kind)return '';
 const tint=surface.biome&&surface.tint?surface.tint:kind==='grass'?'season:'+season:'#ffffff';
 return kind+'|'+tint;
}
export function wallCoverAt(map,x,y){
 const season=map.environment?.season||'summer';
 if(hasGeneratedTerrain(map))return wallCoverForSurface(generatedGroundValue(map,x,y,season==='winter'),season);
 const type=groundAt(map,x,y)<0?2:map.floor?.[x+','+y]?1:season==='winter'?3:0;
 return wallCoverForSurface({type},season);
}
// Store the cover selector and linear RGB tint in the existing instanceColor
// attribute. The wall shader decodes it and bypasses ordinary vertex coloring,
// so the underlying earth is never tinted and no extra draw calls are needed.
export function wallCoverColor(cover){
 const [kind,tint]=(cover||'').split('|'),code={grass:1,snow:2,sand:3}[kind]||0;
 if(!code)return new T.Color().setRGB(0,0,0);
 const c=tint?.startsWith('season:')?seasonColor('#ffffff',tint.slice(7)):new T.Color(tint||'#ffffff');
 c.r+=code*2;
 return c;
}
