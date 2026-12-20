// Disposable 4.4 host. Stage the Mars leg through the real mission graph, then observe only.
import assert from 'node:assert/strict';
import {serveStaging} from './lib/host.mjs';
import {equipPilot} from './ch45-flythrough-stage.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {advanceMissionSystem,missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities,missionPilotKey} from '../../packages/sim/mission-scenarios.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {chargeBeamView} from '../../packages/sim/charge-beam.mjs';
import {npcLimits} from '../../packages/sim/npc-performance.mjs';
import {nearestBody} from '../../packages/sim/system-bodies.mjs';
import {hullBound} from '../../packages/sim/compound-sweep.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';

const definition=missionDefinitions.find(mission=>mission.id==='ch4-endgame');
const runOf=host=>host.region.missionGraph?.runs.findLast(run=>run.definitionId===definition.id);
const position=({x,y,z})=>({x,y,z});
let pilotId,entry;
const approach={};

// Edge polls through control files and can miss the instant the beam starts.
// Keep the start, arrival, two samples bracketing the shot and closest pass to Earth.
function watchApproach(region,run){
  const timer=setInterval(()=>{
    if(run.stage!=='active'||(approach.start&&run.node!=='closing'))return clearInterval(timer);
    if(run.node!=='closing'||run.elapsed===approach.beforeShot?.seconds)return;
    const [ship]=findMissionEntities(region,run,'flagship');
    if(!ship)return;
    if(approach.shot){
      // Zero hull starts the warning. The platform is still visible until reactor detonation.
      if(!approach.detonation){
        const impact=region.get('sol').impacts.find(hit=>hit.targetId===approach.shot.id&&hit.detonateTick!==undefined);
        if(impact){
          const range=Math.hypot(ship.x-impact.x,ship.y-impact.y,ship.z-impact.z);
          const frame={seconds:run.elapsed,range,speed:ship.speed,clearance:range-approach.shot.bounds};
          if(!approach.nearestWreck||range<approach.nearestWreck.range)approach.nearestWreck=frame;
          if(impact.detonated)approach.detonation=frame;
        }
      }
      const {body,altitude}=nearestBody('sol',ship);
      const clearance=altitude-body.clearance;
      if(!approach.closest||clearance<approach.closest.clearance){
        approach.closest={seconds:run.elapsed,body:body.id,clearance,hull:ship.hull,flagship:position(ship)};
      }
      return;
    }
    const [platform]=findMissionEntities(region,run,'grid-final');
    if(!platform)return;
    const sample={seconds:run.elapsed,flagship:position(ship),speed:ship.speed,hull:ship.hull,
      speedLimit:npcLimits(ship).speedLimit,
      platform:position(platform),platformHull:platform.hull,
      range:Math.hypot(ship.x-platform.x,ship.y-platform.y,ship.z-platform.z)};
    approach.start??=sample;
    const [apollo]=findMissionEntities(region,run,'apollo');
    if(apollo)approach.arrival??=sample;
    if(apollo&&run.crippleBeams?.some(beam=>beam.from===apollo.id&&beam.to===platform.id)){
      approach.shot={...sample,id:platform.id,bounds:hullBound(shipBoxes(ship))+hullBound(shipBoxes(platform))};
    }else approach.beforeShot=sample;
  },25);
  timer.unref();
}

function seed({loadout},host){
  assert.equal(pilotId,undefined,'staging happens once, before the flight');
  const pilot=host.pilotOf();
  assert.ok(pilot,'join the disposable host before staging');
  pilotId=pilot.id;
  equipPilot(pilot,loadout);
  prepare(host.region,definition,pilot);
  const state=()=>host.region.missionGraph;
  const step=()=>advanceMissionSystem(host.region,.1,missionDefinitions);
  const {systemId,portId}=definition.contact;
  host.place(pilot,systemId,[0,0,0],{portId});
  assert.ok(missionOrder(host.region,pilot,{
    action:'accept',missionId:definition.id,offerRevision:state().worldRevision
  },missionDefinitions),state().notice);
  const run=runOf(host);
  function choose(choiceId){
    assert.ok(missionOrder(host.region,pilot,{
      action:'choose',runId:run.id,runRevision:run.revision,choiceId
    },missionDefinitions),state().notice);
  }
  choose('go');
  assert.equal(run.node,'mars');
  const mars=definition.nodes.mars.objective;
  host.place(pilot,mars.systemId,mars.position);
  step();
  assert.equal(run.node,'chorus');
  const objectives=definition.nodes.chorus.objective.objectives;
  const escort=objectives.find(item=>item.type==='escort');
  const interceptor=objectives.find(item=>item.type==='down');
  const [lead]=findMissionEntities(host.region,run,interceptor.group);
  for(let i=0;i<300&&!lead.missionHostile;i++)step();
  assert.ok(lead.missionHostile,'the lead interceptor joined the fight');
  lead.disabled=true;
  const ships=findMissionEntities(host.region,run,escort.group);
  assert.ok(ships.length>=escort.minSurvivors,'the mission spawned its transports');
  // For this review the Mars escort is fulfilled at its real end point.
  for(const ship of ships)[ship.x,ship.y,ship.z]=escort.destination;
  const marker=definition.nodes.earth.objective;
  const [x,y,z]=escort.destination,[tx,ty,tz]=marker.position;
  const yaw=Math.atan2(tx-x,tz-z);
  host.place(pilot,escort.systemId,escort.destination,{yaw});
  pilot.pitch=Math.atan2(ty-y,Math.hypot(tx-x,tz-z));
  step();
  assert.equal(run.node,'paymaster');
  choose('hold');
  assert.equal(run.node,'earth');
  const range=Math.hypot(tx-pilot.x,ty-pilot.y,tz-pilot.z);
  assert.ok(range>marker.radius,'the pilot must fly into Earth’s marker');
  watchApproach(host.region,run);
  entry={node:run.node,position:position(pilot),range,markerRadius:marker.radius,
    prior:'Accepted on Babylon 5. Mars transit, interceptor disable and escort arrival staged; the Hold choice was sent through missionOrder.'};
  return entry;
}

function view(host){
  const graph=host.region?.missionGraph,run=runOf(host);
  const world=pilotId&&locate(host.region,pilotId),pilot=world?.pilots.get(pilotId);
  if(!run)return {pilotPresent:!!host.pilotOf()};
  const groups={};
  for(const [name,record] of Object.entries(run.groups)){
    groups[name]={
      count:record.ids.length,
      down:Object.values(record.outcomes??{}).filter(ship=>ship.destroyed||ship.disabled||ship.hull<=0).length,
      ships:findMissionEntities(host.region,run,name).map(ship=>({
        id:ship.id,name:ship.name,hullId:ship.hullId,...position(ship),speed:ship.speed,
        hull:ship.hull,shield:ship.shield,armor:ship.armor,hostile:!!ship.missionHostile,
        disabled:!!ship.disabled,destroyed:!!ship.destroyed,departing:!!ship.missionVortex,
        marked:(ship.designatedSeconds??0)>0,target:ship.npcTarget,crippled:!!ship.crippled
      }))
    };
  }
  // Capture the battle from Sol even if the pilot has started the journey home.
  const sol=host.region.get('sol');
  const missionIds=new Set(Object.values(run.groups).flatMap(group=>group.ids));
  const shots=sol.shots.filter(shot=>missionIds.has(shot.ownerId)||shot.ownerId===pilotId).map(shot=>({
    id:shot.id,kind:shot.kind,weaponId:shot.weaponId,ownerId:shot.ownerId,lockId:shot.lockId,mountId:shot.mountId
  }));
  const hits=sol.impacts.filter(hit=>hit.ownerId===pilotId&&missionIds.has(hit.targetId)).map(hit=>({
    id:hit.id,targetId:hit.targetId,layer:hit.layer
  }));
  const result=pilot?.account?.missionResults?.find(item=>item.runId===run.id)??pilot?.account?.missionResult;
  return {
    entry,pilotPresent:!!pilot,pilotOnline:!!pilot&&(!host.region.missionOnline||host.region.missionOnline.has(missionPilotKey(pilot))),
    pilot:pilot&&{id:pilot.id,system:world.systemId,port:pilot.portId,hull:pilot.hull,loadout:pilot.loadoutId,...position(pilot)},
    node:run.node,stage:run.stage,elapsed:run.elapsed,revision:run.revision,
    nodes:run.history.filter(event=>event.node).map(event=>event.node),
    notice:run.notice||graph.notice,groups,shots,hits,approach,events:run.receipts.filter(receipt=>receipt.includes(':event:'))
      .map(receipt=>receipt.slice(run.id.length+1)).filter(event=>/^[^:]+:event:[^:]+$/.test(event)),
    scriptedBeams:(run.crippleBeams??[]).map(({from,to})=>({from,to})),
    charges:pilot?(chargeBeamView(host.region,world,pilot)?.chargeBeams??[]):[],
    flags:Object.fromEntries(Object.entries(graph.flags).filter(([name])=>/^canon\.(earthLiberated|clarkDead|marsFreed|marcusDied)$|^ch4\.mars$/.test(name))),
    result:result&&{outcome:result.outcome,credits:result.credits,epilogue:result.epilogue}
  };
}

await serveStaging({commands:{seed,report:()=>null},view});
