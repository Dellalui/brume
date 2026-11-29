import assert from 'node:assert/strict';
import {createPerformanceTrace} from '../dist/performance-trace.mjs';
import {mountPerformancePanel} from '../dist/performance-panel.mjs';
class Element{
 constructor(){this.children=[];this.hidden=false;this.disabled=false;this.attrs={};this.style={};this.textContent='';this.clicks=0;}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(){}
 getBoundingClientRect(){return {width:0,top:0,bottom:0}}
 click(){if(!this.disabled){this.clicks++;this.onclick?.()}}
 remove(){}
}
const root=new Element(),dock=new Element(),ids=new Map([['performanceProfiler',root],['performanceDock',dock]]);
for(const id of ['profilerCapture','profilerToggle','profilerExport','profilerQuickStatus'])ids.set(id,new Element());
const selectors=new Map();
for(const id of ['.profiler-body','.profiler-summary','.profiler-status','.profiler-phases','.profiler-spikes','.profiler-charts','[data-profiler-pause]','[data-profiler-reset]','[data-profiler-export]','[data-profiler-close]'])selectors.set(id,new Element());
root.querySelector=k=>selectors.get(k);
const doc={getElementById:k=>ids.get(k),createElement:()=>new Element(),body:new Element(),defaultView:{devicePixelRatio:1},hidden:false};
const history=createPerformanceTrace({observe:null});let v={profiler:false,profilerHistory:'30',profilerSpike:'33.3'},notifications=[];
const ui=mountPerformancePanel(doc,history,{settings:()=>v,metadata:()=>({test:true}),onChange(){},notify:s=>notifications.push(s),setCapture:on=>{v={...v,profiler:on};ui.configure(v)}});
ui.configure(v);
assert(root.hidden);assert(ids.get('profilerExport').disabled);
assert.equal(ui.download(),false);assert(notifications.at(-1).includes('Aucune mesure'));
ids.get('profilerCapture').click();assert(history.enabled());assert(!root.hidden);assert.equal(ids.get('profilerCapture').attrs['aria-pressed'],'true');
history.record(16,4,{profileFrame:1,phaseMs:{relief:3}});history.record(70,40,{profileFrame:2,phaseMs:{relief:38}});
ui.draw();assert.equal(ids.get('profilerExport').disabled,false);
ids.get('profilerToggle').click();assert(root.hidden);assert(history.enabled());
ids.get('profilerCapture').click();assert(!history.enabled());assert(root.hidden);assert.equal(history.count(),2);assert(!ids.get('profilerExport').disabled);
ids.get('profilerExport').click();assert(notifications.at(-1).includes('2 frames'));assert.equal(doc.body.children.at(-1).download.endsWith('.json'),true);assert.equal(doc.body.children.at(-1).clicks,1);
ids.get('profilerToggle').click();assert(!root.hidden);assert(selectors.get('.profiler-status').textContent.includes('historique conservé'));
selectors.get('[data-profiler-reset]').click();assert.equal(history.count(),0);assert(ids.get('profilerExport').disabled);
console.log('PASS: profiler start, hide, stop, retained history, JSON export while hidden, reset and empty-capture feedback.');
