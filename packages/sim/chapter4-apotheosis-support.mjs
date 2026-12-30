// 4.1 Falling Toward Apotheosis flown by scripted pilots with the ordinary controls, through the real mission and the real tick.
// Used by chapter4-apotheosis*.test.mjs.
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {chapterShips} from './mission-combat-flight.mjs';
import {formUp,towStation} from './cover-pilot.mjs';
import {createBot} from './combat-bot.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {missionOrder,missionSystemView} from './mission-system.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {wordOf} from './word-state.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {newRegion,place,prepare} from './mission-autoplay-support.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';

export const mission=missionDefinitions.find(definition=>definition.id==='ch4-apotheosis');
export const LANE='kar_desh_belt',NIGHT='coop-night-scale',TRANSPORTS=['coop-long-tare','coop-second-shift',NIGHT],BOATS=['clinic','barge','school'],RAIDERS=['raid-a','raid-b'];
const decided={silent:['vorlon','silent'],warned:['vorlon','warn'],drillV:['vorlon','drill'],listed:[undefined,'list'],paying:[undefined,'paying'],jammed:['shadow','jam'],relayed:['shadow','relay']};
export const answers=Object.keys(decided);
const alive=ship=>!!ship&&!ship.destroyed&&!ship.disabled&&ship.hull>0&&!ship.missionDeparted;

/** `aside`: how far beside the ring's middle its pilots wait, m, so that one case can be flown a little differently.
 * The mission from the scale at Ventari on: the choice is made there through the real order, by a pilot with the compact that goes with it. */
export function atTheScale(answer,{pilots=1,compacts,seed=7,ship=chapterShips[4][0],aside=0}={}){
  const [compact,choiceId]=decided[answer],start=compact==='vorlon'?'decideV':compact==='shadow'?'decideS':'decideN';
  const def={...structuredClone(mission),requirements:{},start};
  const region=newRegion(),home=region.get('epsilon');seedSimRandom(region,seed);region.measureFocus=true;
  const all=Array.from({length:pilots},(_,i)=>{addFittedPilot(home,'p'+i,'Pilot '+i,ship);const pilot=home.pilots.get('p'+i);pilot.legalId='seat:p'+i;return pilot;});
  prepare(region,mission,all[0]);
  const held=compacts??[compact];
  for(const [i,pilot] of all.entries())if(held[i])pilot.account.patrons={...(pilot.account.patrons??{}),compact:held[i]};
  if(answer.startsWith('drill'))wordOf(all[0].account).held['leak-drill']={at:2261};
  for(const pilot of all)place(region,pilot,'epsilon',{portId:'station'});
  const state=region.missionGraph;
  assert.ok(missionOrder(region,all[0],{action:'accept',missionId:def.id,offerRevision:state.worldRevision},[def]),state.notice);
  const run=state.runs.at(-1);
  for(const pilot of all.slice(1))if(!run.members.some(member=>member.id===pilot.legalId))run.members.push({id:pilot.legalId,name:pilot.name});
  for(const pilot of all)place(region,pilot,LANE,{portId:'kar_desh_belt-port'});
  const c={region,run,def,all,pilot:all[0],state,flags:state.flags,driver:createFlightDriver(region,[def],all),said:[],heard:all.map(()=>new Set()),steps:[],
    ships:group=>findMissionEntities(region,run,group),ship:group=>findMissionEntities(region,run,group)[0],
    view:(pilot=all[0])=>missionSystemView(region,pilot,[def],{run,raw:true}).active,
    choose(choiceId,pilot=all[0]){assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},[def]),state.notice);},
    /** One tick; `inputs`: [pilot, input] rows. */
    tick(inputs=[]){
      if(c.steps.at(-1)?.node!==run.node)c.steps.push({node:run.node,at:c.driver.seconds});
      c.driver.step(inputs);
      for(const hail of run.hailEvents??[])if(!c.said.some(row=>row.id===hail.id))c.said.push({id:hail.id,node:run.node,at:c.driver.seconds,speaker:hail.speaker,text:hail.text,lamp:!!hail.lamp});
      for(const [i,pilot] of all.entries())if(pilot)for(const row of missionHailsFor(region,pilot))c.heard[i].add(row.text);
    },
    began:node=>c.steps.find(row=>row.node===node)?.at,
    line:pattern=>c.said.find(row=>pattern.test(row.text))};
  c.choose(choiceId);c.aside=aside;
  assert.equal(run.node,'cover');
  return c;
}
/** A pilot who flies the mission. `tell`: the boats it goes for, in order; `film`: lets go of the tow to film the weapon; `tow`; `fight`. All by the controls. */
export function flyer(c,pilot,{tell=[],film=false,tow=true,fight=true}={}){
  const bot=createBot(),point=ship=>({x:ship.x,y:ship.y,z:ship.z});
  return ()=>{
    const node=c.run.definitionSnapshot.nodes[c.run.node];
    if(pilot.docked){pilot.docked=false;pilot.portId=null;pilot.z-=250;}
    let goal=null,hostiles=[];
    const night=c.ship(NIGHT),ring=mission.nodes.cover.objective.position,over={x:ring[0]+c.aside,y:ring[1],z:ring[2]};
    if(['cover','calling'].includes(c.run.node))goal=over;
    else if(c.run.node.startsWith('warn')){const next=tell.find(group=>!c.flags['ch4.told.'+group]);goal=next?point(c.ship(next)):over;}
    else if(['eclipse','shot','run'].includes(c.run.node)){
      if(film&&c.run.node==='shot'&&!c.flags['ch4.filmed']&&c.ship('pk')){
        const pk=c.ship('pk'),away=Math.hypot(pk.x-pilot.x,pk.y-pilot.y,pk.z-pilot.z);
        // close in until it is well within range, then turn the nose on it and wait
        goal=away>mission.nodes.shot.optional.objective.radius-300?point(pk):{x:pilot.x+(pk.x-pilot.x)/away*60,y:pilot.y+(pk.y-pilot.y)/away*60,z:pilot.z+(pk.z-pilot.z)/away*60};
      }else if(tow&&alive(night)&&c.run.node!=='eclipse'){
        goal=towStation(night)??point(night);
        // On the line it turns on whoever comes for her, without leaving her.
        if(fight&&night.missionTow?.by)hostiles=RAIDERS.flatMap(c.ships).filter(ship=>alive(ship)&&ship.missionHostile&&Math.hypot(ship.x-night.x,ship.y-night.y,ship.z-night.z)<900);
      }
      else{
        if(fight)hostiles=RAIDERS.flatMap(c.ships).filter(ship=>alive(ship)&&ship.missionHostile);
        goal=fight&&alive(night)?{...point(night),y:night.y+400}:over;
      }
    }else goal=over;
    void node;
    return [pilot,formUp(pilot,goal,hostiles)??bot.step(pilot,{hostiles,goal,dt:1/30})];
  };
}
/** Flies until the run is at `node` (or `seconds` have passed). */
export function flyTo(c,node,flyers=[],seconds=400,each=()=>{}){
  const end=c.driver.seconds+seconds;
  while(c.run.node!==node&&c.run.stage==='active'&&c.driver.seconds<end){each();c.tick(flyers.map(fly=>fly()));}
  return c;
}

// ---- for tests that put the pilot where he has to be instead of flying him there
export const nodes=mission.nodes,ring=nodes.cover.objective.position;
export const put=(pilot,[x,y,z])=>Object.assign(pilot,{docked:false,portId:null,x,y,z,vx:0,vy:0,vz:0,speed:0,hull:pilot.maxHull,shield:pilot.maxShield});
export const beside=(pilot,ship,gap=250)=>{if(ship)put(pilot,[ship.x+gap,ship.y,ship.z]);};
export const fly=(c,until,seconds,each=()=>{})=>{const end=c.driver.seconds+seconds;while(!until()&&c.driver.seconds<end&&c.run.stage==='active'){each();c.tick();}return until();};
export const over=(c,pilots=c.all)=>()=>{for(const [i,pilot] of pilots.entries())put(pilot,[ring[0],ring[1]+300*i,ring[2]]);};
/** To the first step with the radio dead; the pilots hold over the lane. */
export const toWarn=c=>{assert.ok(fly(c,()=>c.run.node.startsWith('warn'),20,over(c)));return c;};
export const tell=(c,group,pilot=c.pilot)=>{
  assert.ok(fly(c,()=>c.flags['ch4.told.'+group],8,()=>{over(c)();beside(pilot,c.ship(group),300);}),group+' is told');
  fly(c,()=>c.run.node!=='warn',.3,()=>beside(pilot,c.ship(group),300));
};
// For the steps after it: as if the three ships had been told.
export const allIn=c=>{for(const group of BOATS)c.flags['ch4.told.'+group]=true;return c;};
export const beat=(c,...groups)=>{for(const group of groups)for(const ship of c.ships(group))if(!ship.destroyed){ship.hull=0;ship.destroyed=true;}};
export const noFight=c=>beat(c,...RAIDERS,'duel-vorlon','duel-shadow');
export const compact=pilot=>pilot.account.patrons?.compact;
export const until=(c,node,each=over(c),seconds=130)=>assert.ok(fly(c,()=>c.run.node===node,seconds,each),'reaches '+node+', is at '+c.run.node);
