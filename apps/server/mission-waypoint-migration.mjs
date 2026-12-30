import {testMissionPredicate} from '../../packages/sim/mission-graph.mjs';

// Version 2 co-op policy adds one to the authored version. Only move the
// reviewed pins whose pilots are still on the old travel-only objective.
const routes={
  'ch2-coming-of-shadows':{version:17,latest:19,nodes:{leg1:'platform',leg2:'platform',posted:'reception'}},
  'side-missing':{version:15,nodes:{toProxima:'liaison',fromProxima:'wayfarer'}},
  'ch3-ship-of-tears':{version:19,latest:21,nodes:{leg1:'intercept',home1:'return'}},
  'ch3-shadow-dancing':{version:39,latest:41,nodes:{vleg:'vmuster',nleg:'field'}},
  'ch4-apotheosis':{version:11,nodes:{leg:'belt',relief:'home'},choice:'decideV'},
  'ch4-long-night':{version:11,nodes:{wreck:'picket',approach:'picket'},branchAt:'crates'},
  'ch4-into-the-fire':{version:17,latest:21,nodes:{leg:'lift'}},
  'side-proxima':{version:14,latest:17,nodes:{leg:'blockade',arrive:'blockade'}},
  'side-endgame':{version:9,nodes:{lane:'records'}},
  'ch5-movements':{version:14,latest:16,nodes:{track:'hunt'}},
};

// The catalogue version each route was last checked against. A version bump switches the route off until it is reviewed here
// (a test in save-migrations.test.mjs fails then). ch4-into-the-fire is left behind on purpose: migrateCorianaApproach below covers it.
const reviewedVersions={
  'ch2-coming-of-shadows':36,'side-missing':30,'ch3-ship-of-tears':46,'ch3-shadow-dancing':61,
  'ch4-apotheosis':39,'ch4-long-night':27,'ch4-into-the-fire':24,'side-proxima':34,'side-endgame':14,'ch5-movements':42
};
export const waypointMissions=Object.keys(routes);
export const waypointReviewed=(id,version)=>[routes[id].version+1,routes[id].latest,reviewedVersions[id]].includes(version);

export function migrateMissionWaypoints(graph,catalog){
  for(const run of graph.runs??[]){
    if(!run||typeof run!=='object')continue;
    const route=Object.hasOwn(routes,run.definitionId)?routes[run.definitionId]:null;
    const snapshot=run.definitionSnapshot;
    if(!route||run.stage!=='active'||snapshot?.version!==route.version||run.definitionVersion!==route.version)continue;
    const latest=catalog.get(run.definitionId);
    if(!Number.isInteger(latest?.version)||!waypointReviewed(run.definitionId,latest.version))continue;
    const oldNode=snapshot.nodes?.[run.node];
    if(run.node===route.choice&&oldNode?.objective?.type==='choice'&&latest.nodes[run.node]?.objective?.type==='choice'){
      // The warning choice is already open. Refresh its setup without
      // replaying the briefing or asking the player to make the trip again.
      run.definitionSnapshot=structuredClone(latest);
      run.definitionVersion=latest.version;
      run.revision=(run.revision??0)+1;
      continue;
    }
    if(!Object.hasOwn(route.nodes,run.node)||oldNode?.objective?.type!=='travel'||latest.nodes[run.node])continue;
    const branch=latest.nodes[route.branchAt]?.branches?.find(row=>testMissionPredicate(row.when,graph,run));
    const next=branch?.next??route.nodes[run.node];
    const node=latest.nodes[next];
    if(!node||branch?.effects?.length||node.enter?.length&&!node.enterOnArrival)continue;

    // Preserve earlier outcomes, cargo and spawned groups. A deferred entry
    // starts on arrival and its existing-group guard keeps the retired wreck.
    for(const hail of node.hails??[]){
      const suffix=hail.slot===undefined?hail.id:'slot:'+hail.slot;
      if(Object.keys(route.nodes).some(id=>run.hailReceipts?.includes(run.id+':'+id+':'+suffix))){
        const receipt=run.id+':'+next+':'+suffix;
        if(!run.hailReceipts.includes(receipt))run.hailReceipts.push(receipt);
      }
    }
    run.definitionSnapshot=structuredClone(latest);
    run.definitionVersion=latest.version;
    run.node=next;
    run.elapsed=0;
    run.flightElapsed=0;
    run.eventTimes={};
    run.optionalProgress=null;
    delete run.clockStart;
    (run.history??=[]).push({node:next,at:graph.clock??0});
    run.revision=(run.revision??0)+1;
  }
}

export function migrateCorianaApproach(graph,catalog){
  const latest=catalog.get('ch4-into-the-fire');
  // The new approach arrived in live version 19; later versions (20: the named patron gift, 2026-12-11) keep the same lift node.
  if(!(latest?.version>=19)||latest.nodes.lift?.objective?.systemId!=='coriana'||latest.nodes.lift.enter?.length&&!latest.nodes.lift.enterOnArrival)return;// an entry that waits for the arrival still runs for a moved run
  for(const run of graph.runs??[]){
    const snapshot=run?.definitionSnapshot;
    if(run?.stage!=='active'||run.definitionId!==latest.id||snapshot?.version!==run.definitionVersion)continue;
    const oldApproach=(snapshot.version===17&&run.node==='leg')||(snapshot.version===18&&run.node==='lift');
    if(!oldApproach||snapshot.nodes?.[run.node]?.objective?.type!=='travel'||Object.keys(run.groups??{}).length)continue;

    // An approach with no spawned groups can switch encounters on arrival.
    // Once any group has spawned, its routes and receipts belong to the old battle.
    if(run.node!=='lift')(run.history??=[]).push({node:'lift',at:graph.clock??0});
    run.node='lift';
    run.definitionSnapshot=structuredClone(latest);
    run.definitionVersion=latest.version;
    run.elapsed=0;
    run.flightElapsed=0;
    run.eventTimes={};
    run.optionalProgress=null;
    delete run.clockStart;
    run.revision=(run.revision??0)+1;
  }
}
