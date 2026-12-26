import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion} from './regional.mjs';
import {addPilot,snapshot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {missionRoles,leafObjectives,SCAN_SECONDS} from './mission-detection.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {testBrief} from './test-brief.mjs';

const effectsOf=node=>[...node.enter??[],...(node.choices??[]).flatMap(c=>c.effects??[]),...(node.branches??[]).flatMap(b=>b.effects??[])];

test('every spawned mission group gets a role derived from its spawn and the objectives that reference it',()=>{
  let spawned=0,roled=0;
  for(const definition of missionDefinitions){
    const roles=missionRoles(definition),nodes=Object.values(definition.nodes);
    const spawns=nodes.flatMap(effectsOf).filter(effect=>effect.type==='spawn');
    const objectives=nodes.flatMap(node=>leafObjectives(node.objective));
    const escorts=new Set(objectives.filter(o=>o.type==='escort').map(o=>o.group));
    const avoided=new Set(objectives.filter(o=>o.type==='smuggle'&&o.detectorGroup).map(o=>o.detectorGroup));
    const hunted=new Set(objectives.filter(o=>o.type==='destroy'||o.type==='disable').map(o=>o.group));
    for(const effect of spawns){
      spawned++;const role=roles.get(effect.group);if(role)roled++;
      if(escorts.has(effect.group))assert.equal(role,'protect',definition.id+' '+effect.group);
      else if(avoided.has(effect.group))assert.equal(role,'avoid',definition.id+' '+effect.group);
      else if(hunted.has(effect.group))assert.equal(role,'target',definition.id+' '+effect.group);
      // Ships there for the picture, which the pilot can't beat, are never named as his target (5.4).
      else if(effect.background)assert.equal(role,undefined,definition.id+' background '+effect.group);
      else if(effect.hostile&&!spawns.some(other=>other.hostile&&other.attackGroup===effect.group))assert.equal(role,'target',definition.id+' hostile '+effect.group);
      // A hostile bound to a group protects that group's role; a friendly support spawn bound to hostiles leaves them targets.
      if(effect.attackGroup&&effect.hostile)assert.equal(roles.get(effect.attackGroup),'protect',definition.id+' ward '+effect.attackGroup);
      // Support can also engage a story fleet that the pilot is not ordered to attack.
      if(effect.hostile===false&&spawns.some(other=>other.group===effect.attackGroup&&other.hostile))assert.equal(roles.get(effect.attackGroup),'target',definition.id+' supported against '+effect.attackGroup);
    }
  }
  assert.ok(spawned>20&&roled>20,'the catalog spawns and marks real groups');
});

test('Coriana marks the opposing fleets as targets and keeps both planet-killers off the target list',()=>{
  const roles=missionRoles(missionDefinitions.find(definition=>definition.id==='ch4-into-the-fire'));
  assert.equal(roles.get('white-two'),'protect');
  for(const faction of ['shadow','vorlon']){
    assert.equal(roles.get(faction+'-fleet'),'target');
    assert.equal(roles.get(faction+'-strike'),'target');
    assert.equal(roles.get(faction+'-killer'),undefined);
  }
});

test('the Narn relief transport is protect, its raiders target; the Chrysalis customs cutter is avoid; Garibaldi\'s Starfury is not a target',()=>{
  // P5 chapter 2: the Narn relief run is 2.2 The Coming of Shadows; Ves’Tara's earned tug flies with the wing and is never a target.
  const narn=missionRoles(missionDefinitions.find(d=>d.id==='ch2-coming-of-shadows'));
  assert.equal(narn.get('relief'),'protect');assert.equal(narn.get('raiders'),'target');assert.notEqual(narn.get('tug'),'target');
  const comms=missionDefinitions.find(d=>d.id==='ch1-chrysalis');
  assert.equal(missionRoles(comms).get('customs-cutter'),'avoid');
  const firing=missionRoles(missionDefinitions.find(d=>d.id==='ch1-firing-line'));
  assert.equal(firing.get('kettle'),'protect');assert.equal(firing.get('lane-jackals'),'target');assert.notEqual(firing.get('garibaldi-fury'),'target');
});

function customsWorld(extra={}){
  const definition={id:'scan-trial',version:1,brief:testBrief,kind:'campaign',title:'Scan trial',contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Carry a parcel.',stakes:'A scan can find it.',requirements:{},start:'work',rewards:{credits:5},
    nodes:{work:{title:'Carry the parcel',text:'Carry it past the cutter.',
      hails:[{id:'arrival',speaker:'Inspection cutter',text:'All ships in and out of this area are subject to scan.',systemId:'epsilon',trigger:{kind:'presence'}},
        {id:'closing',speaker:'Inspection cutter',text:'You are closing on our scan range.',systemId:'epsilon',trigger:{kind:'scanWarning',group:'customs'}}],
      objective:{type:'smuggle',cargo:'parcel',systemId:'epsilon',portId:'station',mustAvoidDetection:true,detectorGroup:'customs',detectionRadius:400,scannerLabel:'inspection cutter'},
      enter:[{type:'cargo',id:'parcel',name:'Undeclared parcel',quantity:1,contraband:true},
        {type:'spawn',group:'customs',systemId:'epsilon',position:[3000,0,3000],ships:[{hullId:'starfury',name:'Test inspection cutter',role:'customs'}],hostile:false}],
      onSuccess:'success',onFailure:'failure',...extra}}};
  const region=createRegion(),world=region.get('epsilon');addPilot(world,'lead','Lead');
  const lead=world.pilots.get('lead');Object.assign(lead,{docked:true,portId:'station',x:0,y:0,z:0,speed:0,legalId:'seat:lead'});
  const defs=[definition];initializeMissionSystem(region,defs);
  assert.ok(missionOrder(region,lead,{action:'accept',missionId:'scan-trial'},defs),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1),scanner=findMissionEntities(region,run,'customs')[0];
  Object.assign(lead,{docked:false,portId:null});
  const place=meters=>Object.assign(lead,{x:scanner.x+meters,y:scanner.y,z:scanner.z});
  const step=(dt=.1)=>advanceMissionSystem(region,dt,defs);
  const detection=()=>missionSystemView(region,lead,defs).active.detection;
  return {region,world,lead,run,scanner,place,step,detection,defs};
}

test('spawned mission ships carry the derived role in the flight snapshot',()=>{
  const c=customsWorld();
  assert.equal(c.scanner.missionRole,'avoid');
  assert.equal(snapshot(c.world).traffic.find(t=>t.id===c.scanner.id).missionRole,'avoid');
});

test('the scan builds over two seconds inside range, is cancelled by leaving, and only a completed scan fails the mission',()=>{
  const c=customsWorld();
  assert.equal(c.detection().range,400);assert.equal(c.detection().warnRange,600);
  c.place(300);for(let i=0;i<10;i++)c.step(.1);
  assert.ok(c.detection().scanning&&c.detection().progress>.4&&c.detection().progress<.6,'about half of the 2 s scan after one second');
  assert.ok(!c.lead.account.missionCargo.detected);
  c.place(900);c.step(.1);assert.equal(c.detection().progress,0,'leaving range cancels the scan');
  c.place(300);for(let i=0;i<15;i++)c.step(.1);
  assert.equal(c.run.stage,'active');assert.ok(!c.lead.account.missionCargo.detected,'1.5 seconds is not enough after a restart');
  for(let i=0;i<8;i++)c.step(.1);
  assert.equal(c.run.stage,'failure');assert.equal(c.lead.account.missionCargo?.detected??true,true);
  assert.match(c.lead.account.lawNotice,/^The Test inspection cutter completed its scan\. Your cargo was identified\.$/);
  assert.match(c.region.missionGraph.notice,/completed its scan\. Your cargo was identified\./);
  assert.ok(missionHailsFor(c.region,c.lead,Date.now()).some(h=>/Scan complete/.test(h.text)),'the cutter announces the completed scan');
  assert.ok(SCAN_SECONDS===2);
});

test('the readout range and distance to the scan edge use the authored detection radius',()=>{
  const c=customsWorld();c.place(1000);
  assert.equal(c.detection().edge,600);
  const view=c.detection();assert.equal(view.range,400);assert.equal(view.edge,view.distance-view.range);assert.equal(view.warnRange,600);
});

test('the arrival and closing hails fire once each; the closing hail waits for 1.5 times the scan range',()=>{
  const c=customsWorld();
  c.place(2000);c.step(.1);
  const texts=()=>missionHailsFor(c.region,c.lead,Date.now()).map(h=>h.text);
  assert.deepEqual(texts(),['All ships in and out of this area are subject to scan.']);
  c.place(650);c.step(.1);assert.equal(texts().length,1,'outside 1.5 x 400 m there is no warning');
  c.place(590);c.step(.1);assert.equal(texts().length,2);assert.match(texts()[1],/closing on our scan range/);
  c.place(300);for(let i=0;i<5;i++)c.step(.1);c.place(580);c.step(.1);
  assert.equal(texts().length,2,'each hail fires once');
});

test('the mission step reads as an avoid step without spoilers',()=>{
  const c=customsWorld();
  const row=missionSystemView(c.region,c.lead,c.defs).active.objectives[0];
  assert.equal(row.text,'Avoid the marked inspection cutter');
});
