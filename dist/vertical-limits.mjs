// New procedural worlds have their own vertical envelope.
export const hasTallTerrain=map=>[4,5].includes(map?.terrainGenerator?.version);
export const minBlockHeight=map=>hasTallTerrain(map)?-160:-16;
export const maxBlockHeight=map=>hasTallTerrain(map)?320:32;
export const maxGroundHeight=map=>hasTallTerrain(map)?256:24;
export const minFlyHeight=map=>hasTallTerrain(map)?-164:-20;
export const maxFlyHeight=map=>hasTallTerrain(map)?420:100;
