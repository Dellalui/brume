import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {WEATHER_PRESETS,activeWeatherPreset,applyWeatherPreset} from '../dist/weather-presets.mjs';
import {weatherAction} from '../dist/world-clock.mjs';
import {environmentSettings,createEnvironment,environmentLight} from '../dist/environment.mjs';
import {weatherHudLayout} from '../dist/weather-hud.mjs';
import * as W from '../dist/world.mjs';
import {partition,assemble} from '../dist/world-storage.mjs';
assert.equal(WEATHER_PRESETS.length,12);assert.equal(new Set(WEATHER_PRESETS.map(p=>p.id)).size,12);
const map=W.newInfiniteMap('weather','Weather');W.prepareBlocks(map);
const e=map.environment={...environmentSettings(map),hour:6.75,day:5,clockRunning:true,clockRate:300,season:'autumn',quality:'low',syncLight:false,zenith:'#123456'};
const preserved=['hour','day','clockRunning','clockRate','season','quality','syncLight','zenith','moons'].map(k=>[k,e[k]]);
const camera=new T.PerspectiveCamera();const spawn=W.mapSpawn(map);camera.position.set(spawn.x,3,spawn.y);
const scene=new T.Scene(),env=createEnvironment(scene);
for(const p of WEATHER_PRESETS){
 assert(weatherAction(e,'preset',p.id));assert.equal(activeWeatherPreset(e),p);
 for(const [k,v] of preserved)assert.equal(e[k],v,k);
 assert(e.enabled&&e.clouds>=0&&e.clouds<=1&&e.wind>=0&&e.wind<=2&&e.intensity>=0&&e.intensity<=1&&e.weatherFog>=0&&e.weatherFog<=1);
 env.update(map,camera,20);
 assert.equal(env.weather.visible,e.weather!=='clear'&&e.intensity>0);
 assert.equal(env.uniforms.coverage.value,e.clouds);
 assert.equal(!!scene.fog,e.weatherFog>0);
 assert.equal(env.uniforms.steps.value,8);
}
const snapshot={...e};assert(!applyWeatherPreset(e,'bogus'));assert.deepEqual(e,snapshot);
assert(weatherAction(e,'wind',.7));assert.equal(activeWeatherPreset(e),null);
assert(weatherAction(e,'preset','sunny'));env.update(map,camera,20);assert.equal(scene.fog,null);
const sunny=environmentLight({...e,hour:12}).sun;
assert(weatherAction(e,'preset','storm'));assert(environmentLight({...e,hour:12}).sun<sunny*.3);
const world={version:4,active:map.id,maps:[map]};assert.deepEqual(assemble([...partition(world).values()]).maps[0].environment,e);
e.enabled=false;env.update(map,camera,20);assert(!env.weather.visible&&!scene.fog);env.dispose();
for(const w of [250,320,500,1280]){const l=weatherHudLayout(w,800,true,true);const rects=Object.values(l.presets);assert.equal(rects.length,12);for(const r of rects)assert(r.x>=l.panel.x&&r.x+r.w<=l.panel.x+l.panel.w+1e-7&&r.y+r.h<=l.panel.y+l.panel.h);for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i],b=rects[j];assert(a.x+a.w<=b.x+1e-7||b.x+b.w<=a.x+1e-7||a.y+a.h<=b.y||b.y+b.h<=a.y)}}
console.log('PASS: 12 weather profiles, preserved world time and graphics, real weather/fog uniforms, lighting, persistence and responsive preset grid.');
