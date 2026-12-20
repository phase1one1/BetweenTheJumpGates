import {worldRegions} from '../world-region.mjs';

export function addLocalMissionTraffic(world,pilot,ship={hull:100}){
  const region=worldRegions.get(world)??new Map([[world.systemId,world]]);
  worldRegions.set(world,region);
  const graph=region.missionGraph??={year:world.campaignYear,flags:{},resolved:[]};
  const runs=graph.runs??=[];
  const run={id:'mission-fixture-'+runs.length,stage:'active',node:'flight',members:[{id:pilot.legalId||pilot.id}],
    definitionSnapshot:{nodes:{flight:{objective:{type:'travel',systemId:world.systemId}}}}};
  runs.push(run);
  world.traffic.push(Object.assign(ship,{missionEntity:true,missionRun:run.id}));
  return run;
}
