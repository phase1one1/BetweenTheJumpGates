// A step with a dead radio (node field `radio:{systemId,within,label}`), the ships a crew warns by flying up to them, and filming a ship (`view` on
// a scan). Through the real mission system and the pilots' own snapshots.
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {missionSystemView} from './mission-system.mjs';
import {regionalState} from './regional.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {at,definition,rig,ships,spawn} from './fleet-battle-fixture.mjs';

const step=(rigged,seconds,each)=>{for(let i=0;i<30*seconds;i++){each?.(i/30);rigged.driver.step(rigged.all.map(pilot=>[pilot,{}]));}};
const node=extra=>({title:'Lane',text:'Lane.',objective:{type:'wait',seconds:60},onSuccess:'success',onFailure:'failure',...extra});
const mission=nodes=>({...definition(),start:Object.keys(nodes)[0],nodes});
const dead={systemId:'sol',within:600,label:'Radio dead'};
const line=(text,extra={})=>({speaker:'Ship’s master',text,systemId:'sol',...extra});
const heard=(rigged,pilot,into)=>{for(const row of missionHailsFor(rigged.region,pilot))if(row.expiresAt>0)into.add(row.text);};
const beside=(pilot,ship,gap)=>Object.assign(pilot,{x:ship.x+gap,y:ship.y,z:ship.z,vx:0,vy:0,vz:0,speed:0});
const barge=(group,x,name)=>spawn(group,at(x,0,0),[{hullId:'cargo',name}],{hostile:false,route:{destination:at(x,0,-7000),speed:40,independent:true,departs:true}});

test('a dead radio: a ship is heard close by, a lamp from anywhere, nobody else, and only while the step lasts',()=>{
  const def=mission({
    quiet:node({radio:dead,objective:{type:'wait',seconds:12},onSuccess:'after',enter:[barge('barge',3000,'Deep Nine')],
      events:[{id:'lamp',after:4,trigger:{kind:'elapsed'},effects:[],hail:line('Lamp: more ships in the sky.',{lamp:true})}],
      hails:[{id:'answer',...line('We see your lights.',{speakerGroup:'barge'}),trigger:{kind:'presence'}}]}),
    after:node({hails:[{id:'back',...line('You are clear on every band.'),trigger:{kind:'presence'}}]}),
  });
  validateMissionDefinitions([def]);
  const rigged=rig(3,def,{pilots:2}),{region,run,p,all}=rigged,first=new Set(),second=new Set();
  const listen=()=>{heard(rigged,all[0],first);heard(rigged,all[1],second);};
  step(rigged,3,listen);
  assert.deepEqual([...first],[],'the barge is too far off to be heard');
  assert.deepEqual(missionSystemView(region,p,[def]).active.radio,{dead:true,label:'Radio dead'});
  const [ship]=ships(region,run,'barge');
  step(rigged,6,()=>{beside(all[1],ship,300);listen();});
  assert.deepEqual([...second].sort(),['Lamp: more ships in the sky.','We see your lights.']);
  assert.deepEqual([...first],['Lamp: more ships in the sky.'],'the one who stayed away sees the lamp alone');
  assert.equal(run.hailEvents.find(event=>event.text.startsWith('Lamp')).lamp,true);
  // Elsewhere the radio works, and it is dead again for a pilot who comes back; the state is the step itself, so a reload changes nothing.
  region.get('sol').pilots.delete(p.id);region.get('epsilon').pilots.set(p.id,p);
  assert.equal(missionSystemView(region,p,[def]).active.radio,undefined);
  region.get('epsilon').pilots.delete(p.id);region.get('sol').pilots.set(p.id,p);
  assert.equal(missionSystemView(region,p,[def]).active.radio.dead,true);
  step(rigged,6,listen);
  assert.equal(run.node,'after');
  assert.equal(missionSystemView(region,p,[def]).active.radio,undefined);
  assert.ok(first.has('You are clear on every band.'));
});
test('a dead radio: a pilot who has left the mission has a radio that works',()=>{
  const def=mission({quiet:node({radio:dead,enter:[barge('barge',3000,'Deep Nine')],hails:[{id:'lamp',...line('Lamp.',{lamp:true}),trigger:{kind:'presence'}}]})});
  validateMissionDefinitions([def]);
  const rigged=rig(5,def,{pilots:2}),{region,run,all}=rigged;
  step(rigged,1);
  run.members=run.members.filter(member=>member.id!==all[1].legalId);
  assert.equal(missionSystemView(region,all[1],[def]).active?.radio,undefined);
  const lines=new Set();step(rigged,2,()=>heard(rigged,all[1],lines));
  assert.ok(!lines.has('Lamp.'),'and the crew’s lamp is not for him');
});
test('a dead radio: a line nobody could hear, and a wrong field, are refused',()=>{
  const refuses=(extra,text)=>assert.throws(()=>validateMissionDefinitions([mission({quiet:node({radio:dead,...extra})})]),text);
  refuses({hails:[{id:'x',...line('Hello?'),trigger:{kind:'presence'}}]},/dead radio/);
  refuses({events:[{id:'x',after:1,trigger:{kind:'elapsed'},effects:[],hail:line('Hello?')}]},/dead radio/);
  refuses({radio:{...dead,within:5}},/within/);refuses({radio:{...dead,systemId:'nowhere'}},/unknown system/);refuses({radio:{...dead,label:''}},/label/);refuses({radio:'off'},/radio must be/);
  assert.doesNotThrow(()=>validateMissionDefinitions([mission({quiet:node({radio:'clear'})})]));
});

// The three ships of a lane, each told by a pilot who comes close: one objective a ship, so the panel ticks them off and marks those still to go.
const crews=[['clinic',-2500,'Steady Hand'],['barge',0,'Deep Nine'],['school',2500,'Small Lamp']];
const warnDef=()=>mission({warn:node({radio:dead,enter:crews.map(([group,x,name])=>barge(group,x,name)),
  objective:{type:'all',objectives:crews.map(([group,,name])=>({type:'scan',group,systemId:'sol',radius:400,duration:3,maxSpeed:400,task:{line:'Signal '+name,doing:'signalling '+name}}))},
  events:crews.map(([group,,name])=>({id:'told-'+group,after:0,trigger:{kind:'scanHeld',group,seconds:2.5},hail:line(name+' answers.',{speakerGroup:group}),
    effects:[{type:'flag',key:'told.'+group,value:true},{type:'withdrawCompact',patron:'vorlon'},...(group==='school'?[]:[{type:'reroute',group,destination:at(0,0,6000),speed:80,independent:true}])]}))})});
test('warning ships by flying close: the panel lists and marks those left, each answers and turns, and two pilots share the work',()=>{
  const def=warnDef();
  validateMissionDefinitions([def]);
  const rigged=rig(7,def,{pilots:2}),{region,state,run,all}=rigged,[lead,wing]=all,lines=new Set();
  for(const pilot of all)pilot.account.patrons={compact:'vorlon'};
  step(rigged,.5,()=>{lead.x=at(-9000,0,0)[0];wing.x=at(9000,0,0)[0];});
  const ship=Object.fromEntries(crews.map(([group])=>[group,ships(region,run,group)[0]]));
  const rows=pilot=>missionSystemView(region,pilot,[def]).active.objectives;
  assert.deepEqual(rows(lead).map(row=>[row.status,row.targetId]),crews.map(([group])=>['active',ship[group].id]));
  assert.ok(crews.every(([,,name],i)=>rows(lead)[i].line.includes(name)));
  step(rigged,4,()=>{beside(lead,ship.clinic,300);beside(wing,ship.school,-300);heard(rigged,lead,lines);heard(rigged,wing,lines);});
  assert.deepEqual([...lines].sort(),['Small Lamp answers.','Steady Hand answers.']);
  assert.deepEqual([state.flags['told.clinic'],state.flags['told.barge'],state.flags['told.school']],[true,undefined,true]);
  const barge=ship.barge.z,clinic=ship.clinic.z;
  step(rigged,4,()=>{beside(lead,ship.clinic,2000);beside(wing,ship.barge,3000);});
  assert.ok(ship.clinic.z>clinic+100,'a ship that was told turns away');
  assert.ok(ship.barge.z<barge-50,'one that was not keeps its course');
  assert.deepEqual(run.members.map(member=>(member.consequences??[]).filter(row=>row.kind==='compactEnds').length),[1,1],'each of them did it, once');
  // The one who has more to say leaves; the other finishes.
  wing.docked=true;
  step(rigged,4,()=>beside(lead,ship.barge,300));
  assert.equal(run.stage,'success');
  assert.equal(state.flags['told.barge'],true,'the last ship’s own event is not lost when the step ends');
});

test('filming: inside the distance and ahead of the ship for the whole time, at any speed, beside the main objective',()=>{
  const film={type:'scan',group:'killer',systemId:'sol',radius:9000,duration:10,view:true,task:{line:'Film the weapon',doing:'filming'}};
  const def=mission({shot:node({enter:[spawn('killer',at(0,0,6000),[{hullId:'shadow-planet-killer',name:'Planet-killer',invulnerable:true}],{hostile:false})],optional:{id:'film',label:'Film the weapon: get within 9 km of it and keep it in view for 10 seconds',objective:film}})});
  validateMissionDefinitions([def]);
  const rigged=rig(8,def),{region,run,p}=rigged,row=()=>missionSystemView(region,p,[def]).active.scans.find(scan=>scan.id==='optional');
  const look=yaw=>()=>Object.assign(p,{x:at(0,0,0)[0],y:at(0,0,0)[1],z:at(0,0,0)[2],yaw,pitch:0,speed:180});
  step(rigged,2,look(Math.PI));
  assert.equal(row().blocked,'view');assert.equal(row().maxSpeed,undefined);assert.equal(row().elapsed,0);
  step(rigged,5,look(.2));
  assert.ok(row().elapsed>3&&run.stage==='active');
  step(rigged,1,look(Math.PI));
  assert.deepEqual([row().state,row().reason],['stopped','view']);
  step(rigged,11,look(0));
  assert.equal(run.optionalProgress?.status,'complete');assert.equal(run.stage,'active','the main objective goes on');
  const far=structuredClone(def);delete far.nodes.shot.optional.objective.view;
  assert.throws(()=>validateMissionDefinitions([far]),/radius/);
});
