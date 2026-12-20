// Shared by the convoy tests: a pilot who flies a real generated escort contract through the server's own tick. Not a test file.
// The pilot stays 400 m from the freighters and asks for the jump `delay` seconds after the word to jump. Nothing else is moved by hand, except the
// raiders: each is beaten `beat` seconds after it appears (0 at once, null never: an escort who does not fire a shot).
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {place,newRegion,prepare} from './mission-autoplay-support.mjs';
import {locate,requestJump,tickRegion} from './regional.mjs';
import {gatePoint} from './mission-routes.mjs';

export const DT=1/30;
export const flies=ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0;
/** Convoys from the board: no favour, no naval qualification, nothing a new pilot could not accept. */
export const boardConvoy=def=>def.contract.variant==='convoy'&&!def.contract.favour&&!def.contract.navalQualification&&!def.requirements?.contractWork&&!def.requirements?.navalLicence;
export const convoyShips=def=>def.nodes.leg0.enter[0].ships;

// level: the pilot's contract level. immortal: the pilot's own ship is kept whole, so the run says nothing about how hard the fight is.
// group: the ships to stay with. watch(game) runs after every tick; until(game) ends the flight early.
export function flyConvoy(def,{delay=3,watch=()=>{},limit=1500,beat=0,level,immortal=false,group='relief',until=()=>false}={}){
  const region=newRegion(),all=[...missionDefinitions,def],home=region.get(def.contact.systemId);
  addPilot(home,'ace','Ace');const pilot=home.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1000;
  if(level!==undefined)pilot.account.contractLevel=level;
  prepare(region,def,pilot);advanceMissionSystem(region,0,all);place(region,pilot,def.contact.systemId,{portId:def.contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},all),region.missionGraph.notice);
  const run=()=>region.missionGraph.runs.at(-1),ships=()=>findMissionEntities(region,run(),group),route=def.contract.route;
  const raiders=()=>Object.entries(run().groups).filter(([,record])=>record.config?.attackGroup===group).flatMap(([name])=>findMissionEntities(region,run(),name));
  // losses: {name, node, t} for each freighter, t in seconds into its leg. hit: the first damage of each leg.
  const game={region,pilot,def,run,ships,raiders,hails:[],left:{},legSeconds:{},losses:[],hit:{},t:0,view:()=>missionSystemView(region,pilot,all).active,
    away:seconds=>{for(let n=0;n<seconds/DT;n++){advanceMissionSystem(region,DT,all);tickRegion(region,DT);}}};// the world goes on without this pilot
  const heard=new Set(),seen=new Map(),health=new Map();let calledAt=null,node=run().node;
  const beside=()=>{const lead=ships().find(flies);if(lead)place(region,pilot,run().groups[group].systemId,{position:[lead.x+400,lead.y+60,lead.z]});};
  beside();
  for(;game.t<limit&&run().stage==='active'&&!until(game);game.t+=DT){
    if(immortal)Object.assign(pilot,{hull:99999,maxHull:99999});
    if(beat!==null)for(const raider of raiders()){
      if(!seen.has(raider.id))seen.set(raider.id,game.t);
      if(game.t-seen.get(raider.id)>=beat)Object.assign(raider,{hull:0,destroyed:true});
    }
    advanceMissionSystem(region,DT,all);tickRegion(region,DT);
    for(const hail of run().hailEvents??[])if(!heard.has(hail.id)){heard.add(hail.id);const row={id:hail.id,text:hail.text,speaker:hail.speaker,t:game.t,node:run().node,flying:ships().filter(flies).map(ship=>({name:ship.name,at:!!ship.missionAtGate}))};game.hails.push(row);
      if(/^(We are all a|A)t the gate\. Jump/.test(hail.text))calledAt=game.t;}
    if(run().node!==node){node=run().node;calledAt=null;}
    const limitOf=run().definitionSnapshot.nodes[run().node]?.timeout;
    if(limitOf){game.legSeconds[node]=run().elapsed;game.left[node]=limitOf-run().elapsed;}
    for(const ship of ships()){
      const now=ship.hull+ship.armor+ship.shield;
      if(now<(health.get(ship.id)??now)-.5)game.hit[node]??=run().elapsed;
      health.set(ship.id,now);
      if(!flies(ship)&&!game.losses.some(row=>row.name===ship.name))game.losses.push({name:ship.name,node,t:run().elapsed});
    }
    watch(game);
    if(!pilot.jump&&!pilot.gateStage&&locate(region,'ace')){
      const system=locate(region,'ace').systemId,next=route[route.indexOf(system)+1];
      if(calledAt!==null&&game.t-calledAt>=delay&&next&&system===run().groups[group].systemId){
        const [x,y,z]=gatePoint(system);place(region,pilot,system,{position:[x+40,y,z-700]});requestJump(locate(region,'ace'),'ace',{destination:next});calledAt=Infinity;
      }else if(calledAt!==Infinity&&Math.round(game.t/DT)%30===0&&ships().some(flies))beside();
    }
  }
  return game;
}
/** A save and load in the middle of a flight: the run and every mission ship of its systems go through JSON. */
export function reloadRun(game){
  const state=game.region.missionGraph;state.runs[state.runs.length-1]=JSON.parse(JSON.stringify(game.run()));
  for(const world of game.region.values())world.traffic=world.traffic.map(ship=>ship.missionEntity?JSON.parse(JSON.stringify(ship)):ship);
}
