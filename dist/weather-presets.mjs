// Weather presets are atmospheric parameters, not graphics profiles.
const profile=(id,label,weather,clouds,cloudHeight,wind,intensity,weatherFog)=>Object.freeze({id,label,settings:Object.freeze({weather,clouds,cloudHeight,wind,intensity,weatherFog})});
export const WEATHER_PRESETS=Object.freeze([
 profile('sunny','Grand soleil','clear',.05,60,.10,0,0),
 profile('fair','Éclaircies','clear',.40,52,.25,0,0),
 profile('overcast','Couvert','clear',.95,36,.40,0,.08),
 profile('windy','Vent fort','clear',.55,48,1.65,0,.02),
 profile('drizzle','Bruine','rain',.85,34,.25,.25,.16),
 profile('rain','Pluie','rain',.95,32,.65,.60,.20),
 profile('downpour','Forte pluie','rain',1,27,1.10,.90,.30),
 profile('storm','Tempête','rain',1,23,2,1,.42),
 profile('snow','Neige légère','snow',.75,40,.20,.40,.12),
 profile('blizzard','Blizzard','snow',1,25,2,1,.65),
 profile('mist','Brume','clear',.60,40,.05,0,.32),
 profile('fog','Brouillard','clear',.95,25,.05,0,.80)
]);
export function applyWeatherPreset(environment,id){
 const p=WEATHER_PRESETS.find(p=>p.id===id);if(!p)return false;
 Object.assign(environment,p.settings,{enabled:true});return true;
}
export function activeWeatherPreset(e){
 if(!e?.enabled)return null;
 return WEATHER_PRESETS.find(p=>Object.entries(p.settings).every(([k,v])=>typeof v==='number'?Number.isFinite(e[k])&&Math.abs(e[k]-v)<1e-6:e[k]===v))||null;
}
