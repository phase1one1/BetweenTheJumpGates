// Staging host for convoy-stop-flight-edge.mjs (Linux Node in WSL). Accepts a real generated two-jump escort contract, puts the pilot beside the
// freighters once, and then only flies the pilot's own controls: beside the lead freighter, at raiders that come close, and to the gate when
// the freighters call the jump. The page presses the jump button. The pilot's hull is raised at the start so that a lost fight does not end the check.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {gateStop} from '../../packages/sim/mission-routes.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {botAlive,createBot,steerToward} from '../../packages/sim/combat-bot.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const run=h=>h.region?.missionGraph.runs.find(row=>/contract-convoy/.test(row.definitionSnapshot?.id));
const ships=h=>{const r=run(h);return r?findMissionEntities(h.region,r,'relief'):[];};
const flies=ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const packs=h=>Object.keys(run(h).groups).filter(name=>name.startsWith('ambush')).map(name=>({name,system:run(h).groups[name].systemId,ships:findMissionEntities(h.region,run(h),name)}));
const raiders=(h,pilot)=>packs(h).flatMap(pack=>pack.ships).filter(ship=>botAlive(ship)&&gap(ship,pilot)<3000);
const combat=createBot();
let handsOff=null;
// Fly to a point and match `pace` there, with the real throttle and brake.
function follow(pilot,point,pace,near){
  const aim=steerToward(pilot,point),want=Math.max(0,pace+(aim.distance-near)*.35);
  return {turn:aim.turn,look:aim.look,thrust:aim.angle<.6&&pilot.speed<want?1:0,brake:pilot.speed>want+8,flightAssist:true};
}
await serveStaging({
  commands:{
    accept(cmd,h){
      const g=h.region.missionGraph;g.year=cmd.year;g.worldRevision++;g.revision++;
      const board=generateMissionContracts(h.region.get('epsilon').incidentSeed||'epsilon',g.year,g.contractEpoch??0,{flags:g.flags});
      const all=[board,...[0,1,2,3].map(epoch=>generateMissionContracts('contracts-test',g.year,epoch))].flat();
      const convoys=all.filter(entry=>entry.contract?.variant==='convoy'&&entry.contract.jumps===2&&entry.nodes.leg0.enter[0].ships.length>1&&!entry.contract.favour&&!entry.contract.navalQualification&&!entry.requirements?.contractWork&&!entry.requirements?.navalLicence);
      const def=convoys.find(entry=>entry.contract.route[0]==='epsilon')??convoys[0];if(!def)return {none:true};
      const pilot=h.pilotOf(),site=h.region.get(def.contact.systemId).sites.find(entry=>entry.id===def.contact.portId);
      h.place(pilot,def.contact.systemId,[site.x,site.y,site.z],{portId:def.contact.portId});
      pilot.account.credits=Math.max(pilot.account.credits??0,5000);
      const ok=missionOrder(h.region,pilot,{action:'accept',missionId:def.id,offerRevision:g.worldRevision},[...missionDefinitions,def]);
      const lead=ships(h)[0];if(ok&&lead)h.place(pilot,def.contact.systemId,[lead.x-250,lead.y+90,lead.z-450]);
      Object.assign(pilot,{hull:99999,maxHull:99999});
      return {ok,notice:g.notice??null,route:def.contract.route,ships:ships(h).map(ship=>ship.hullId)};
    },
    fly(cmd,h){
      startServerBot(h,(pilot,world,dt)=>{
        const r=run(h),lead=ships(h).find(flies);if(!r||r.stage!=='active'||!lead||world.systemId!==r.groups.relief.systemId)return null;
        const hostiles=raiders(h,pilot);if(hostiles.length)return combat.step(pilot,{hostiles,goal:lead,hold:450,dt});
        if(handsOff===world.systemId)return null;// the jump button flies the pilot into the gate; any input takes the helm back
        if(ships(h).filter(flies).every(ship=>ship.missionAtGate)){
          const [x,y,z]=gateStop(world.systemId),wait={x:x+120,y,z:z-200};
          if(gap(pilot,wait)<150&&pilot.speed<15)handsOff=world.systemId;
          return follow(pilot,wait,0,40);
        }
        return follow(pilot,{x:lead.x-120,y:lead.y+60,z:lead.z},lead.speed??0,330);
      });
      return 'flying';
    },
  },
  view:h=>{
    const r=run(h),pilot=h.region&&h.pilotOf();if(!r||!pilot)return null;
    const group=ships(h);
    return {stage:r.stage,node:r.node,elapsed:Math.round(r.elapsed),limit:r.definitionSnapshot.nodes[r.node]?.timeout??null,system:r.groups.relief.systemId,pilotSystem:h.worldOf(pilot)?.systemId??null,jumping:!!pilot.jump||!!pilot.gateStage,
      hails:(r.hailEvents??[]).map(hail=>({id:hail.id,speaker:hail.speaker,text:hail.text})),
      ships:group.map(ship=>({name:ship.name,hull:ship.hullId,speed:Math.round(ship.speed??0),state:ship.missionWardState??null,at:[ship.x,ship.y,ship.z].map(Math.round),atGate:!!ship.missionAtGate,health:Math.round(ship.hull+ship.armor+ship.shield),lost:!flies(ship)})),
      packs:packs(h).map(pack=>({name:pack.name,system:pack.system,count:pack.ships.length,left:pack.ships.filter(ship=>flies(ship)&&!ship.withdrawal).length,out:pack.ships.map(ship=>ship.destroyed?'destroyed':ship.disabled?'disabled':ship.withdrawal?'withdrawn':'fighting').join()})),
      pilot:{speed:Math.round(pilot.speed),range:group[0]?Math.round(gap(group[0],pilot)):null}};
  },
});
