import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {normalizeSettings,controlAction,historyShortcut} from '../dist/settings-store.mjs';
const source=fs.readFileSync(new URL('../dist/editor.mjs',import.meta.url),'utf8');
const start=source.indexOf('function keyDown(e){'),end=source.indexOf('function editingTarget(target)',start);
assert(start>=0&&end>start);
const helperStart=source.indexOf('function setPendingFlyPortal(wait){'),helperEnd=source.indexOf('function tryFlyPortal(',helperStart);
assert(helperStart>=0&&helperEnd>helperStart);
const canvas={},document={pointerLockElement:canvas,body:{dataset:{worldLoading:'false'}}},camera={mode:'fly'};
const controls=normalizeSettings({controls:{layout:'azerty'}}).controls;
const undo=[],redo=[],actions=[],flyKeys=new Set(),pressedActions=new Map();
let saves=0,followExits=0,sharedCancels=0;const liveMap={camera};
const overlay={active:false,hidden:'true',classList:{toggle(name,on){assert.equal(name,'active');overlay.active=on;}},setAttribute(name,value){assert.equal(name,'aria-hidden');overlay.hidden=value;}};
const context=vm.createContext({
 canvas,document,viewMode:'mj',mode:'build',map:()=>liveMap,preferences:{get:()=>({controls})},
 controlAction,historyShortcut,navigationAction:e=>{const action=controlAction(e,controls);return ['forward','back','left','right','up','down','boost'].includes(action)?action:null},
 settingsMenu:null,canvasHUD:null,workspaceUI:{handleKey(e){if(e.ctrlKey&&e.key==='s'){saves++;e.preventDefault();return true}return false}},
 $:id=>id==='#portalPreparation'?overlay:null,editingTarget:t=>['INPUT','TEXTAREA','SELECT'].includes(t?.tagName)||t?.isContentEditable,
 mjFollowing:()=>context.viewMode==='mj'&&camera.mode==='third',chooseCamera(){followExits++;camera.mode='fly';},
 creativeActive:()=>true,inventoryOpen:false,flyKeys,pressedActions,flyFrame:0,flyTime:0,pendingFlyPortal:null,
 rift:{busy:()=>false,opened:()=>false},sharedSphereRecord:null,cancelRift(){sharedCancels++;context.sharedSphereRecord=null;},requestAnimationFrame:()=>1,flyTick(){},queueSave(){},stopMovement(){},remember(){},
 clearNavigationInput(){flyKeys.clear();pressedActions.clear()},
 restore(from,to){actions.push(from===undo?'undo':'redo')},undo,redo,
 equipSlot(){throw Error('modified hotbar key must not equip')},
 openCreativeSettings(){throw Error('modified recipe key must not open')},
 setTool(){throw Error('modified select key must not change tool')}
});
vm.runInContext(source.slice(helperStart,helperEnd)+source.slice(start,end),context);
function down(key,code,opts={}){
 const event={key,code,target:{tagName:'CANVAS'},preventDefault(){this.defaultPrevented=true},...opts};
 context.event=event;vm.runInContext('keyDown(event)',context);return event;
}
function up(key,code){
 context.event={key,code};vm.runInContext('keyUp(event)',context);
}
document.body.dataset.worldLoading='true';down('z','KeyW');assert.equal(flyKeys.size,0,'loading blocks camera input');document.body.dataset.worldLoading='false';
assert(down('Control','ControlLeft',{ctrlKey:true}).defaultPrevented);
assert(flyKeys.has('boost'));
assert(down('z','KeyW',{ctrlKey:true}).defaultPrevented);
assert(flyKeys.has('forward'));assert.deepEqual(actions,[]);
assert(down('s','KeyS',{ctrlKey:true}).defaultPrevented);
assert(flyKeys.has('back'));assert.equal(saves,0);
down('r','KeyR',{ctrlKey:true});down('1','Digit1',{ctrlKey:true});
up('z','KeyW');assert(!flyKeys.has('forward'));assert(flyKeys.has('boost'));
up('s','KeyS');vm.runInContext('setPendingFlyPortal({id:"portal"})',context);assert(overlay.active);up('Control','ControlLeft');assert.equal(flyKeys.size,0);assert.equal(context.pendingFlyPortal,null);assert(!overlay.active);assert.equal(overlay.hidden,'true');
// Releasing capture returns the same chord to the editor.
document.pointerLockElement=null;
down('z','KeyW',{ctrlKey:true});down('z','KeyW',{ctrlKey:true,repeat:true});
down('z','KeyW',{ctrlKey:true,shiftKey:true});down('y','KeyY',{ctrlKey:true});
assert.deepEqual(actions,['undo','redo','redo']);
down('s','KeyS',{ctrlKey:true});assert.equal(saves,1);
down('z','KeyW',{ctrlKey:true,target:{tagName:'INPUT'}});assert.equal(actions.length,3);
context.sharedSphereRecord={map:liveMap,id:'shared'};assert(down('Escape','Escape').defaultPrevented);assert.equal(sharedCancels,1);assert.equal(context.sharedSphereRecord,null);
camera.mode='third';document.pointerLockElement=null;
down('z','KeyW');down('e','KeyE');down('r','KeyR');assert.equal(flyKeys.size,0,'observation does not accept movement or interactions');assert.equal(followExits,0);assert(down('Escape','Escape').defaultPrevented);assert.equal(followExits,1);assert.equal(camera.mode,'fly');
context.viewMode='selected';camera.mode='first';document.pointerLockElement=canvas;
down('Control','ControlLeft',{ctrlKey:true});down('z','KeyW',{ctrlKey:true});
assert(flyKeys.has('forward'));assert.equal(actions.length,3);
assert.equal(historyShortcut({key:'z',ctrlKey:true,altKey:true},{isMJ:true}),null);
assert.equal(historyShortcut({key:'z',metaKey:true},{isMJ:true}),'undo');
console.log('PASS: actual editor keyboard handler isolates captured AZERTY sprint from undo, redo, save and creative commands.');

for(const marker of ['function beginMove(o,dest,portal,keyboard=false,computed=null,remote=false,continuation=null){if(mjFollowing()&&!remote','function startAim(o){if(mjFollowing()','function transit(o,portal,{remote=false,planned=false,continuation=null,fromPose=null}={}){\n if(mjFollowing()&&!remote)return false','Observation MJ · '])assert(source.includes(marker),marker);

// Execute the real pointer guard, including the new optional spherical shots.
const pointerStart=source.indexOf('canvas.onpointerdown=e=>{'),pointerEnd=source.indexOf(' if(mjFollowing())',pointerStart);
assert(pointerStart>=0&&pointerEnd>pointerStart);
let cancelled=0,shots=0,ordinary=0,item={kind:'throw',portalTransfer:false};
const pointerCanvas={},rift={busy:()=>false,opened:()=>true,spherical:true,outgoing:true,persistent:false,contains:()=>true};
const pointerContext=vm.createContext({canvas:pointerCanvas,rift,map:()=>({camera:{fly:{x:0,y:0,z:0}}}),cancelRift(){cancelled++},heldItem:()=>item,throwConfig:i=>i,launchThrownEffect(){shots++},ordinary(){ordinary++}});
vm.runInContext(source.slice(pointerStart,pointerEnd)+'ordinary();};',pointerContext);
const click=button=>{const e={button,preventDefault(){this.prevented=true;}};pointerCanvas.onpointerdown(e);return e;};
assert(click(0).prevented);assert.equal(shots,1);
rift.outgoing=false;click(0);assert.equal(shots,1);
rift.outgoing=true;rift.spherical=false;click(0);assert.equal(shots,1);
rift.spherical=true;item={kind:'throw',portalTransfer:true};click(0);assert.equal(shots,1);
item={kind:'throw',portalTransfer:false};click(2);assert.equal(cancelled,1);assert.equal(shots,1);
rift.opened=()=>false;rift.busy=()=>true;click(0);assert.equal(shots,1);assert.equal(ordinary,0);
rift.busy=()=>false;click(0);assert.equal(ordinary,1);
rift.opened=()=>true;rift.persistent=true;rift.contains=()=>false;rift.outgoing=false;assert(!click(0).prevented);assert.equal(ordinary,2);assert.equal(shots,1);
rift.contains=()=>true;assert(click(0).prevented);assert.equal(ordinary,2);assert.equal(shots,1);
console.log('PASS: actual pointer guard preserves cancellation, ordinary input, spherical shooting permission and transit lock.');

// Run the actual route crossing dispatcher, not a copy of the handler.
const apStart=source.indexOf('function autoPortal('),apEnd=source.indexOf('function stopMovement(',apStart);assert(apStart>=0&&apEnd>apStart);
const sphere={portalConfig:{sphereRadius:5}},hero={w:1,d:1,height:1.8,x:2,y:3,voxelZ:0},previous={x:1.5,y:3.5,z:0};let received=null,acceptTransit=true,stopped=0;
const ap=vm.createContext({viewMode:'selected',mode:'play',map:()=>({blocks:{}}),W:{},crossedPortal:()=>sphere,transit:(o,p,options)=>{received=options;return acceptTransit},stopMovement:()=>stopped++,dirty:false,queueSave(){},schedule(){},hero,previous});
vm.runInContext(source.slice(apStart,apEnd),ap);assert(vm.runInContext('autoPortal(hero,previous,{otherMap:true})',ap));assert.equal(received.fromPose.z,.9);
acceptTransit=false;assert(vm.runInContext('autoPortal(hero,previous)',ap));assert.equal(hero.x,1);assert.equal(hero.y,3);assert.equal(stopped,1);
console.log('PASS: actual linked sphere route dispatcher passes the swept pose and restores a refused crossing.');
