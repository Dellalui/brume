import assert from 'node:assert/strict';
import {shieldOptions,openRiftShield,activeRiftShield,clearRiftShield,updateRiftShieldOwner,shieldContains,shieldEntry,shieldStopsShot,shieldProtects,shieldAllowsActor} from '../dist/rift-shield.mjs';
const m={editLevel:0},other={},p=(x,y=0,z=0)=>({x,y,z}),cfg={riftShield:true};
assert.equal(shieldOptions({}).riftShield,false);
assert.equal(shieldOptions({riftShieldRadius:100}).riftShieldRadius,20);
assert.equal(openRiftShield(m,0,p(0),{},100),null);
let s=openRiftShield(m,0,p(0),cfg,100);
assert.equal(s.radius,10);assert.equal(s.until,25100);assert.equal(activeRiftShield(other,0,100),null);assert.equal(activeRiftShield(m,1,100),null);
assert(shieldContains(s,p(10)));assert(!shieldContains(s,p(10.01)));
assert.equal(shieldEntry(s,p(-20),p(20)),.25);assert.equal(shieldEntry(s,p(-20,11),p(20,11)),null);
assert.equal(shieldStopsShot(s,p(0),p(20)),null);assert.equal(shieldStopsShot(s,p(20),p(0)),.5);
for(const k of ['projectiles','spells','melee','explosions']){assert(shieldProtects(s,p(20),p(0),k));assert(!shieldProtects(s,p(0),p(0),k));}
assert(shieldAllowsActor(s,{type:'hero'},p(20),p(0)));assert(!shieldAllowsActor(s,{type:'enemy'},p(20),p(0)));assert(shieldAllowsActor(s,{type:'enemy'},p(0),p(20)));
assert(!updateRiftShieldOwner(m,0,p(9),200));assert(updateRiftShieldOwner(m,0,p(11),201));assert.equal(activeRiftShield(m,0,201),null);
s=openRiftShield(m,0,p(0),{...cfg,riftShieldOutgoing:false},300);assert.equal(shieldStopsShot(s,p(0),p(20)),0);assert.equal(activeRiftShield(m,0,25300),null);
openRiftShield(m,0,p(0),cfg,400);assert(updateRiftShieldOwner(other,0,p(0),401));assert.equal(activeRiftShield(m,0,401),null);
clearRiftShield();console.log('PASS: shield lifetime, map/level isolation, swept projectile, exit, access and damage contract.');
