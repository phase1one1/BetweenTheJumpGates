// Test support for 3.3 Shadow Dancing, the battle at Sector 83 (shadow-dancing.test.mjs): the real mission through the real tick, from the gate to the
// quiet, with a pilot who stays beside the Neshara or her boats. `kill(ship, seconds here)` says which hostiles that pilot brings down. Not a test file.
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {chapterShips} from './mission-combat-flight.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {missionOrder} from './mission-system.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {newRegion,order,place,prepare} from './mission-autoplay-support.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {fleetFits} from './faction-fleet.mjs';

export const SPIRE='silent_spire';
const real=missionDefinitions.find(def=>def.id==='ch3-shadow-dancing');
const flies=ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0&&!ship.missionDeparted&&!ship.despawned;
export function battle({seed=1,start='field',picks=['rescue'],flags={},pilots=1,kill=()=>false,watch,until=()=>false,limit=600,at=[1697,0,2171]}={}){
  const def={...structuredClone(real),requirements:{},start};delete def.policyVersion;
  const region=newRegion(),home=region.get(def.contact.systemId),world=region.get(SPIRE),run=()=>region.missionGraph.runs.at(-1);
  seedSimRandom(region,seed*7919+29);region.measureFocus=true;
  const wing=Array.from({length:pilots},(_,i)=>{const id='ace'+i;addFittedPilot(home,id,'Ace '+i,chapterShips[3][0]);const pilot=home.pilots.get(id);pilot.legalId='seat:'+id;pilot.account.credits=1000;return pilot;}),pilot=wing[0];
  prepare(region,real,pilot);Object.assign(region.missionGraph.flags,flags);
  for(const each of wing)place(region,each,def.contact.systemId,{portId:def.contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},[def]),region.missionGraph.notice);
  if(pilots>1)for(const other of wing.slice(1))missionOrder(region,other,{runId:run().id,action:'join'},[def]);
  const driver=createFlightDriver(region,[def],wing);
  for(const [i,each] of wing.entries())place(region,each,SPIRE,{position:[at[0],at[1]+i*60,at[2]]});
  const group=name=>findMissionEntities(region,run(),name),path=[],hails=[],most={armed:0,all:0},lost={};let since=0;
  const game={region,run,world,pilot,wing,driver,group,def,path,hails,most,lost,flags:()=>region.missionGraph.flags,here:()=>driver.seconds-since};
  while(driver.seconds<limit&&run().stage==='active'&&!until(game)){
    const node=run().node;
    if(path.at(-1)?.node!==node){if(path.length)path.at(-1).seconds=+(driver.seconds-since).toFixed(1);path.push({node});since=driver.seconds;}
    const step=def.nodes[node];
    if(step.objective.type==='choice'){
      const pick=step.choices.find(choice=>picks.includes(choice.id));if(!pick)break;
      for(let i=0;i<20;i++)driver.step(wing.map(each=>[each,{}]));
      assert.ok(order(region,pilot,{action:'choose',choiceId:pick.id},run()),region.missionGraph.notice);continue;
    }
    const lead=[...group('pods'),...group('last-boat')].find(flies)??group('neshara').find(flies);
    if(node!=='field'&&lead)for(const [i,each] of wing.entries())Object.assign(each,{x:lead.x+420,y:lead.y+80+i*60,z:lead.z+120,vx:0,vy:0,vz:0,speed:0});
    const mine=world.traffic.filter(ship=>ship.missionRun===run().id&&flies(ship));
    most.all=Math.max(most.all,mine.length);most.armed=Math.max(most.armed,mine.filter(ship=>fleetFits[ship.hullId]?.weapon).length);
    for(const ship of mine)if(ship.missionHostile&&!ship.invulnerable&&kill(ship,game))Object.assign(ship,{hull:0,destroyed:true});
    driver.step(wing.map(each=>[each,{}]));
    for(const each of wing)if(each.hull<=0||each.docked)Object.assign(each,{hull:each.maxHull,docked:false,portId:null});
    for(const each of wing)Object.assign(each,{disabled:false,destroyed:false,trainingRecoverySeconds:0});
    for(const name of ['pods','last-boat'])for(const ship of group(name))if(!flies(ship))lost[ship.id]??=+driver.seconds.toFixed(1);
    watch?.(game);
  }
  if(path.length)path.at(-1).seconds??=+(driver.seconds-since).toFixed(1);
  return game;
}
export const nodes=game=>game.path.map(row=>row.node);
