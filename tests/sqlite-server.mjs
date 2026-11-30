import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createBrumeServer} from '../server/index.mjs';
import {defaultWorld} from '../dist/world.mjs';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
import {createServerAPI,createRemoteWorldStorage} from '../dist/server-storage-client.mjs';
import {buildCampaignBundle,validateCampaign,createLocalImageStorage} from '../dist/campaign-transfer.mjs';
import {indexedDB} from 'fake-indexeddb';
const dir=mkdtempSync(join(tmpdir(),'brume-server-')),token='test-token-long-enough-123456789';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRaoAAAAASUVORK5CYII=';
let server;
async function start(path){server=createBrumeServer({directory:path,token});await new Promise(r=>server.listen(0,'127.0.0.1',r));const baseURL='http://127.0.0.1:'+server.address().port;return {baseURL,api:createServerAPI({token,baseURL})};}
async function stop(){if(server){await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));server=null;}}
try{
 let {baseURL,api}=await start(dir);
 const denied=await fetch(baseURL+'/api/storage/world');assert.equal(denied.status,401);
 const wrong=await fetch(baseURL+'/api/storage/world',{headers:{Authorization:'Bearer '+token,Origin:'https://elsewhere.invalid'}});assert.equal(wrong.status,403);
 assert.equal((await fetch(baseURL+'/data/brume.sqlite')).status,404);
 assert((await (await fetch(baseURL+'/dist/')).text()).includes('name="brume-storage" content="server"'));
 const world=defaultWorld();world.maps[0].objects[0].imageId='portrait-test';
 const map=world.maps[0];map.terrainGenerator=normalizeGeneration({version:5,treeMode:'blocks',seed:'test'});map.blocks={'2,2':{'0':'stone','1':'wood','1.5':'treeleaves'}};map.blockHeights={'2,2,1':.5,'2,2,1.5':.5};
 const local=createLocalImageStorage(indexedDB);await local.put('portrait-test',png);
 const bundle=await buildCampaignBundle(world,id=>local.get(id));assert.equal(bundle.images.length,1);validateCampaign(bundle);
 const incomplete=structuredClone(bundle);incomplete.images=[];
 await assert.rejects(api.importCampaign(incomplete,0),/manquante/);
 assert.equal((await api.load()).world,null);
 await api.importCampaign(bundle,0);assert.deepEqual((await api.load()).world,bundle.world);
 assert.equal(await api.images.get('portrait-test'),png);
 await assert.rejects(api.images.put('portrait-test',png.replace('CAQAAAC1','CAQAAAC2')),/déjà utilisé/);
 let client=createRemoteWorldStorage(api),other=createRemoteWorldStorage(api);
 const saved=await client.load();await other.load();saved.maps[0].notes='edit';delete saved.maps[0].blocks['2,2']['1.5'];delete saved.maps[0].blockHeights['2,2,1.5'];
 const job=client.save(saved);saved.maps[0].notes='after save';await job;
 assert.equal((await api.load()).world.maps[0].notes,'edit');assert(!Object.hasOwn((await api.load()).world.maps[0].blocks['2,2'],'1.5'));
 await assert.rejects(other.save(bundle.world),/Révision serveur différente/);
 await assert.rejects(other.save(bundle.world),/révision perdue/);
 const camera={...saved.maps[0].camera,angle:1.75};await client.saveCamera(saved.maps[0].id,camera);
 assert.equal((await api.load()).world.maps[0].camera.angle,1.75);
 const before=await api.load();
 await assert.rejects(api.save({expected:before.revision,delta:{kind:'array',length:2000000000,edits:[],removed:[]}}),/invalide/);
 assert.deepEqual(await api.load(),before);
 await stop();({baseURL,api}=await start(dir));assert.deepEqual(await api.load(),before);assert.equal(await api.images.get('portrait-test'),png);
 const transfer=await buildCampaignBundle(before.world,id=>api.images.get(id));
 const replacement=defaultWorld();const newBundle=await buildCampaignBundle(replacement,()=>null);
 await api.importCampaign(newBundle,before.revision);const backup=readdirSync(join(dir,'backups')).find(n=>n.endsWith('.json'));assert(backup);assert.deepEqual(JSON.parse(readFileSync(join(dir,'backups',backup),'utf8')),transfer);
 await stop();({api}=await start(join(dir,'destination')));await api.importCampaign(transfer,0);assert.deepEqual((await api.load()).world,transfer.world);assert.equal(await api.images.get('portrait-test'),png);
 console.log('PASS: authenticated SQLite HTTP storage, real packed voxel records, atomic import with image data, revision conflicts, camera checkpoints, restart and cross-server transfer.');
}finally{await stop();rmSync(dir,{recursive:true,force:true});}
