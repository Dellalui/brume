import {applyWeatherPreset} from './weather-presets.mjs';
// Game time is stored with each world's environment, never as a real-world
// timestamp. A clock does not catch up while its world/tab is inactive.
export const CLOCK_RATES=Object.freeze([1,10,60,300,900]);
export const WEATHER_TYPES=Object.freeze(['clear','rain','snow']);
export const SEASONS=Object.freeze(['spring','summer','autumn','winter']);
const finite=(v,fallback)=>typeof v==='number'&&Number.isFinite(v)?v:fallback;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const wrapHour=h=>((finite(h,14)%24)+24)%24;
export function normalizeWorldTime(e={}){
 return {hour:wrapHour(e.hour),day:clamp(Math.floor(finite(e.day,1)),1,1e9),clockRunning:e.clockRunning===true,clockRate:CLOCK_RATES.includes(e.clockRate)?e.clockRate:60};
}
export function formatWorldHour(hour){
 const minutes=Math.floor(wrapHour(hour)*60+1e-7)%1440;
 return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}
export function advanceWorldTime(e,elapsedMs){
 const t=normalizeWorldTime(e);
 if(!t.clockRunning||!Number.isFinite(elapsedMs)||elapsedMs<=0)return false;
 const total=t.hour+elapsedMs*t.clockRate/3600000;
 Object.assign(e,{hour:wrapHour(total),day:Math.min(1e9,t.day+Math.floor(total/24)),clockRunning:true,clockRate:t.clockRate});return true;
}
export function weatherAction(e,action,value){
 const t=normalizeWorldTime(e);
 switch(action){
  case 'preset':return applyWeatherPreset(e,value);
  case 'toggleClock':Object.assign(e,t,{clockRunning:!t.clockRunning});break;
  case 'rate':if(!CLOCK_RATES.includes(value))return false;e.clockRate=value;break;
  case 'hour':if(!Number.isFinite(value))return false;e.hour=wrapHour(value);break;
  case 'shiftHour':if(!Number.isFinite(value))return false;e.hour=wrapHour(t.hour+value);break;
  case 'sky':e.enabled=!e.enabled;break;
  case 'syncLight':e.syncLight=e.syncLight===false;break;
  case 'weather':if(!WEATHER_TYPES.includes(value))return false;e.weather=value;break;
  case 'season':if(!SEASONS.includes(value))return false;e.season=value;break;
  case 'clouds':case 'intensity':case 'wind':case 'weatherFog':
   if(!Number.isFinite(value))return false;
   e[action]=Math.round(clamp(value,0,action==='wind'?2:1)*20)/20;break;
  default:return false;
 }
 return true;
}
export function createWorldClock(){
 let previous=null;
 return {reset(){previous=null;},tick(map,now,visible=true){
  const e=map?.environment,t=normalizeWorldTime(e);
  if(!visible||!e||!t.clockRunning||!Number.isFinite(now)){previous=null;return false;}
  const same=previous?.map===map&&previous.env===e&&previous.hour===t.hour&&previous.day===t.day&&previous.rate===t.clockRate;
  const elapsed=same?now-previous.now:0;
  // A suspended machine or a throttled background tab never jumps a day.
  const changed=elapsed>0&&elapsed<=10000&&advanceWorldTime(e,elapsed);
  const n=normalizeWorldTime(e);previous={map,env:e,now,hour:n.hour,day:n.day,rate:n.clockRate};
  return !!changed;
 }};
}
