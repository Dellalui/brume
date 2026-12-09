import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {hudLayout,inventoryLayout,COMPACT_HEIGHT,HUD_FAMILIES} from '../dist/canvas-hud.mjs';
// Low windows: compact panel, the grid never collapses to 0 px, nothing
// leaves the panel, and the panel never spills below the viewport.
for(const [w,h] of [[1280,900],[1280,600],[1280,520],[1280,440],[900,400],[820,270],[600,500],[390,620],[320,300]]){
 const l=hudLayout(w,h),p=l.panel;assert.equal(!!p.compact,p.h<COMPACT_HEIGHT||!!p.coversBar);
 for(const cat of ['blocks','throws','schemas','settings']){
  const g=inventoryLayout(p,cat);
  if(cat!=='settings'){assert(g.grid.h>=Math.min(g.ch,48)&&g.grid.h>0,w+'x'+h+' '+cat+' grid '+g.grid.h);assert(g.grid.y>=g.search.y+g.search.h);}
  for(const r of [...g.tabs,...g.subtabs])assert(r.x>=p.x&&r.x+r.w<=p.x+p.w+.001&&r.y>=p.y&&r.y+r.h<=g.top+.001,w+"x"+h+" tab in panel");assert(g.search.y>=g.top&&g.search.x+g.search.w<=p.x+p.w);
  if(p.compact)assert(g.footerY+g.footerH<=Math.max(p.y+p.h,h)+.001&&g.footerY+g.footerH<=h,w+'x'+h+' footer within viewport');
  assert(g.forms.h>0);
 }
 assert(p.y+p.h<=h);
}
assert.equal(inventoryLayout(hudLayout(1280,440).panel).grid.h>0,true);
// Accessible controls: tab lists and a search field, keyboard-operable.
const {document,window}=parseHTML('<html><body><main id="viewport"><canvas id="map"></canvas></main></body></html>');
globalThis.queueMicrotask??=fn=>Promise.resolve().then(fn);
window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=()=>{};window.ResizeObserver=class{observe(){}disconnect(){}};window.devicePixelRatio=1;window.Image=class{};
const ctx=new Proxy({measureText:s=>({width:String(s).length*6}),createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),getImageData:()=>({data:[0,0,0,0]})},{get:(o,k)=>k in o?o[k]:()=>{},set:(o,k,v)=>(o[k]=v,true)});
const proto=Object.getPrototypeOf(document.createElement('canvas'));proto.getContext=()=>ctx;
const vp=document.getElementById('viewport');vp.getBoundingClientRect=()=>({left:0,top:0,width:1280,height:440});
let state={open:true,building:true,category:'blocks',query:'',family:'all',families:{},items:[{name:'Gazon'},{name:'Terre'}],slots:[],active:0,weather:null,selection:null,monitor:null,player:null,propertiesOpen:false};
const calls=[];const api={state:()=>state,category:id=>{calls.push(['category',id]);state={...state,category:id}},search:q=>{calls.push(['search',q]);state={...state,query:q}},close(){},toggle(){},equip(){},settings(){},zone(){},family(){}};
const {mountCanvasHUD}=await import('../dist/canvas-hud.mjs');
const hud=mountCanvasHUD(document,api);assert(hud,'HUD mounted');
const access=document.getElementById('inventoryAccess');assert(access&&!access.hidden);
const lists=access.querySelectorAll('[role=tablist]');assert.equal(lists.length,2);
const fam=[...lists[0].querySelectorAll('[role=tab]')];assert.equal(fam.length,HUD_FAMILIES.length);
assert.deepEqual(fam.map(b=>b.getAttribute('aria-selected')),['true','false','false','false','false']);assert.deepEqual(fam.map(b=>b.getAttribute('tabindex')),['0','-1','-1','-1','-1']);
fam[3].click();assert.deepEqual(calls.at(-1),['category','movement']);
const search=document.getElementById('inventorySearch');assert.equal(search.type,'search');assert.equal(search.getAttribute('aria-label'),'Rechercher dans l’inventaire');
search.value='sab';search.dispatchEvent(new window.Event('input'));assert.deepEqual(calls.at(-1),['search','sab']);
assert(access.querySelector('[role=status]'));
state={...state,open:false};hud.schedule();
hud.dispose();assert.equal(document.getElementById('inventoryAccess'),null);
const css=readFileSync('dist/workspace.css','utf8');assert(css.includes('body.inventory-open #performanceDock'));
console.log('PASS: compact low-window inventory keeps a scrollable grid; HTML tab lists and search field are keyboard and screen-reader reachable; diagnostics leave its path.');
