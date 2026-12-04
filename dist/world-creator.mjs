import * as W from './world.mjs';
import {environmentSettings,environmentLight} from './environment.mjs';
import {WEATHER_PRESETS,applyWeatherPreset} from './weather-presets.mjs';
import {TERRAIN_PRESETS,TERRAIN_COLORS,BIOMES,createTerrainGenerator,sampleGeneratedTerrain,landmassScale} from './terrain-generator.mjs';
const skyPresets=[
 ['natural','Naturel','#5286b5','#d9e3e0','#f1f1e9'],
 ['twilight','Crépusculaire','#695084','#e5a786','#f0b9b4'],
 ['fairy','Féerique','#3f618f','#b9c2ec','#e5d8ff'],
 ['grey','Gris / orageux','#52677b','#b4c0c5','#b2bec9']
];
const fields=['scale','landmass','ocean','oceanDepth','relief','mountainHeight','roughness','lakes','biomeScale','temperature','humidity','erosion','rivers','vegetation'];
const defaults=TERRAIN_PRESETS[0];
const debugKeys=["terrain","trees","vegetation","ocean","lakes","rivers","shadows","reflections"];
export function configureNewWorld(map,{generation=null,appearance={}}={}){
 if(generation)map.terrainGenerator=generation;
 W.prepareBlocks(map);
 const e=environmentSettings(map);
 applyWeatherPreset(e,appearance.weather||'fair');
 for(const k of ['zenith','horizon','cloudColor'])if(/^#[0-9a-f]{6}$/i.test(appearance[k]||''))e[k]=appearance[k];
 e.enabled=appearance.enabled!==false;map.environment=e;
 if(e.enabled&&e.syncLight){const l=environmentLight(e);Object.assign(map.lighting,{ambient:l.ambient,sunAngle:l.angle,sunPower:l.sun*.65});}
 if(generation)map.camera={...map.camera,mode:'fly',tilt:.6,fly:W.homeCamera(map)};
 return map;
}
export function generationLabel(map){if(!map.terrainGenerator)return 'Plat';return TERRAIN_PRESETS.find(p=>p.id===map.terrainGenerator.preset)?.label||'Personnalisé'}
export function mountWorldCreator(doc){
 const el=id=>doc.getElementById(id),terrain=el('newWorldTerrain'),preset=el('newWorldPreset'),sky=el('newWorldSkyPreset'),weather=el('newWorldWeather'),preview=el('newWorldPreview');
 const names={scale:'Scale',landmass:'Landmass',ocean:'Ocean',oceanDepth:'OceanDepth',relief:'Relief',mountainHeight:'MountainHeight',roughness:'Roughness',lakes:'Lakes',biomeScale:'BiomeScale',temperature:'Temperature',humidity:'Humidity',erosion:'Erosion',rivers:'Rivers',vegetation:'Vegetation'},field=k=>el('newWorld'+names[k]);
 const debugField=k=>el("newWorldDebug-"+k);
 const setDebug=enabled=>{for(const k of debugKeys)debugField(k).checked=enabled;refresh()};
 const option=(select,value,label)=>{const o=doc.createElement('option');o.value=value;o.textContent=label;select.append(o)};
 for(const p of TERRAIN_PRESETS)option(preset,p.id,p.label);option(preset,'custom','Personnalisé');
 for(const [id,label]of skyPresets)option(sky,id,label);option(sky,'custom','Personnalisé');
 for(const p of WEATHER_PRESETS)option(weather,p.id,p.label);
 let frame=0,lastKey='',lastGeneration=null;
 function randomSeed(){const b=new Uint32Array(1);globalThis.crypto.getRandomValues(b);el('newWorldSeed').value=String(b[0])}
 function dims(){
  const infinite=el('newWorldType').value==='infinite';
  const w=infinite?W.INFINITE_MAP_SIZE:Math.max(8,Math.min(4096,Math.round(Number(el('newWorldWidth').value)||32))),h=infinite?W.INFINITE_MAP_SIZE:Math.max(8,Math.min(4096,Math.round(Number(el('newWorldHeight').value)||24)));
  return {infinite,w,h,x:Math.floor(w/2),y:Math.floor(h/2)};
 }
 function config(){
  if(terrain.value!=='generated')return null;
  const d=dims(),input={preset:preset.value,seed:el('newWorldSeed').value.trim()||'brume',...Object.fromEntries(fields.map(k=>[k,Number(field(k).value)]))};
  const debug=Object.fromEntries(debugKeys.filter(k=>!debugField(k).checked).map(k=>[k,false]));
  const key=JSON.stringify([input,d.x,d.y]);
  if(lastKey!==key){lastKey=key;lastGeneration=createTerrainGenerator(input,d.x,d.y);}
  // New worlds use organic trees; never migrate existing maps.
  const treeMode='organic';
  return Object.freeze({...lastGeneration,treeMode,...(Object.keys(debug).length?{debug:Object.freeze(debug)}:{})});
 }
 function draw(){
  frame=0;const g=config();if(!g)return;
  const d=dims(),ctx=preview.getContext('2d'),w=preview.width,h=preview.height;
  const spanX=d.infinite?Math.max(512,landmassScale(g)*4):d.w,spanY=d.infinite?spanX*h/w:d.h,ox=d.infinite?d.x-spanX/2:0,oy=d.infinite?d.y-spanY/2:0;
  const img=ctx.createImageData(w,h);
  let wet=0,min=Infinity,max=-Infinity;const biomes=new Map();
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const p=sampleGeneratedTerrain(g,ox+(x+.5)*spanX/w,oy+(y+.5)*spanY/h);
   min=Math.min(min,p.height);max=Math.max(max,p.height);if(p.water!==null)wet++;
   if(p.biome)biomes.set(p.biome,(biomes.get(p.biome)||0)+1);
   const hex=(p.water===null&&['ocean','lake','river','deep_ocean','shelf','lagoon'].includes(p.biome)?TERRAIN_COLORS[p.material]:BIOMES[p.biome]?.color)||TERRAIN_COLORS[p.water!==null?'water':p.material]||TERRAIN_COLORS.grass,n=parseInt(hex.slice(1),16),shade=p.water!==null?.72+.28*Math.max(0,1+p.height/(g.oceanDepth||12)):.78+.22*Math.min(1,Math.max(0,p.height)/(g.mountainHeight||24)),i=(y*w+x)*4;
   img.data[i]=Math.round((n>>16&255)*shade);img.data[i+1]=Math.round((n>>8&255)*shade);img.data[i+2]=Math.round((n&255)*shade);img.data[i+3]=255;
  }
  ctx.putImageData(img,0,0);const px=(d.x-ox)/spanX*w,py=(d.y-oy)/spanY*h;ctx.strokeStyle='#f9e7b7';ctx.lineWidth=1;ctx.beginPath();ctx.arc(px,py,3.5,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(px-6,py);ctx.lineTo(px+6,py);ctx.moveTo(px,py-6);ctx.lineTo(px,py+6);ctx.stroke();
  el('newWorldPreviewInfo').textContent='Aperçu : '+Math.round(wet/(w*h)*100)+' % d’eau · relief '+min+' à '+max+' cases · échelle continentale : '+Math.round(landmassScale(g)).toLocaleString('fr-FR')+' cases · largeur de l’aperçu : '+Math.round(spanX).toLocaleString('fr-FR')+' cases · '+biomes.size+' biomes dans l’aperçu · repère : départ';
  const legend=el('newWorldBiomeLegend');legend.replaceChildren();for(const [id,count]of [...biomes].sort((a,b)=>b[1]-a[1])){const item=doc.createElement('span');item.style.cssText='display:inline-flex;align-items:center;gap:4px;margin:2px 8px 2px 0';const dot=doc.createElement('span');dot.style.cssText='display:inline-block;width:10px;height:10px;border-radius:2px;background:'+BIOMES[id].color;item.append(dot,doc.createTextNode(BIOMES[id].label+' '+Math.round(count/(w*h)*100)+' %'));legend.append(item)}
 }
 function refresh(){
  const generated=terrain.value==='generated';el('newWorldGeneration').hidden=!generated;
  for(const k of fields){const v=field(k);el(v.id+'Value').textContent=v.value+(['scale','oceanDepth','mountainHeight'].includes(k)?' cases':['landmass','biomeScale'].includes(k)?' ×':' %')}
  if(frame)cancelAnimationFrame(frame);frame=generated?requestAnimationFrame(draw):0;
 }
 function applyPreset(){const p=TERRAIN_PRESETS.find(p=>p.id===preset.value);if(p)for(const k of fields)field(k).value=p[k];refresh()}
 function applySky(){const p=skyPresets.find(p=>p[0]===sky.value);if(p){el('newWorldZenith').value=p[2];el('newWorldHorizon').value=p[3];el('newWorldCloudColor').value=p[4]}}
 terrain.onchange=()=>{if(terrain.value==='generated'&&el('newWorldType').value==='limited'&&el('newWorldWidth').value==='32'&&el('newWorldHeight').value==='24'){el('newWorldWidth').value=256;el('newWorldHeight').value=256;}refresh()};
 preset.onchange=applyPreset;sky.onchange=applySky;
 for(const k of fields)field(k).oninput=()=>{preset.value='custom';refresh()};
 for(const id of ['newWorldWidth','newWorldHeight','newWorldSeed'])el(id).addEventListener('input',refresh);
 for(const id of ['newWorldZenith','newWorldHorizon','newWorldCloudColor'])el(id).addEventListener('input',()=>sky.value='custom');
 for(const k of debugKeys)debugField(k).onchange=refresh;
 el('newWorldDebugAll').onclick=()=>setDebug(true);el('newWorldDebugNone').onclick=()=>setDebug(false);
 el('newWorldReroll').onclick=()=>{randomSeed();refresh()};
 return {reset(){if(el('newWorldTreeMode'))el('newWorldTreeMode').value='organic';for(const k of debugKeys)debugField(k).checked=true;terrain.value='flat';preset.value=defaults.id;applyPreset();randomSeed();sky.value='natural';applySky();weather.value='fair';el('newWorldSkyEnabled').checked=true;lastKey='';refresh()},refresh,config,apply(map){return configureNewWorld(map,{generation:config(),appearance:{enabled:el('newWorldSkyEnabled').checked,weather:weather.value,zenith:el('newWorldZenith').value,horizon:el('newWorldHorizon').value,cloudColor:el('newWorldCloudColor').value}})}};
}
