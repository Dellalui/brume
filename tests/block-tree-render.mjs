import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {blockTreeCells,blockTreeGeometry,usesBlockTrees} from '../dist/voxel-tree.mjs';
import {createTerrainGenerator,normalizeGeneration} from '../dist/terrain-generator.mjs';
const graph=[[0,0,.5,.2,-1,'round'],[0,0,3,.2,0,'round'],[1,0,4,.1,1,'round']],clusters=[{x:0,y:0,z:4,rx:2,ry:2,rz:2}],config={foliageDensity:.8};
const cells=blockTreeCells(graph,clusters,config,42);assert.deepEqual(cells,blockTreeCells(graph,clusters,config,42));
const {wood,leaves}=blockTreeGeometry(T,graph,clusters,config,42);
assert(wood.index.count>0&&leaves.index.count>0);assert((wood.index.count+leaves.index.count)/3<cells.size*12);
for(const g of [wood,leaves]){const p=g.attributes.position,n=g.attributes.normal,idx=g.index.array;for(let i=0;i<idx.length;i+=3){const a=new T.Vector3().fromBufferAttribute(p,idx[i]),b=new T.Vector3().fromBufferAttribute(p,idx[i+1]),c=new T.Vector3().fromBufferAttribute(p,idx[i+2]),normal=new T.Vector3().fromBufferAttribute(n,idx[i]);assert(b.sub(a).cross(c.sub(a)).dot(normal)>0);}g.dispose();}
const g=createTerrainGenerator({treeMode:'blocks',seed:'test'},128,128);assert(usesBlockTrees({terrainGenerator:normalizeGeneration(g)}));assert(!usesBlockTrees({terrainGenerator:{version:5}}));
console.log('PASS: fixed block-tree mesh, winding, deterministic generation and persistent mode.');
