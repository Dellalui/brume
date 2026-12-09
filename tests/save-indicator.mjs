import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {mountSaveIndicator,saveStateOf} from '../dist/save-indicator.mjs';
// Every status text written by editor.mjs maps to the right state.
const editor=readFileSync('dist/editor.mjs','utf8'),written=[...editor.matchAll(/\$\('#saveStatus'\)\.textContent=([^;]+);/g)].flatMap(m=>[...m[1].matchAll(/'([^']+)'/g)].map(x=>x[1])).filter(t=>t!=='server');
assert(written.length>=6);
const expected={'Enregistrement…':'saving','Enregistré sur le serveur SQLite':'saved','Enregistré sur ce navigateur':'saved','Ancienne sauvegarde protégée · écriture suspendue':'failed','Serveur : sauvegarde impossible · exportez la campagne puis rechargez':'failed','Sauvegarde impossible · exportez votre monde':'failed','Stockage plein · sauvegarde impossible':'failed'};
for(const t of written)assert.equal(saveStateOf(t),expected[t],t);
assert.equal(saveStateOf('Sauvegarde locale'),null);
const {document}=parseHTML('<html><body><div><button id="save"><span>Enregistrer</span></button></div><span id="saveStatus" role="status">Sauvegarde locale</span><button id="campaignExport"></button></body></html>');
let exported=0;const ui=mountSaveIndicator(document,{onExport:()=>exported++});
const badge=document.getElementById('saveState');assert(badge&&badge.previousElementSibling.id==='save','badge sits right after the Save button');assert(badge.hidden);
ui.update('Enregistrement…');assert.equal(ui.state,'saving');assert(!badge.hidden);assert.equal(badge.querySelector('[role=status]').textContent,'En cours');assert(document.getElementById('saveFailureExport').hidden);
ui.update('Sauvegarde impossible · exportez votre monde');assert.equal(badge.dataset.state,'failed');
const alert=badge.querySelector('[role=alert]');assert.match(alert.textContent,/impossible/);const exp=document.getElementById('saveFailureExport');assert(!exp.hidden);assert.equal(exp.textContent,'Exporter la campagne');exp.onclick();assert.equal(exported,1);
assert.equal(document.getElementById('save').getAttribute('aria-describedby'),'saveState');
// A retry in progress does not hide the failure until a save succeeds? It does show progress, then success clears the alert.
ui.update('Enregistrement…');assert.equal(alert.textContent,'');ui.update('Enregistré sur ce navigateur');assert.equal(ui.state,'saved');assert(exp.hidden);assert.equal(badge.querySelector('[role=status]').textContent,'Enregistré');
// The mobile rule no longer hides the state: the CSS keeps the badge visible under 720 px.
const css=readFileSync('dist/workspace.css','utf8');assert(css.includes('.workspace-ui .save-state{display:inline-flex'));assert(!/@media\(max-width:720px\)[^@]*\.save-state[^{]*\{display:none/.test(css));
console.log('PASS: save state beside the button: in progress, saved, persistent failure with export, screen-reader announcements.');
