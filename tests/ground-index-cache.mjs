import assert from 'node:assert/strict';
import {createGroundEditIndexCache,indexGroundEdits,groundChunkDescriptor} from '../dist/ground-rectangles.mjs';
import * as W from '../dist/world.mjs';
const a=W.newMap('ground-index-a','A',512,512);W.prepareBlocks(a);
a.ground=Object.fromEntries(Array.from({length:180625},(_,i)=>[`${i%425},${Math.floor(i/425)}`,-1]));
a.floor={'0,0':'stone','511,511':'wood'};a.blockRevision=0;
const b=W.newMap('ground-index-b','B',32,32);W.prepareBlocks(b);b.ground={'1,1':-2};
const c=createGroundEditIndexCache(),first=c.read(a,10).snapshot;
assert.deepEqual(first.index,indexGroundEdits(a));
const other=c.read(b,20).snapshot;
assert.equal(c.read(a,10).snapshot,first,'both cores reuse the identical index of the exact revision');
assert.equal(c.read(b,20).snapshot,other);
assert.equal(c.stats().groundIndexFullBuilds,2);

// A verified local edit must not mutate any chunk still owned by an older
// preview/foreground publication. Independent paint survives a deletion.
delete a.ground['0,0'];delete a.ground['16,0'];a.ground['500,500']=-2;a.blockRevision++;
const edit={map:a,impactOnly:true,from:10,to:11,previousBlockRevision:0,blockRevision:1,changes:{ground:3,groundColumns:['0,0','16,0','500,500']}};
assert(c.canPatch(first,a,11,edit));
const patched=c.read(a,11,first,edit);
assert(patched.reused);
assert.deepEqual(patched.snapshot.index,indexGroundEdits(a));
assert(first.index.get('1,0').has('16,0'),'previous revision immutable');
assert(patched.snapshot.index.get('0,0').has('0,0'),'floor paint retained');
assert(!patched.snapshot.index.get('1,0').has('16,0'));
assert(patched.snapshot.index.get('31,31').has('500,500'));
assert.equal(patched.snapshot.index.get('2,0'),first.index.get('2,0'),'unaffected chunk set shared');
assert.equal(c.stats().groundIndexJournalPatches,1);
assert.equal(c.stats().groundIndexCopiedChunks,3);
assert.equal(c.stats().groundIndexFullBuilds,2);
assert.equal(c.read(a,11,first,edit).snapshot,patched.snapshot,'second core adopts exact patched snapshot');
for(const [x,y] of [[0,0],[1,0],[31,31]])assert.deepEqual(groundChunkDescriptor(a,x,y,patched.snapshot.index),groundChunkDescriptor(a,x,y,indexGroundEdits(a)));

// A solid-only edit advances the epoch without copying any chunk set.
const placement={map:a,placementOnly:true,from:11,to:12,previousBlockRevision:1,blockRevision:1,changes:{ground:0,groundColumns:[]}};
const solid=c.read(a,12,patched.snapshot,placement).snapshot;
assert.equal(solid.index,patched.snapshot.index);
assert.equal(c.stats().groundIndexCopiedChunks,3);

// Unknown revisions, replaced dictionaries, malformed journals, filtered
// map copies and dimension changes never alias an incompatible index.
a.ground['499,499']=-3;a.blockRevision++;
const unknown=c.read(a,13,solid).snapshot;assert.notEqual(unknown.index,solid.index);assert.deepEqual(unknown.index,indexGroundEdits(a));
a.floor={...a.floor,'510,510':'stone'};
assert(!c.read(a,13,unknown).reused);
a.width=500;assert(!c.read(a,13).reused);
const copy={...a,ground:{...a.ground}};
assert(!c.read(copy,13).reused);
assert.equal(c.stats().groundIndexRetainedMaps,2,'bounded to the two recent map entries');
const old=c.read(a,14).snapshot;a.blockRevision++;
assert(!c.canPatch(old,a,15,{map:a,impactOnly:true,from:14,to:15,previousBlockRevision:2,blockRevision:3,changes:{ground:1,groundColumns:['bogus']}}));
assert(!c.read(a,undefined).reused,'unversioned calls do not use a shared entry');
c.clear();assert.equal(c.stats().groundIndexRetainedMaps,0);
console.log('PASS: shared exact ground index across portal cores, copy-on-write chunk edits, descriptor parity, paint retention and revision/ref rejection.');
