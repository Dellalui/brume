import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseHTML} from 'linkedom';
import {renderer,requireWebGLScene} from '../dist/scene.mjs';

const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
const {document}=parseHTML('<html><body><div id="viewport"><canvas id="map"></canvas></div></body></html>');
Object.defineProperty(globalThis,'document',{configurable:true,value:document});
try{
 const original=new Error('Web page caused context loss and was blocked');
 const failed=renderer(document.getElementById('map'),{createRenderer(){throw original;}});
 assert.equal(failed.error,original);
 assert(document.querySelector('.webgl-error'));
 let initialized=false;
 assert.throws(()=>{requireWebGLScene(failed);initialized=true;},error=>error.code==='BRUME_WEBGL_INIT_FAILED'&&error.cause===original);
 assert(!initialized,'failed WebGL startup must not start editor');
 const working={render(){},verifiedImpactEdit(){},hudBufferBytes(){}};
 assert.equal(requireWebGLScene(working),working);
}finally{
 if(previous)Object.defineProperty(globalThis,'document',previous);else delete globalThis.document;
}
const editor=fs.readFileSync(new URL('../dist/editor.mjs',import.meta.url),'utf8');
const guard=editor.indexOf('scene=requireWebGLScene(renderer(canvas))');
assert(guard>=0&&guard<editor.indexOf('const pendingThrownImpacts=')&&guard<editor.indexOf('createSettingsStore(localStorage)'),'guard runs before editor queues, settings and timers');
const bootstrap=fs.readFileSync(new URL('../dist/bootstrap.mjs',import.meta.url),'utf8');
assert(bootstrap.includes("error.code==='BRUME_WEBGL_INIT_FAILED'"));
assert(bootstrap.includes("document.body.dataset.editorError=webglFailed?'webgl':'startup'"));
assert(bootstrap.includes("await import('./editor.mjs');"));
console.log('PASS: blocked WebGL startup is rejected before editor initialization; healthy renderer unchanged.');
