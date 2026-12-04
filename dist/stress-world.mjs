// Deterministic, disposable benchmark campaign. Never read a user world.
import * as W from './world.mjs';
import {createTerrainGenerator} from './terrain-generator.mjs';
import {stressGeneratedPlan} from './stress-generated.mjs';
import {configureNewPortal,normalizePortalConfig} from './portals.mjs';

export const STRESS_FIXTURE='brume-stress-5';
export const STRESS_LEGACY_FIXTURE='brume-stress-4';
export const stressTreeMode=value=>value==='blocks'?'blocks':'organic';
export const STRESS_MAPS=Object.freeze({hub:'stress-hub',forest:'stress-forest',quarry:'stress-quarry',water:'stress-water',arena:'stress-arena',naturalForest:'stress-natural-forest',atlas:'stress-atlas'});
export const STRESS_ORIGIN=W.INFINITE_MAP_SIZE/2;
export const STRESS_GENERATED_MAPS=Object.freeze([STRESS_MAPS.naturalForest,STRESS_MAPS.atlas]);
export const STRESS_MARKER=Object.freeze({x:28,y:28,z:0});
// The dedicated repeat target is outside all 24 independent blast radii.
export const STRESS_REPEAT_TARGET=Object.freeze({x:48,y:74,z:1});
export function stressRepeatBlocks(){const p=STRESS_REPEAT_TARGET,a=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)for(let z=0;z<3;z++)a.push({x:p.x+dx,y:p.y+dy,z});return a;}
export const STRESS_DAM=Object.freeze({x:42,y:40,z:-1});
export const STRESS_PROJECTILE_TARGET=Object.freeze({x:48,y:49,z:2});
export const STRESS_PROFILES=Object.freeze({
 quick:Object.freeze({groundWidth:64,groundDepth:64,quarryWidth:32,quarryDepth:24,horizon:'16',frames:12,blastCount:4,blastIntervalMs:1000,repeatVisualCount:4,repeatVisualIntervalMs:700,repeatDamageCount:2,repeatDamageIntervalMs:1000}),
 standard:Object.freeze({groundWidth:400,groundDepth:450,quarryWidth:100,quarryDepth:80,horizon:'64',frames:90,blastCount:24,blastIntervalMs:2000,repeatVisualCount:24,repeatVisualIntervalMs:500,repeatDamageCount:12,repeatDamageIntervalMs:2000})
});
export const stressProfile=name=>Object.hasOwn(STRESS_PROFILES,name)?name:'standard';
export function stressVideo(profile='standard'){
 return {portalQuality:profile==='quick'?'balanced':'ultra',portalAdaptive:false,portalTargetFps:60,resolution:profile==='quick'?'0.5':'auto',effects:'auto',lod:'max',forestLOD:'normal',forestClusters:'off',blockMesh:'classic',terrainMesh:'greedy',terrainOcclusion:'on',treePreview:'full',horizon:STRESS_PROFILES[stressProfile(profile)].horizon,shadowDistance:'512',waterReflection:'100',waterDecor:'off',waterReflectionRate:'screen',waterReflectionSharpness:'auto',waterReflectionCrop:'on',waterReflectionMethod:'ssr-ray',fps:true,profiler:true,profilerGPU:true,profilerPhases:true,profilerStreaming:true,profilerRendering:true,profilerResources:true,profilerSpikes:true,profilerHistory:'60',profilerSpike:'16.7'};
}
// Separate targets so an earlier explosion cannot consume a later target.
export function stressArenaTargets(profile='standard'){
 const count=STRESS_PROFILES[stressProfile(profile)].blastCount,targets=[];
 for(let i=0;i<count;i++){const row=Math.floor(i/6),col=i%6;targets.push({x:16+12*(row%2?5-col:col),y:26+12*row,z:1});}
 return targets;
}
function flat(id,name,w,h){
 const m=W.newMap(id,name,w,h);W.prepareBlocks(m);m.ground={};m.buildRevision=0;
 m.camera={...m.camera,mode:'fly',angle:-Math.PI/4,tilt:0,roll:0,fly:{x:32,y:3,z:35}};
 m.environment={enabled:false,clockRunning:false,season:'summer',hour:14,day:1};
 return m;
}
function portal(m,id,name,x,y,baseZ=0,shape='circle'){
 const o=configureNewPortal(W.newObject('portal',x,y,id));
 Object.assign(o,{name,x:x-o.w/2,y:y-o.d/2,baseZ,height:4,facing:0,locked:true,portalConfig:normalizePortalConfig({...o.portalConfig,shape})});
 m.objects.push(o);return o;
}
function link(a,pa,b,pb){
 pa.target=b.id;pa.targetPortal=pb.id;pb.target=a.id;pb.targetPortal=pa.id;
}
function light(m,id,x,y,z,color){
 m.objects.push({...W.newObject('light',x,y,id),baseZ:z,light:{radius:14,power:1.1,color},locked:true});
}
function block(m,x,y,z,kind,h=1){if(!W.setBlock(m,x,y,z,kind,h))throw Error('Invalid stress voxel '+m.id+' '+[x,y,z,kind].join(','));}
function naturalMap(id,name,generator,profile){
 const o=STRESS_ORIGIN,m=W.newInfiniteMap(id,name);
 m.terrainGenerator=createTerrainGenerator(generator,o,o);W.prepareBlocks(m);m.ground={};m.buildRevision=0;
 m.environment={enabled:false,clockRunning:false,season:'summer',hour:14,day:1};
 const p=stressGeneratedPlan(m,profile).start;
 m.camera={...m.camera,mode:'fly',angle:-Math.PI/4,tilt:.35,roll:0,fly:{x:p.x+.5,y:Math.max(p.height,p.water??-Infinity)+24,z:p.y+.5}};
 return m;
}
export function createStressWorld(profile='standard',{trees='organic'}={}){
 trees=stressTreeMode(trees);profile=stressProfile(profile);const p=STRESS_PROFILES[profile],o=STRESS_ORIGIN;
 const hub=flat(STRESS_MAPS.hub,'TEST 01 · Hub de portails',64,64);
 const quarry=flat(STRESS_MAPS.quarry,'TEST 03 · Chantier voxel',160,128);
 const water=flat(STRESS_MAPS.water,'TEST 04 · Bassins et digues',96,96);
 const arena=flat(STRESS_MAPS.arena,'TEST 05 · Arène des explosions',96,96);
 const naturalForest=naturalMap(STRESS_MAPS.naturalForest,'TEST 06 · Forêt procédurale vierge',{version:5,seed:'brume-stress-1-forest',preset:'plains',treeMode:trees,vegetation:100,humidity:82,temperature:52},profile);
 const atlas=naturalMap(STRESS_MAPS.atlas,'TEST 07 · Continents, montagnes et océans',{version:5,seed:'atlas',preset:'continents',scale:250,landmass:16,ocean:45,relief:90,treeMode:'organic',vegetation:100},profile);
 const forest=W.newInfiniteMap(STRESS_MAPS.forest,'TEST 02 · Forêt infinie');
 forest.terrainGenerator=createTerrainGenerator({version:5,seed:'brume-stress-1-forest',preset:'plains',treeMode:trees,vegetation:100,humidity:82,temperature:52},o,o);
 W.prepareBlocks(forest);forest.ground={};forest.buildRevision=0;forest.environment={enabled:false,clockRunning:false,season:'summer',hour:14,day:1};
 const base=Math.min(240,Math.max(4,Math.ceil(W.groundAt(forest,o,o))));
 // A fixed clear landing pad and a separate large, non-uniform edit table.
 // These are actual campaign ground records, not fake renderer fixtures.
 for(let y=o-12;y<=o+12;y++)for(let x=o-12;x<=o+12;x++)forest.ground[W.cellKey(x,y)]=base;
 for(let y=o+96;y<o+96+p.groundDepth;y++)for(let x=o+96;x<o+96+p.groundWidth;x++)forest.ground[W.cellKey(x,y)]=base+((x*13+y*7)%7)-3;
 forest.blockRevision=1;forest.camera={...forest.camera,mode:'fly',angle:-Math.PI/4,tilt:0,roll:0,fly:{x:o,y:base+2,z:o+8}};
 const hf=portal(hub,'hub-forest','Forêt',32,24,0,'arch'),fh=portal(forest,'forest-hub','Retour au hub',o,o,base,'arch');link(hub,hf,forest,fh);
 const hq=portal(hub,'hub-quarry','Chantier',24,24,0,'gate'),qh=portal(quarry,'quarry-hub','Retour au hub',24,20,0,'gate');link(hub,hq,quarry,qh);
 const hw=portal(hub,'hub-water','Bassins',40,24,0,'lens'),wh=portal(water,'water-hub','Retour au hub',24,20,0,'lens');link(hub,hw,water,wh);
 const ha=portal(hub,'hub-arena','Arène des explosions',56,24,0,'gate'),ah=portal(arena,'arena-hub','Retour au hub',48,10,0,'gate');link(hub,ha,arena,ah);
 const a=portal(hub,'hub-local-in','Passage local',16,24,0,'circle'),b=portal(hub,'hub-local-out','Retour local',48,44,0,'circle');link(hub,a,hub,b);
 hub.objects.push({...W.newObject('hero',32,38,'stress-hero'),name:'Observateur de test',voxelZ:0});
 // A projectile passing through the local portal emerges toward +Y.
 for(let y=49;y<50;y++)for(let x=45;x<=51;x++)for(let z=0;z<4;z++)block(hub,x,y,z,'stone');
 for(let i=0;i<8;i++)light(hub,'hub-light-'+i,8+i*6,18,3,i%2?'#ffbf82':'#89caff');
 // Alternating four/eight-high columns: 48,000 solid voxels in standard.
 const kinds=['stone','stonebrick','brick','glass','planks','glowstone'];
 for(let y=30;y<30+p.quarryDepth;y++)for(let x=30;x<30+p.quarryWidth;x++){
  const h=(x+y)%2?4:8;for(let z=0;z<h;z++)block(quarry,x,y,z,kinds[(x*3+y*5+z)%kinds.length]);
 }
 for(let i=0;i<12;i++)light(quarry,'quarry-light-'+i,31+(i%6)*5,29+Math.floor(i/6)*20,9,i%2?'#ffcb94':'#b0c9ff');
 quarry.camera.fly={x:24,y:2,z:27};
 // Explicit water sources, half-blocks, a dam, cavities, reflections and
 // an independent lava source well away from every portal landing.
 for(let y=32;y<64;y++)for(let x=32;x<64;x++)water.ground[W.cellKey(x,y)]=-3;
 for(let y=32;y<64;y++)for(let z=-3;z<0;z++)block(water,42,y,z,'stone');
 for(let y=35;y<=45;y+=2)block(water,36,y,-1,'water');
 for(let y=36;y<=43;y++)block(water,46,y,-2,'glass',.5);
 block(water,70,70,0,'lava');block(water,71,70,0,'obsidian');
 for(let i=0;i<6;i++)light(water,'water-light-'+i,32+i*5,30,4,'#abd8ff');
 water.camera.fly={x:24,y:2,z:27};
 // Open-roof test chamber, solid perimeter and independently destructible
 // stone pillars. The entrance stays clear of every scripted impact.
 for(let x=6;x<=89;x++)for(let z=0;z<4;z++){if(x<44||x>52)block(arena,x,18,z,'stonebrick');block(arena,x,80,z,'stonebrick');}
 for(let y=19;y<80;y++)for(let z=0;z<4;z++){block(arena,6,y,z,'stonebrick');block(arena,89,y,z,'stonebrick');}
 for(const p of stressArenaTargets(profile))for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)for(let z=0;z<3;z++)block(arena,p.x+dx,p.y+dy,z,'stone');
 for(const p of stressRepeatBlocks())block(arena,p.x,p.y,p.z,'stone');
 for(let i=0;i<8;i++)light(arena,'arena-light-'+i,10+i*10,20,5,i%2?'#ffbf82':'#89caff');
 arena.camera.fly={x:48,y:7,z:19};
 return {version:4,physicsRevision:2,presentationRevision:1,blockWorldRevision:1,playerVisionRevision:1,active:hub.id,maps:[hub,forest,quarry,water,arena,naturalForest,atlas],log:[],round:1,turn:0,stressFixture:trees==='blocks'?STRESS_LEGACY_FIXTURE:STRESS_FIXTURE,stressProfile:profile,stressTrees:trees};
}
export function stressManifest(world){
 return {fixture:world.stressFixture,profile:world.stressProfile,maps:world.maps.map(m=>({id:m.id,name:m.name,width:m.width,height:m.height,generated:m.terrainGenerator?.version??null,seed:m.terrainGenerator?.seed??null,preset:m.terrainGenerator?.preset??null,treeMode:m.terrainGenerator?.treeMode??null,...(STRESS_GENERATED_MAPS.includes(m.id)?{route:stressGeneratedPlan(m,world.stressProfile)}:{}),groundColumns:Object.keys(m.ground||{}).length,voxelColumns:Object.keys(m.blocks||{}).length,voxels:Object.values(m.blocks||{}).reduce((n,c)=>n+Object.keys(c).length,0),portals:m.objects.filter(o=>o.type==='portal').map(o=>({id:o.id,target:o.target,targetPortal:o.targetPortal}))}))};
}
export function createStressMemoryStorage(initial={}){
 const values=new Map(Object.entries(initial));return {getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
}
