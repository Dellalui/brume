// Artistic voxel-edit brushes for fictional spells. These are not models of
// real explosives. All profiles are subordinate to the existing volume,
// material, protection and transactional edit budgets.
export const TERRAIN_PROFILES=Object.freeze([
 ['auto','Automatique selon le sort'],['classic','Cratère arrondi (classique)'],
 ['heavy','Rupture irrégulière'],['wide','Bassin large et peu profond'],
 ['scorch','Impact superficiel (feu)'],['strike','Percussion concentrée (foudre)'],
 ['fracture','Éclats superficiels (givre)'],['arcane','Rupture angulaire'],
 ['collapse','Implosion centrale'],['surface','Pas d’excavation du sol']
]);
export function normalizeTerrainProfile(value){return TERRAIN_PROFILES.some(([id])=>id===value)?value:'auto';}
export function terrainStyle(profile,preset,kind){
 const chosen=normalizeTerrainProfile(profile);if(chosen!=='auto')return chosen;
 if(preset==='meteor'||preset==='volcano')return 'heavy';
 return ({blast:'classic',fire:'scorch',ice:'fracture',storm:'strike',arcane:'arcane',dust:'surface',toxic:'surface',holy:'surface',void:'collapse',blackhole:'collapse',shockwave:'wide',distortion:'surface',nuclear:'wide'})[kind]||'classic';
}
const sat=v=>Math.max(0,Math.min(1,v));
function cellVariation(x,y){let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295;}
export function excavationDepth(style,r,hx,hy,x,y){
 if(style==='classic')return Infinity;if(style==='surface')return 0;
 const t=sat(Math.hypot(hx,hy)/r),edge=1-t*t,n=cellVariation(x,y);let depth=0;
 switch(style){
 case 'heavy':depth=r*(.43+.27*n)*edge;break;
 case 'wide':depth=r*.32*(1-t*t*t);break;
 case 'scorch':depth=Math.min(1.5,r*.18)*edge;break;
 case 'strike':depth=r*.68*sat(1-(t/.34)**2);break;
 case 'fracture':depth=Math.min(2,r*.30)*edge*(.35+.65*n);break;
 case 'arcane':depth=r*.46*sat(1-Math.max(hx,hy)/r)*(.78+.22*n);break;
 case 'collapse':depth=r*.85*(1-t)**2;break;
 default:return Infinity;
 }
 return Math.floor(Math.max(0,depth)*2+1e-8)/2;
}
export function debrisMotion(style){
 // Presentation-only trajectories in arbitrary game-animation units.
 return ({heavy:{spread:1.12,lift:1.25,color:'#8b7761'},wide:{spread:1.35,lift:.48,color:'#a58c70'},scorch:{spread:.75,lift:.65,color:'#554238'},strike:{spread:.38,lift:1.35,color:'#a0c6d9'},fracture:{spread:.82,lift:1.12,color:'#a7d9ed'},arcane:{spread:.86,lift:1.05,color:'#ae94cf'},collapse:{spread:.48,lift:.7,color:'#776381'}})[style]||{spread:1,lift:1,color:'#8b7861'};
}
