import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as W from '../dist/world.mjs';
import {environmentSettings} from '../dist/environment.mjs';
import {normalizeWorldTime,formatWorldHour,advanceWorldTime,createWorldClock,weatherAction} from '../dist/world-clock.mjs';
import {weatherHudLayout,weatherSliderValue} from '../dist/weather-hud.mjs';
import {partition,assemble} from '../dist/world-storage.mjs';
const map=W.newInfiniteMap('clock','Clock'),other=W.newMap('other','Other');
assert.deepEqual(normalizeWorldTime({}),{hour:14,day:1,clockRunning:false,clockRate:60});
assert.equal(environmentSettings(map).clockRunning,false);
map.environment=environmentSettings(map);const e=map.environment;
assert.equal(advanceWorldTime(e,1000),false);
assert(weatherAction(e,'toggleClock'));assert(advanceWorldTime(e,60000));assert.equal(e.hour,15);
e.hour=23.99;advanceWorldTime(e,1000);assert.equal(e.day,2);assert(e.hour<.02);
assert.equal(formatWorldHour(24),'00:00');assert.equal(formatWorldHour(13.5),'13:30');
assert(weatherAction(e,'hour',6));assert.equal(e.hour,6);assert.equal(e.day,2);
assert(!weatherAction(e,'rate',100000));assert(weatherAction(e,'rate',300));assert(weatherAction(e,'wind',2.2));assert.equal(e.wind,2);
assert(weatherAction(e,'weather','rain'));assert(!weatherAction(e,'weather','unknown'));assert(weatherAction(e,'season','winter'));
const c=createWorldClock();assert(!c.tick(map,0));assert(c.tick(map,1000));const before=e.hour;
assert(!c.tick(other,2000));assert(!c.tick(map,3000));assert.equal(e.hour,before);
assert(c.tick(map,4000));const hidden=e.hour;
assert(!c.tick(map,5000,false));assert(!c.tick(map,90000));assert.equal(e.hour,hidden);assert(c.tick(map,91000));
assert(!c.tick(map,120000));weatherAction(e,'toggleClock');const paused=e.hour;assert(!c.tick(map,121000));assert.equal(e.hour,paused);
const world={version:4,active:map.id,maps:[map,other]};assert.deepEqual(assemble([...partition(world).values()]).maps[0].environment,e);
for(const w of [250,320,640,900,1280,1920]){
 const a=weatherHudLayout(w,800,true,true);assert(a.panel.x>=0&&a.panel.x+a.panel.w<=w);assert.equal(a.panel.x,(w-a.panel.w)/2);assert(a.open);
 for(const k of ['clock','weather','wind','toggle','expand','sky','clear','rain','snow','season','rate','sync','advanced','hour','back','forward','clouds','windSlider','intensity','fog','presetTab','manualTab']){
  const r=a[k];assert(r.w>0&&r.x>=a.panel.x&&r.x+r.w<=a.panel.x+a.panel.w+1e-8&&r.y+r.h<=a.panel.y+a.panel.h);
 }
 assert.equal(weatherSliderValue(a.windSlider,a.windSlider.x,2,.05),0);assert.equal(weatherSliderValue(a.windSlider,a.windSlider.x+a.windSlider.w,2,.05),2);
}
const source=readFileSync(new URL('../dist/editor.mjs',import.meta.url),'utf8');
assert(source.includes("weather:viewMode==='mj'?environmentSettings(map()):null"));assert(source.includes('window.setInterval(tickWorldClock,1000)'));
assert(source.includes("function editWeather(action,value){\n if(viewMode!=='mj')return;"));
console.log('PASS: per-world weather clock, pause/resume, rates, midnight, no inactive catchup, save round-trip and responsive canvas layout.');
