import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {syncDockState} from '../dist/workspace-ui.mjs';
import {isInfiniteMap} from '../dist/chunk-index.mjs';
const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
const source=fs.readFileSync(new URL('../dist/editor.mjs',import.meta.url),'utf8');
const {document}=parseHTML(html);
const lines=source.split('\n');
const fn=name=>{const line=lines.find(l=>l.startsWith('function '+name+'('));assert(line,name+' missing');return line};
const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
let worldType='limited',impactFlushes=0,shieldClosures=0;const scheduled=[],camera={mode:'fly',angle:0,tilt:.45,fly:{x:4,y:5,z:6}};
const c=vm.createContext({document,$,$$,syncDockState,playerCameraMode:()=> 'first',cameraFromHeading:a=>-a-Math.PI/4,canvasHUD:{schedule(){}},inventoryOpen:false,innerWidth:1600,viewMode:'mj',mode:'play',creativeReady:true,workspaceUI:{setFocus(){},refresh(){}},renderEffectLayer(){},schedule(){scheduled.push(1)},toggleInventory(){},localStorage:{removeItem(){}},toast(){},selected:()=>({id:'actor'}),actor:()=>({id:'actor',facing:0}),map:()=>({width:32,height:32,camera,worldType}),canvas:$('#map'),cancelRift(){},closeArrivalShield(){shieldClosures++},flushPendingThrownImpacts(){impactFlushes++},stopCreativeStroke(){},stopMovement(){},clearNavigationInput(){},recenterPlayer(){},renderCreative(){},refresh(){},setTool(){},setBuildTab(){},buildTab:'catalog',tool:'select',adding:null,drawBrush:null,dirty:false,W:{FX:{},TYPES:{},isInfiniteMap},structuredClone});
vm.runInContext(['mjFollowing','syncPanels','showPanel','closePanel','resetLayout','syncWorkspace','setView','setMode'].map(fn).join('\n'),c);
const run=s=>vm.runInContext(s,c);
const panel=id=>document.getElementById(id);
const open=id=>!panel(id).hidden;
const buttons=id=>[...document.querySelectorAll('[data-panel]')].filter(b=>b.dataset.panel===id);
// Execute the editor's real click bindings, not a separate mock controller.
const bindings=lines.find(l=>l.startsWith("$$('[data-panel]').forEach"));
assert(bindings);run(bindings);
run('syncPanels()');
for(const id of ['layersPanel','lightPanel','effectsPanel','journalPanel','bookmarksPanel']){
 const button=buttons(id)[0];assert(button,id);
 button.onclick();assert(open(id),'open '+id);assert.equal(button.getAttribute('aria-expanded'),'true');
 assert.equal(document.body.dataset.dockLeft,'true');
 assert([...document.querySelectorAll('.panel:not(.legacy-build-data)')].filter(p=>p.id!=='inspectorPanel'&&!p.hidden).length<=1);
 button.onclick();assert(!open(id),'close '+id);assert.equal(button.getAttribute('aria-expanded'),'false');
}
run("showPanel('inspectorPanel');showPanel('layersPanel');syncWorkspace()");
assert(open('inspectorPanel')&&open('layersPanel'),'wide layout');
assert.equal(document.body.dataset.dockRight,'true');
// Execute the actual resize callback from editor.mjs.
const resize=lines.find(l=>l.startsWith("window.addEventListener('resize'"));
assert(resize);const end=resize.indexOf(";window.addEventListener('pagehide'");assert(end>0);
let resizeHandler;c.window={addEventListener(type,cb){assert.equal(type,'resize');resizeHandler=cb}};
run(resize.slice(0,end+1));c.innerWidth=900;resizeHandler();
assert([...document.querySelectorAll('.panel:not(.legacy-build-data)')].filter(p=>!p.hidden).length<=1,'narrow layout');
run('resetLayout()');assert([...document.querySelectorAll('.panel')].every(p=>p.hidden));
assert.equal(document.body.dataset.dockLeft,'false');assert.equal(document.body.dataset.dockRight,'false');
// Linkedom's select.value is read-only in some releases. Give the existing
// select its browser-equivalent writable value for the view/mode tests.
const view=panel('viewMode');let value='mj';
Object.defineProperty(view,'value',{configurable:true,get:()=>value,set:v=>{value=v}});
const beforeImpactFlushes=impactFlushes;c.innerWidth=1600;run("showPanel('layersPanel');showPanel('inspectorPanel');setView('selected')");
assert.equal(c.viewMode,'selected');assert.equal(camera.mode,'first');assert([...document.querySelectorAll('.panel')].every(p=>p.hidden));
run("syncWorkspace();showPanel('lightPanel')");assert(!open('lightPanel'),'MJ panels hidden in player view');
run("setView('mj');setMode('build');syncWorkspace()");assert.equal(c.mode,'build');assert.equal(camera.mode,'fly');
run("setMode('play');syncWorkspace()");assert.equal(c.mode,'play');
assert.equal(shieldClosures,2,'leaving MJ or construction closes the local shield');
assert.equal(impactFlushes-beforeImpactFlushes,4,'each view/mode switch commits pending damage before changing state');
assert(scheduled.length>0);
const extensionButtons=[...document.querySelectorAll('[data-tool="extend"]')];assert(extensionButtons.length);
worldType='infinite';run("tool='extend';syncWorkspace()");
assert(extensionButtons.every(b=>b.hidden&&b.disabled));assert.equal(c.tool,'select');
worldType='limited';run('syncWorkspace()');
assert(extensionButtons.every(b=>!b.hidden&&!b.disabled));
assert(!/\bof\s+(?<!\$)\$\((?:'[^']*'|"[^"]*")\)\s*\)/.test(source),'querySelector must not be iterated directly');
// Deselect must also clear the remembered actor, otherwise player controls
// can still target that actor even when the selection card disappears.
const cleared=[],selectionCamera={followId:'actor'},d=vm.createContext({viewMode:'mj',selection:'actor',lastActor:'actor',map:()=>({camera:selectionCamera}),clearNavigationInput:()=>cleared.push('input'),cancelAim:()=>cleared.push('aim'),stopMovement:()=>cleared.push('movement'),closeContext:()=>cleared.push('context'),selectObject:id=>{d.selection=id},canvasHUD:{schedule:()=>cleared.push('hud')}});
vm.runInContext(fn('mjFollowing')+'\n'+fn('deselectObject')+';deselectObject()',d);
assert.equal(d.selection,null);assert.equal(d.lastActor,null);assert.equal(selectionCamera.followId,null);
assert.deepEqual(cleared,['input','aim','movement','context','hud']);
d.viewMode='selected';d.selection='actor';d.lastActor='actor';vm.runInContext('deselectObject()',d);assert.equal(d.selection,'actor');assert.equal(d.lastActor,'actor');
const hudSource=fs.readFileSync(new URL('../dist/canvas-hud.mjs',import.meta.url),'utf8');
assert(hudSource.includes("'deselect-selection','Désélectionner',api.deselect"));assert(source.includes('deselect:deselectObject'));
console.log('PASS: real editor panel clicks, workspace sync, resize, reset, player view, construction/play modes and collection selectors.');
