// Biomes are geographic/climatic regions, not per-cell random materials.
export const INLAND_WATER_LEVEL=6;
const row=(label,material,tint,color,vegetation='none',density=0)=>Object.freeze({label,material,tint,color,vegetation,density});
export const BIOMES=Object.freeze({
 deep_ocean:row('Océan profond','stone','#869b9d','#164967'),
 ocean:row('Océan','sand','#c5c5a8','#307ca2'),
 shelf:row('Plateau continental','sand','#eee7bf','#56b5c5'),
 lagoon:row('Lagune tropicale','sand','#fff5d0','#72c9c3'),
 lake:row('Lac','dirt','#a4a27d','#4296b3'),
 river:row('Rivière','dirt','#b4a17c','#4cb1c4'),
 marsh:row('Marais','dirt','#8b9874','#657e58','reeds',.65),
 mangrove:row('Mangrove','dirt','#819a77','#3d7660','tropical',.65),
 floodplain:row('Plaine alluviale','grass','#bce8a7','#86ac6a','reeds',.25),
 beach:row('Plage','sand','#fff2d0','#dbc493'),
 rocky_coast:row('Côte rocheuse','stone','#b2c0bf','#9ba8a3'),
 dunes:row('Dunes littorales','sand','#f4d8a0','#d9b678','shrub',.08),
 desert:row('Désert sableux','sand','#ffe3ae','#d7b16c','cactus',.08),
 rocky_desert:row('Désert rocheux','stone','#dbbc8e','#b5a17b','cactus',.07),
 badlands:row('Badlands','dirt','#e6a078','#b9754f','shrub',.06),
 steppe:row('Steppe','grass','#e1d097','#9ca36e','shrub',.18),
 savanna:row('Savane','grass','#e4d190','#b1a65c','savanna',.16),
 prairie:row('Prairie','grass','#d9edb5','#92b66a','shrub',.13),
 plains:row('Plaine tempérée','grass','#d5f1bc','#8bb66a','deciduous',.055),
 hills:row('Collines','grass','#c4e2ab','#82a462','deciduous',.17),
 woodland:row('Forêt claire','grass','#b2dca8','#6d9c61','deciduous',.30),
 temperate_forest:row('Forêt tempérée','grass','#a2cf9c','#527d4d','deciduous',.74),
 temperate_rainforest:row('Forêt tempérée humide','grass','#91c5a8','#386e55','deciduous',.90),
 tropical_seasonal:row('Forêt tropicale saisonnière','grass','#b3db83','#65974a','tropical',.48),
 tropical_rainforest:row('Forêt tropicale humide','grass','#89ca82','#347a3e','tropical',.94),
 taiga:row('Taïga','grass','#a7c4b4','#527e70','conifer',.68),
 boreal_forest:row('Forêt boréale humide','grass','#9abdaf','#396a60','conifer',.87),
 tundra:row('Toundra','grass','#bfc9b5','#9fae99','shrub',.07),
 polar_desert:row('Désert polaire','stone','#d1d6d0','#bac4c3'),
 ice_cap:row('Calotte neigeuse','snow','#e0eef9','#e2f0f5'),
 alpine_meadow:row('Prairie alpine','grass','#b9dcb6','#91b59b','shrub',.12),
 alpine_forest:row('Forêt subalpine','grass','#a4cdb3','#5b8669','conifer',.48),
 plateau:row('Haut plateau','stone','#d0c5a9','#a59d87','shrub',.09),
 rocky_mountain:row('Montagne rocheuse','stone','#c2c5c4','#888e91'),
 snowy_mountain:row('Haute montagne enneigée','snow','#eaf0f2','#dde5e9')
});
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
export function classifyBiome({height:h,water,waterKind,coast,temperature:t,humidity:m,mountain:r,erosion:e,drainage:d,peak=256,depth=128}){
 if(water!==null){
  if(waterKind==='lake')return 'lake';
  if(waterKind==='river')return 'river';
  if(-h>depth*.48)return 'deep_ocean';
  if(-h<Math.min(14,depth*.15))return t>.72&&-h<5?'lagoon':'shelf';
  return 'ocean';
 }
 const z=Math.max(0,h)/peak;
 if(t<.10&&z>.25)return 'ice_cap';
 if(z>.60||z>.40&&t<.20)return 'snowy_mountain';
 if(z>.32&&e>.62&&r<.58)return 'plateau';
 if(z>.44)return r>.55?'rocky_mountain':e>.55?'plateau':'alpine_meadow';
 if(z>.28&&r>.40)return m>.52&&t>.23?'alpine_forest':'alpine_meadow';
 if(h<3&&coast<.12)return r>.44||e<.25?'rocky_coast':t>.65&&m<.32?'dunes':'beach';
 if(h<12&&m>.73&&d>.43)return t>.70?'mangrove':'marsh';
 if(h<20&&d>.59&&m>.45)return 'floodplain';
 if(t<.14)return m>.52?'tundra':'polar_desert';
 if(t<.32)return m<.36?'tundra':m>.72?'boreal_forest':'taiga';
 if(t>.68){
  if(m<.22)return e<.33?'rocky_desert':'desert';
  if(m<.36)return e<.35&&r>.28?'badlands':'savanna';
  if(m<.57)return 'savanna';
  return m>.76?'tropical_rainforest':'tropical_seasonal';
 }
 if(m<.19)return t>.53&&e<.42?'badlands':'steppe';
 if(m<.36)return 'steppe';
 if(m<.48)return 'prairie';
 if(m>.77)return 'temperate_rainforest';
 if(m>.63)return 'temperate_forest';
 if(m>.55)return 'woodland';
 return r>.29?'hills':'plains';
}
// All inputs are world-space seeded fields. No random numbers, chunk-local
// state, erosion simulation or full-world arrays. The same function runs in
// preview, streaming workers, collisions and the near/far voxel renderer.
export function sampleBiomeTerrain(g,c,px,py,coast,hills,ridge){
 const peak=g.mountainHeight??256,depth=g.oceanDepth??128,relief=g.relief/100,rough=g.roughness/100;
 const inland=smooth(.015,.36,coast);
 const e=clamp(.5+c.erosion.GetNoise(px,py)*.90);
 const range=clamp(.5+c.mountains.GetNoise(px,py)*.95);
 const r=smooth(.28,.76,range)*(1-.55*e*(g.erosion??65)/100);
 const temperatureBase=clamp(.5+c.temperature.GetNoise(px,py)*1.12+((g.temperature??50)-50)*.012);
 const moistureBase=clamp(.5+c.humidity.GetNoise(px,py)*1.12+((g.humidity??50)-50)*.012+.10*(1-inland)-.12*r);
 const low=2+peak*(.018+relief*.065)*(.70+.30*hills);
 const mountains=peak*relief*r*(.20+.78*Math.pow(ridge,1.55));
 const detail=c.detail.GetNoise(px,py)*rough*(1.1+4*r)*(1-.65*e);
 // Climate also modifies topography: dunes in dry lowlands, smoother
 // wetland basins, and distinct rocky uplands instead of mountains everywhere.
 const dunes=temperatureBase>.62&&moistureBase<.33?rough*(1-r)*2.5*c.dunes.GetNoise(px,py):0;
 const land=low+inland*(mountains+detail+dunes);
 const seabed=-depth*(.014+.986*smooth(0,.72,-coast));
 let h=lerp(seabed,land,smooth(-.10,.12,coast)),water=null,waterKind=null;
 const riverField=Math.abs(c.river.GetNoise(px,py)),riverAmount=g.debug?.rivers===false?0:(g.rivers??35)/100;
 const width=.015+riverAmount*.065;
 const drainage=1-smooth(width,width*4,riverField);
 const basin=smooth(.29,.72,-c.basin.GetNoise(px,py));
 // Local lowland water, not a watershed solver. A fixed inland level keeps
 // nearby lakes/channels coherent and does not carve through mountain ranges.
 if(coast>.075&&r<.38&&h<35){
  const level=INLAND_WATER_LEVEL,riverMask=riverAmount>0?drainage*smooth(.075,.14,coast)*(1-smooth(.12,.38,r)):0;
  const lakeAmount=g.debug?.lakes===false?0:(g.lakes??30)/100;
  const lakeMask=lakeAmount>0?smooth(.64-.45*lakeAmount,.94-.30*lakeAmount,basin)*(.90+.10*moistureBase):0;
  if(riverMask>.02){h=lerp(h,Math.min(h,level-1.5-riverMask*2),riverMask);if(riverMask>.50&&h<level-.25){water=level;waterKind='river'}}
  if(lakeMask>.05){h=lerp(h,Math.min(h,level-2-lakeMask*4),lakeMask);if(lakeMask>.43&&h<level-.25){water=level;waterKind='lake'}}
 }
 h=clamp(Math.round(h*2)/2,-depth,peak)||0;
 if(h<0&&water===null){water=0;waterKind='ocean'}
 if(water!==null&&h>=water){water=null;waterKind=null}
 const temperature=clamp(temperatureBase-Math.max(0,h)/peak*.47);
 const humidity=clamp(moistureBase+drainage*.10-(temperature>.7?.08:0));
 const biome=classifyBiome({height:h,water,waterKind,coast,temperature,humidity,mountain:r,erosion:e,drainage,peak,depth});
 if(waterKind==='ocean'&&g.debug?.ocean===false){water=null;waterKind=null}
 if(g.debug?.terrain===false)h=water===null?2:water-2;
 const {material,tint}=BIOMES[biome];
 return {height:h,water,waterKind,material,tint,biome,temperature,humidity,erosion:e,continentalness:coast,mountain:r,drainage};
}
