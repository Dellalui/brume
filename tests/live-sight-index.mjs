import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {createLiveSightIndex} from '../server/live-sight-index.mjs';
const m=W.newMap('s','Sight',32,32),a=W.newObject('hero',2,2,'a'),b=W.newObject('hero',10,2,'b'),door=W.newObject('door',5,2,'door'),wall=W.newObject('wall',4,4,'wall'),upper={...wall,id:'upper',level:1};
const fixed=[door,wall,upper],index=createLiveSightIndex(fixed);
function update(actors){m.objects=fixed.concat(actors);index.update(actors,m.objects);assert(index.matches(m.objects));for(const level of [0,1,2])assert.deepEqual(index.walls(level),W.obstacles(m,'blocksSight',level));}
update([a,b]);const original=index.walls(0);assert.equal(index.walls(0),original);update([{...a,x:3},b]);assert.equal(index.walls(0),original,'actor motion does not reindex immutable walls');
update([a,{...b,blocksSight:true}]);assert.notEqual(index.walls(0),original);assert.equal(index.walls(0).at(-1).id,'b');
update([a,b]);assert.equal(index.walls(0),original);
const open={...door,open:true},next=createLiveSightIndex([open,wall,upper]);m.objects=[open,wall,upper,a,b];next.update([a,b],m.objects);assert(!index.matches(m.objects));assert.deepEqual(next.walls(0),W.obstacles(m,'blocksSight',0));assert(!next.walls(0).includes(open));assert.equal(next.actors()[0],a);
console.log('PASS: static sight index preserves exact obstacle order and dynamic actor/door invalidation.');
