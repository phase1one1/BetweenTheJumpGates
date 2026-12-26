// A mission ship that leaves by the gate gives way to a pilot who is flying to it, and still leaves afterwards.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,requestJump,tickRegion} from './regional.mjs';
import {addPilot,setInput} from './flight.mjs';
import {gatePoint} from './gate-frame.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities,retireMissionEntities} from './mission-scenarios.mjs';

const step=1/30;

function leave(hullId,{count=1,head=0,pilot=true}={}){
  const region=createRegion(),world=region.get('narn'),gate=world.gate;
  region.missionOnline=new Set(['ship']);
  addPilot(world,'ship','ship');
  const ship=world.pilots.get('ship');
  const start=gatePoint(gate,300,60,-2600);
  Object.assign(ship,start,{yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0,docked:false,portId:null});
  const run={id:'leaving',stage:'active',title:'Leaving',members:[],groups:{},receipts:[]};
  const from=gatePoint(gate,-200,0,-1500);
  applyMissionEffect(region,{},run,{type:'spawn',group:'g',systemId:'narn',position:[from.x,from.y,from.z],hostile:false,formation:'loose',
    ships:[{hullId,name:'Transport',role:'convoy',count}]},'g');
  retireMissionEntities(region,run);
  let seq=1,time=0,jumped,gone,contacts=0,since=world.tick;
  setInput(world,'ship',{seq:seq++,flightAssist:true});
  while(time<150&&!(gone&&(jumped||!pilot))){
    if(pilot&&time>=head&&!ship.gateStage&&!ship.jump&&jumped===undefined)requestJump(world,'ship',{destination:'epsilon'});
    if(world.pilots.has('ship'))setInput(world,'ship',{seq:seq++,flightAssist:true});
    tickRegion(region,step);moveMissionEntities(region,run,step);time+=step;
    if(ship.jump)jumped??=time;
    if(ship.lastCollision?.tick>since){contacts++;since=ship.lastCollision.tick;}
    if(!findMissionEntities(region,run,'g').some(craft=>!craft.destroyed&&!craft.departed))gone??=time;
  }
  return {jumped,gone,contacts,stage:!!ship.gateStage,notice:ship.account?.receipt};
}

for(const [hullId,count] of [['bulk-freighter',1],['cargo',2],['thentus',1]])test(hullId+' x'+count+': the pilot who arrives with a leaving ship jumps at once, and the ship leaves right after',t=>{
  const run=leave(hullId,{count});
  t.diagnostic(JSON.stringify(run));
  assert.ok(run.jumped<25,'the pilot jumps without waiting for the ship: '+run.jumped);
  assert.ok(run.gone<60,'the ship still leaves by the gate, well before it is written off: '+run.gone);
  assert.equal(run.contacts,0);
});
