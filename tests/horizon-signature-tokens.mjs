import assert from 'node:assert/strict';
import {createExactSignatureTokens,createHorizonVisibilityToken} from '../dist/horizon-revisions.mjs';
const tokens=createExactSignatureTokens(3),long='x'.repeat(100000),a=tokens(long+'a'),b=tokens(long+'b');
assert.notEqual(a,b);assert.equal(tokens(long+'a'),a);tokens('c');tokens('d');assert.equal(tokens.size(),3);assert.notEqual(tokens(long+'b'),b);tokens.clear();assert.notEqual(tokens(long+'a'),a);
const key=createHorizonVisibilityToken(),map={fog:['1,1','2,2'],groups:[{id:'a',visible:true}]},first=key(map);assert.equal(key(map),first);
map.fog[0]='3,3';const fog=key(map);assert.notEqual(fog,first);assert.equal(key(map),fog);
map.groups[0].visible=false;const group=key(map);assert.notEqual(group,fog);map.groups=[{id:'a',visible:false}];assert.equal(key(map),group);
map.fog.reverse();assert.notEqual(key(map),group);
console.log('PASS: compact exact signatures and in-place visibility invalidation.');
