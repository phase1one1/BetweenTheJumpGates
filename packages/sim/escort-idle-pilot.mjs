// Test support: one story escort, flown by a pilot who stays beside the ward and never fires (escort-needs-pilot.test.mjs). Not a test file.
import {bareMission} from './bare-mission.mjs';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {chapterShips} from './mission-combat-flight.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {missionOrder} from './mission-system.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {newRegion,order,place,prepare} from './mission-autoplay-support.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {adrift} from './ward-tow.mjs';
import {CONTACT_RANGE} from './mission-experience.mjs';
import {flies as flying} from './convoy-flight-support.mjs';

const BESIDE=400,LIMIT=300;// metres from the ward (a row's `beside` instead, a row's `tow` once the attackers are beaten: near enough to pull); seconds
export const escortKey=row=>row.id+'/'+row.node;
// Another fight for every seed: each hostile group begins up to `metres` from its own place along each axis (a row's `scatter`). Seed 1 is as written.
// For a battle whose first moves hold no chance of their own: without it every seed flies the same fight.
function scatter(def,seed,metres){
  let dice=seed*7919;const roll=()=>((dice=dice*48271%2147483647)/2147483647-.5)*2;
  for(const node of Object.values(def.nodes))for(const item of node.enter??[])if(item.type==='spawn'&&item.hostile&&Array.isArray(item.position))item.position=item.position.map(value=>value+roll()*metres);
}
const flies=ship=>flying(ship)&&!ship.missionDeparted&&!ship.despawned;

// The real mission, started at `start` (with the start effects of a row's `after` node as well), with the pilot held beside the ward. `beaten`: the attackers fall as soon as they appear.
export function escort(row,{seed=1,beaten=false,change,watch}={}){
  const real=missionDefinitions.find(def=>def.id===row.id),def={...structuredClone(real),requirements:{},start:row.start??row.node};bareMission(def);change?.(def);
  if(row.after)def.nodes[def.start].enter=[...def.nodes[row.after].enter,...def.nodes[def.start].enter??[]];
  if(row.scatter&&seed>1)scatter(def,seed,row.scatter);
  const region=newRegion(),home=region.get(def.contact.systemId),run=()=>region.missionGraph.runs.at(-1);
  seedSimRandom(region,seed*7919+29);region.measureFocus=true;
  addFittedPilot(home,'ace','Ace',chapterShips[real.chapter??2][0]);const pilot=home.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1000;
  prepare(region,real,pilot);Object.assign(region.missionGraph.flags,row.flags??{});region.missionGraph.completed.push(...row.completed??[]);
  place(region,pilot,def.contact.systemId,{portId:def.contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},[def]),region.missionGraph.notice);
  const driver=createFlightDriver(region,[def],[pilot]),world=region.get(row.systemId),side=seed*Math.PI*2/4+.4;
  place(region,pilot,row.systemId,{position:[0,9000,0]});
  const wards=()=>row.ward.flatMap(group=>findMissionEntities(region,run(),group)),seen=new Map(),out={contact:null,lost:null,pilotDown:null,losses:[],seconds:0};
  const gap=beaten&&row.tow||row.beside||BESIDE;let lead=null;
  while(driver.seconds<LIMIT&&run().stage==='active'){
    const at=run().node,node=def.nodes[at];
    if(node.objective.type==='choice'){const pick=node.choices.find(choice=>row.picks?.includes(choice.id));if(!pick)break;assert.ok(order(region,pilot,{action:'choose',choiceId:pick.id},run()),region.missionGraph.notice);continue;}
    if(out.entered&&at!==row.node)break;
    if(at===row.node)out.entered??=driver.seconds+1e-6;
    lead=(beaten?wards().find(ship=>flies(ship)&&adrift(ship)):null)??wards().find(flies)??lead;// with the fight won, the one that needs a tow comes first
    if(lead)Object.assign(pilot,{docked:false,portId:null,x:lead.x+Math.cos(side)*gap,y:lead.y+60,z:lead.z+Math.sin(side)*gap,vx:0,vy:0,vz:0,speed:0});
    if(beaten)for(const ship of world.traffic)if(ship.missionRun===run().id&&ship.missionHostile&&!ship.invulnerable)ship.disabled=true;
    driver.step([[pilot,{}]]);watch?.({region,run,seconds:driver.seconds,pilot,lead});
    if(pilot.hull<=0||pilot.docked){out.pilotDown??=driver.seconds;Object.assign(pilot,{hull:pilot.maxHull,docked:false,portId:null});}
    if(lead&&out.contact===null&&world.traffic.some(ship=>ship.missionRun===run().id&&ship.missionHostile&&flies(ship)&&Math.hypot(ship.x-lead.x,ship.y-lead.y,ship.z-lead.z)<=CONTACT_RANGE))out.contact=driver.seconds;
    for(const ship of wards()){
      const was=seen.get(ship.id);seen.set(ship.id,{full:ship.maxHull+ship.maxArmor+ship.maxShield,name:ship.name,down:!ship.missionDeparted&&!ship.missionGateDone&&(!!ship.destroyed||!!ship.disabled||ship.hull<=0),gone:!!(ship.missionDeparted||ship.missionGateDone),health:ship.hull+ship.armor+ship.shield});
      if(!was?.down&&seen.get(ship.id).down)out.losses.push({name:ship.name,at:driver.seconds});
    }
    if(wards().length&&wards().every(ship=>ship.missionAtGate&&flies(ship))&&wards().every(ship=>!ship.missionRoute?.gateDeparture)){out.atGate=true;break;}// a gate hop: the pilot can jump with it now
  }
  const total=seen.size,down=out.losses.length;
  const left=[...seen.values()].map(ship=>Math.round(100*Math.max(0,ship.health)/ship.full));
  return {...out,left,seconds:driver.seconds,node:run().node,stage:run().stage,total,down,allLost:total>0&&down===total,lost:down===total&&total?out.losses.at(-1).at:null,
    arrived:!!out.atGate||run().node===def.nodes[row.node].onSuccess||run().stage==='success'};
}
