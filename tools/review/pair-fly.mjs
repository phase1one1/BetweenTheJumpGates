// One flight of a scene for a pair (scripts/mission-pair.mjs), in the game version this file has been copied into. Linux Node.
//   node tools/review/pair-fly.mjs '{"mission":…,"scene":…,"count":1,"past":"order","seed":1,"from":…,"label":…}'
// Leaves exactly one flight in <mission>/scenes/<scene>/flights/, which record.mjs then flies again for the film. Exit 1 when the scene was not reached.
import {mkdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {harnessHash} from '../playtest/version.mjs';
import {node,pastSave,read} from './flights.mjs';
import {folderOf} from './places.mjs';

const {mission,scene,count=1,past,seed,from,label:revision}=JSON.parse(process.argv[2]),label=revision+'-'+harnessHash(),folder=folderOf(mission,scene),flights=join(folder,'flights'),saves=join(folder,'saves');
rmSync(flights,{recursive:true,force:true});mkdirSync(flights,{recursive:true});mkdirSync(saves,{recursive:true});
const save=join(saves,`${label}.${past}.gz`),say=(row,code)=>{console.log(JSON.stringify(row));process.exit(code);};
if(!await pastSave(save,{character:past,to:mission,label}))say({reached:false,why:`the ${past} pilot is never offered this mission`},1);
const out=join(flights,'fighter.json');await node('tools/playtest/mission-run.mjs',{mission,past,player:'fighter',seed,label,name:past,save,scene:{step:scene,count,...(from&&{from})},out});
const run=read(out);if(!run?.steps)say({reached:false,why:run?.why??'the flight left no result'},1);
say({reached:true,version:run.version,status:run.status,seconds:run.seconds,steps:run.steps.map(step=>step.node),put:!!from},0);
