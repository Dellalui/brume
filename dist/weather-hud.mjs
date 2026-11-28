import {ARCANE} from './arcane-theme.mjs';
import {WEATHER_PRESETS,activeWeatherPreset} from './weather-presets.mjs';
import {CLOCK_RATES,SEASONS,formatWorldHour} from './world-clock.mjs';
const WEATHER_LABEL={clear:'Temps sec',rain:'Pluie',snow:'Neige'};
const SEASON_LABEL={spring:'Printemps',summer:'Été',autumn:'Automne',winter:'Hiver'};
export function weatherHudLayout(w,h,expanded=false,building=false){
 const width=Math.min(510,Math.max(0,w-16)),y=w>=1000?8:building&&w<820?150:44;
 const open=expanded&&h-y>=249,height=open?242:48,x=(w-width)/2,pad=9,gap=5;
 const panel={x,y,w:width,h:height},header={x:x+pad,y:y+7,w:width-2*pad,h:34};
 const cols=(r,weights)=>{const usable=r.w-gap*(weights.length-1),total=weights.reduce((a,b)=>a+b,0);let left=r.x;return weights.map(v=>{const q={x:left,y:r.y,w:usable*v/total,h:r.h};left+=q.w+gap;return q})};
 const [clock,weather,wind,toggle,expand]=cols(header,width<350?[1.28,1,.72,.75,.38]:[1.3,1.1,.75,.78,.42]);
 const row=(dy,height=25)=>({x:x+pad,y:y+dy,w:width-2*pad,h:height});
 const [presetTab,manualTab]=cols(row(53),[1,1]);
 const [sky,clear,rain,snow]=cols(row(88),[1,1,1,1]),[season,rate,sync,advanced]=cols(row(118),[1,1,1,1]);
 const [back,hour,forward]=cols(row(148,30),[.6,3,.6]),[clouds,windSlider,intensity,fog]=cols(row(187,37),[1,1,1,1]);
 const n=width<400?3:4,presets={};
 for(let i=0;i<WEATHER_PRESETS.length;i++){
  const cells=cols(row(87+Math.floor(i/n)*34,29),Array(n).fill(1));presets[WEATHER_PRESETS[i].id]=cells[i%n];
 }
 return {panel,open,clock,weather,wind,toggle,expand,presetTab,manualTab,presets,sky,clear,rain,snow,season,rate,sync,advanced,back,hour,forward,clouds,windSlider,intensity,fog};
}
export function weatherSliderValue(r,x,max,step){
 const fraction=Math.max(0,Math.min(1,(x-r.x-7)/Math.max(1,r.w-14)));
 return Math.min(max,Math.round(fraction*max/step)*step);
}
function dial(ctx,x,y,hour){
 ctx.save();ctx.strokeStyle=ARCANE.gold;ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.stroke();
 for(let i=0;i<4;i++){const a=i*Math.PI/2;ctx.beginPath();ctx.moveTo(x+Math.sin(a)*8,y-Math.cos(a)*8);ctx.lineTo(x+Math.sin(a)*10,y-Math.cos(a)*10);ctx.stroke()}
 for(const [a,len]of [[hour*Math.PI/6,5.5],[hour*2*Math.PI,8]]){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.sin(a)*len,y-Math.cos(a)*len);ctx.stroke()}
 ctx.restore();
}
export function drawWeatherHud(ctx,s,w,h,expanded,ui){
 const d=s.weather;if(!d||s.open||w<230)return;
 const l=weatherHudLayout(w,h,expanded,s.building),{panel,region,button,text,box,toggle,act,advanced,cursor,page='presets',setPage}=ui;
 const preset=activeWeatherPreset(d);
 const r=l.panel;panel(r);region(r,'weather-panel',()=>{});
 function info(a,id,label,detail,run,clock=false){
  box(a,'#142724');const narrow=a.w<90,withDial=clock&&!narrow;
  if(withDial)dial(ctx,a.x+15,a.y+17,d.hour);
  const offset=withDial?12:0,x=a.x+a.w/2+offset;
  text(label,x,a.y+11,a.w-12-offset*2,clock?14:11,ARCANE.fg,'center',700);
  text(detail,x,a.y+25,a.w-10-offset*2,9,ARCANE.muted,'center');
  region(a,id,run);
 }
 info(l.clock,'weather-clock',formatWorldHour(d.hour),'Jour '+d.day,toggle,true);
 info(l.weather,'weather-summary',d.enabled?(preset?.label||(d.weatherFog>=.55?'Brouillard':d.weather==='clear'&&d.clouds>=.7?'Couvert':WEATHER_LABEL[d.weather]||'Temps sec')):'Ciel inactif',SEASON_LABEL[d.season]||'Été',toggle);
 info(l.wind,'weather-wind-summary','Vent',Math.round(d.wind*100)+' %',toggle);
 button(l.toggle,'weather-toggle-clock',d.clockRunning?'Ⅱ Pause':'▶ Temps',()=>act('toggleClock'),d.clockRunning);
 button(l.expand,'weather-expand',l.open?'−':'+',toggle,l.open);
 if(!l.open)return;
 button(l.presetTab,'weather-presets-tab','Préréglages',()=>setPage?.('presets'),page==='presets');
 button(l.manualTab,'weather-manual-tab','Réglages manuels',()=>setPage?.('manual'),page==='manual');
 if(page==='presets'){
  for(const p of WEATHER_PRESETS)button(l.presets[p.id],'weather-preset-'+p.id,p.label,()=>act('preset',p.id),preset?.id===p.id);
  if(r.w>=400)text(preset?'Météo active : '+preset.label:'Météo personnalisée',r.x+r.w/2,r.y+r.h-15,r.w-24,10,ARCANE.muted,'center');
  return;
 }
 button(l.sky,'weather-sky',d.enabled?'Ciel : oui':'Ciel : non',()=>act('sky'),d.enabled);
 for(const k of ['clear','rain','snow'])button(l[k],'weather-'+k,WEATHER_LABEL[k],()=>act('weather',k),d.weather===k);
 button(l.season,'weather-season',SEASON_LABEL[d.season]||'Été',()=>act('season',SEASONS[(SEASONS.indexOf(d.season)+1)%SEASONS.length]));
 button(l.rate,'weather-rate','Vitesse ×'+d.clockRate,()=>act('rate',CLOCK_RATES[(CLOCK_RATES.indexOf(d.clockRate)+1)%CLOCK_RATES.length]));
 button(l.sync,'weather-sync',d.syncLight?'Soleil lié':'Soleil libre',()=>act('syncLight'),d.syncLight);
 button(l.advanced,'weather-advanced','Avancé',advanced);
 button(l.back,'weather-hour-back','−1 h',()=>act('shiftHour',-1));
 button(l.forward,'weather-hour-forward','+1 h',()=>act('shiftHour',1));
 function slider(a,id,label,value,max,step,fmt){
  box(a,'#101f1c');text(label,a.x+7,a.y+9,a.w*.58,10,ARCANE.muted);
  text(fmt(value),a.x+a.w-7,a.y+9,a.w*.42-6,10,ARCANE.fg,'right',650);
  const xx=a.x+7,ww=Math.max(1,a.w-14),yy=a.y+a.h-12,f=Math.max(0,Math.min(1,value/max));
  ctx.fillStyle='#071412';ctx.fillRect(xx,yy,ww,5);ctx.fillStyle=ARCANE.gold;ctx.fillRect(xx,yy,ww*f,5);
  ctx.fillStyle=ARCANE.fg;ctx.fillRect(xx+ww*f-1,yy-2,3,9);
  region(a,'weather-slider-'+id,()=>act(id,weatherSliderValue(a,cursor().x,max,step)));
 }
 slider(l.hour,'hour','Heure',d.hour,23.983333333333334,1/60,formatWorldHour);
 slider(l.clouds,'clouds','Nuages',d.clouds,1,.05,v=>Math.round(v*100)+' %');
 slider(l.windSlider,'wind','Vent',d.wind,2,.05,v=>Math.round(v*100)+' %');
 slider(l.intensity,'intensity','Précip.',d.intensity,1,.05,v=>Math.round(v*100)+' %');
 slider(l.fog,'weatherFog','Brume',d.weatherFog||0,1,.05,v=>Math.round(v*100)+' %');
}
