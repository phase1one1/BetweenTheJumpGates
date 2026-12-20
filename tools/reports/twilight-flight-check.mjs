// Earlier story travel is staged at the Narn gate; subsequent movement uses normal flight inputs.
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {addPilot,interactionPoint,withinSiteRange} from '../../packages/sim/flight.mjs';
import {createRegion,tickRegion} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {missionHailsFor} from '../../packages/sim/mission-hails.mjs';
import {gateExitSpeed} from '../../packages/sim/jump-timing.mjs';
import {createFlightDriver} from '../../packages/sim/mission-flight-driver.mjs';
import {steerToward} from '../../packages/sim/combat-bot.mjs';
import {rng} from '../../packages/sim/aim-assist-eval.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function fly(pilot,target,stop=120){
  const aim=steerToward(pilot,target),brake=aim.distance<Math.max(stop,pilot.speed*1.25)||aim.angle>.9;
  return {turn:aim.turn,look:aim.look,thrust:brake?0:1,brake,fire:false};
}
function scenario(policy,crew,seed){
  const previous=Math.random;Math.random=rng(seed);
  try{
    const region=createRegion(),epsilon=region.get('epsilon'),narn=region.get('narn');attachMissionRewardAdapter(region);
    const pilots=Array.from({length:crew},(_,i)=>{
      const id=i?'wing':'courier';addPilot(epsilon,id,id);const pilot=epsilon.pilots.get(id);
      Object.assign(pilot,{legalId:'seat:'+id,docked:true,portId:'station'});return pilot;
    });
    const [lead,wing]=pilots;region.missionOnline=new Set(pilots.map(p=>p.legalId));
    const graph=initializeMissionSystem(region,missionDefinitions);graph.year=2259;graph.resolved=['ch2-coming-of-shadows'];
    assert.ok(missionOrder(region,lead,{action:'accept',missionId:'ch2-twilight',offerRevision:graph.worldRevision},missionDefinitions),graph.notice);
    const run=graph.runs.at(-1),order=(pilot,fields)=>assert.ok(missionOrder(region,pilot,{runId:run.id,runRevision:run.revision,...fields},missionDefinitions),graph.notice);
    if(wing)order(wing,{action:'helpAndTrack'});order(lead,{action:'choose',choiceId:'load'});
    const arrival=run.definitionSnapshot.nodes.narnApproach.objective.position;
    for(const [i,pilot] of pilots.entries()){
      epsilon.pilots.delete(pilot.id);narn.pilots.set(pilot.id,pilot);
      Object.assign(pilot,{x:arrival[0]+100*i,y:arrival[1],z:arrival[2],docked:false,portId:undefined,yaw:Math.PI,vz:-gateExitSpeed,speed:gateExitSpeed});
    }
    advanceMissionSystem(region,.05,missionDefinitions);tickRegion(region,.05);order(lead,{action:'choose',choiceId:'run'});
    const guidance=missionSystemView(region,lead,missionDefinitions,{run,raw:true}).active.position;assert.ok(guidance,'flank is projected');
    const flank={x:guidance[0],y:guidance[1],z:guidance[2]},site=narn.sites.find(s=>s.id==='narn-port'),berth=interactionPoint(site);
    const driver=createFlightDriver(region,missionDefinitions,pilots),heard=new Map(pilots.map(p=>[p.id,new Set()]));
    let raider,patrol,raidPoint,shot,departure,terminal,passed=false;
    // The co-op observer also watches the raider queue behind withdrawing patrols.
    const limit=30*(wing?180:100);
    for(let frame=0;frame<limit;frame++){
      const commands=[];
      if(run.node==='run'&&!lead.docked){
        if(distance(lead,flank)<240)passed=true;
        const goal=policy==='flank'&&!passed?flank:berth;
        commands.push([lead,withinSiteRange(lead,site)&&goal===berth?{brake:true,thrust:0,interact:lead.speed<35}:fly(lead,goal)]);
      }
      if(wing&&!wing.docked&&!wing.destroyed)commands.push([wing,fly(wing,raidPoint??{x:lead.x-190,y:lead.y+100,z:lead.z+180},raidPoint?600:150)]);
      driver.step(commands);
      const waves=narn.fleetWaves.filter(w=>w.clashId!==undefined);
      if(!raider&&waves.length===2){raider=waves.find(w=>w.faction==='narn')?.members[0];patrol=waves.find(w=>w.faction==='centauri')?.members[0];if(raider)raidPoint={x:raider.x,y:raider.y,z:raider.z};}
      if(raider&&patrol){
        if(!shot&&narn.shots.some(s=>s.ownerId===raider.id&&s.weaponId==='heavyGuided'))shot={seconds:+driver.seconds.toFixed(2),range:Math.round(distance(raider,patrol))};
        if(!departure&&raider.departed)departure=+driver.seconds.toFixed(2);
      }
      for(const pilot of pilots)for(const hail of missionHailsFor(region,pilot))if(hail.id.endsWith(':event:resistance-raid'))heard.get(pilot.id).add(hail.id);
      if(!terminal&&run.node!=='run')terminal={node:run.node,docked:lead.docked,port:lead.portId,seconds:+driver.seconds.toFixed(2)};
      if(terminal&&(!wing||departure))break;
    }
    if(policy==='direct')assert.equal(terminal?.node,'seized');
    else{assert.ok(passed);assert.equal(terminal?.node,'clinic');assert.ok(terminal.docked);assert.equal(terminal.port,'narn-port');}
    for(const pilot of pilots)assert.equal(heard.get(pilot.id).size,1,'each seat receives one raid hail');
    if(wing){assert.ok(shot,'Anvil observed in full regional tick');assert.ok(departure,'raid departed');}
    return {policy,crew,seed,terminal,shot,departure,seats:pilots.map(p=>({id:p.id,role:p===lead?'cargo carrier':'raid observer',hull:p.hull,armor:p.armor,shield:p.shield,hails:heard.get(p.id).size}))};
  }finally{Math.random=previous;}
}
for(const row of [['direct',1,1],['flank',1,1],['flank',2,7]])console.log(JSON.stringify(scenario(...row)));
