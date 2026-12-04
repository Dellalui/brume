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
let saves=0,followExits=0;
const overlay={active:false,hidden:'true',classList:{toggle(name,on){assert.equal(name,'active');overlay.active=on;}},setAttribute(name,value){assert.equal(name,'aria-hidden');overlay.hidden=value;}};
const context=vm.createContext({
 canvas,document,viewMode:'mj',mode:'build',map:()=>({camera}),preferences:{get:()=>({controls})},
 controlAction,historyShortcut,navigationAction:e=>{const action=controlAction(e,controls);return ['forward','back','left','right','up','down','boost'].includes(action)?action:null},
 settingsMenu:null,canvasHUD:null,workspaceUI:{handleKey(e){if(e.ctrlKey&&e.key==='s'){saves++;e.preventDefault();return true}return false}},
 $:id=>id==='#portalPreparation'?overlay:null,editingTarget:t=>['INPUT','TEXTAREA','SELECT'].includes(t?.tagName)||t?.isContentEditable,
 mjFollowing:()=>context.viewMode==='mj'&&camera.mode==='third',chooseCamera(){followExits++;camera.mode='fly';},
 creativeActive:()=>true,inventoryOpen:false,flyKeys,pressedActions,flyFrame:0,flyTime:0,pendingFlyPortal:null,
 rift:{busy:()=>false,opened:()=>false},cancelRift(){},requestAnimationFrame:()=>1,flyTick(){},queueSave(){},stopMovement(){},remember(){},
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
camera.mode='third';document.pointerLockElement=null;
down('z','KeyW');down('e','KeyE');down('r','KeyR');assert.equal(flyKeys.size,0,'observation does not accept movement or interactions');assert.equal(followExits,0);assert(down('Escape','Escape').defaultPrevented);assert.equal(followExits,1);assert.equal(camera.mode,'fly');
context.viewMode='selected';camera.mode='first';document.pointerLockElement=canvas;
down('Control','ControlLeft',{ctrlKey:true});down('z','KeyW',{ctrlKey:true});
assert(flyKeys.has('forward'));assert.equal(actions.length,3);
assert.equal(historyShortcut({key:'z',ctrlKey:true,altKey:true},{isMJ:true}),null);
assert.equal(historyShortcut({key:'z',metaKey:true},{isMJ:true}),'undo');
console.log('PASS: actual editor keyboard handler isolates captured AZERTY sprint from undo, redo, save and creative commands.');

for(const marker of ['function beginMove(o,dest,portal,keyboard=false,computed=null,remote=false,continuation=null){if(mjFollowing()&&!remote','function startAim(o){if(mjFollowing()','function transit(o,portal,{remote=false,planned=false,continuation=null}={}){\n if(mjFollowing()&&!remote)return false','canvas.onpointerdown=e=>{\n if(rift.busy()||rift.opened()){e.preventDefault();if(e.button===2)cancelRift();return;}\n if(mjFollowing())','Observation MJ · '])assert(source.includes(marker),marker);
