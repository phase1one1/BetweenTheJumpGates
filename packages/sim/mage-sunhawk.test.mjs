// Techno-mage transport and Drazi Sun-Hawk (owner decision 2026-11-27): shop gates against real ports and the real
// restricted haven, default fits, the mage tool, and the canon set-piece rule for story spawns.
import assert from 'node:assert/strict';
import test from 'node:test';
import {attachRestrictedSystems} from '../../apps/server/restricted-systems.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {createRegion} from './regional.mjs';
import {describeLoadout,resolvePilotLoadout,shipSales} from './flight-content.mjs';
import {serviceOrder} from './port-services.mjs';
import {eligibleSale} from './faction-duty.mjs';
import {activateMageTool} from './mage-tools.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {testBrief} from './test-brief.mjs';
import {technomageFitId,technomagePrice} from './technomage-ship.mjs';
import {sunHawkFitId,sunHawkPrice,sunHawkYards} from './sun-hawk.mjs';

function seat(world,portId,patrons){
  addPilot(world,'buyer','Buyer');
  const p=world.pilots.get('buyer'),a=p.account;
  Object.assign(p,{docked:true,portId});a.credits=10000;if(patrons)a.patrons=patrons;
  let id=0;const send=(action,extra)=>serviceOrder(p,{id:++id,action,...extra},world);
  return {p,a,send};
}
function haven(patrons){
  const region=createRegion();attachRestrictedSystems(region);
  return seat(region.get('outer_veil'),'outer_veil-port',patrons);
}

test('the techno-mage transport is sold only at the haven berth, and only to a pilot with haven authorization',()=>{
  const sale=shipSales.find(s=>s.hullId==='technomage');
  assert.deepEqual([sale.price,sale.ports,sale.permit],[technomagePrice,['outer_veil-port'],'haven']);
  // Authorized pilot at the haven: bought, parked, boardable.
  const ok=haven({haven:true});
  ok.send('buyFleetHull',{hullId:'technomage'});
  assert.equal(ok.a.credits,10000-technomagePrice,ok.a.receipt);
  const parked=ok.a.parkedShips.find(ship=>ship.loadoutId===technomageFitId);
  ok.send('switchHull',{shipId:parked.id});
  assert.equal(ok.p.hullId,'technomage',ok.a.receipt);
  // Without the authorization the haven refuses every order (the private berth is closed to the pilot).
  const refused=haven({});
  refused.send('buyFleetHull',{hullId:'technomage'});
  assert.equal(refused.a.credits,10000);assert.ok(!refused.a.parkedShips?.length);
  // A Vorlon or Shadow compact is not haven access.
  assert.equal(eligibleSale({portId:'outer_veil-port',account:{patrons:{compact:'vorlon'}}},sale),false);
  // Haven authorization does not open the sale anywhere else.
  for(const portId of ['station','harbor','zhabar-port','minbar-port'])
    assert.equal(eligibleSale({portId,account:{patrons:{haven:true}}},sale),false,portId);
  const elsewhere=seat(createWorld('epsilon'),'station',{haven:true});
  elsewhere.send('buyFleetHull',{hullId:'technomage'});
  assert.equal(elsewhere.a.credits,10000,elsewhere.a.receipt);
});

test('the Sun-Hawk is sold at both Drazi yards and nowhere else; Test mode sells both ships anywhere as before',()=>{
  const sale=shipSales.find(s=>s.hullId==='sun-hawk');
  assert.deepEqual([sale.price,sale.ports],[sunHawkPrice,[...sunHawkYards]]);
  for(const [systemId,portId] of [['zhabar','zhabar-port'],['green_anvil','green_anvil-port']]){
    const {a,send}=seat(createWorld(systemId),portId);
    send('buyFleetHull',{hullId:'sun-hawk'});
    assert.equal(a.credits,10000-sunHawkPrice,portId+': '+a.receipt);
    assert.ok(a.parkedShips.some(ship=>ship.loadoutId===sunHawkFitId));
  }
  for(const [systemId,portId] of [['epsilon','station'],['narn','narn-port'],['minbar','minbar-port']]){
    const {a,send}=seat(createWorld(systemId),portId);
    send('buyFleetHull',{hullId:'sun-hawk'});
    assert.equal(a.credits,10000,portId);assert.ok(!a.parkedShips?.length,portId);
  }
  // Drazi ports without a yard (Zagros, Split Crest, Thorn Pass) never list it.
  for(const portId of ['zagros-port','split_crest-port','thorn_pass-port'])assert.equal(eligibleSale({portId,account:{}},sale),false,portId);
  const world=createWorld('epsilon');world.testMode=true;
  const t=seat(world,'station');t.a.credits=0;
  for(const hullId of ['technomage','sun-hawk'])t.send('buyFleetHull',{hullId});
  assert.equal(t.a.parkedShips.length,2,t.a.receipt);
});

test('default fits: a veiled, fast techno-mage courier and a Drazi warship with its canon armament',()=>{
  const mage=describeLoadout(technomageFitId),hawk=describeLoadout(sunHawkFitId),kestrel=describeLoadout('kestrel-interceptor');
  assert.equal(mage.mageTool,'veil');
  assert.deepEqual(mage.installed.map(i=>i.id).filter(id=>!/Factory/.test(id)).sort(),['compactScreen','defenseLaser','listeningArray','mage_veil','precisionEmitter']);
  assert.ok(mage.drive.driveRatedThrustN/mage.drive.loadedMassKg>kestrel.drive.driveRatedThrustN/kestrel.drive.loadedMassKg,'quicker than a Kestrel');
  assert.ok(mage.armor<kestrel.armor+10&&mage.hull.hull<120,'lightly built');
  assert.deepEqual(hawk.weaponGroups.primary.map(w=>w.mountId),['nose-beam','port-outer-plasma','starboard-outer-plasma']);
  assert.deepEqual(hawk.weaponGroups.secondary.map(w=>[w.mountId,w.rounds]),[['port-launcher',8],['starboard-launcher',8]]);
  assert.equal(hawk.hull.mounts.filter(m=>/inner-plasma/.test(m.id)&&!hawk.fit.some(f=>f.mount===m.id)).length,2,'two empty prongs');
  assert.ok(hawk.armor>=250&&hawk.hull.hull>=400);
  // Collision proxies reach the modelled extremes (bow 50, tail 46, span about 78 m).
  const reach=(hullId,k)=>Math.max(...shipBoxes({hullId}).map(b=>Math.abs(b[k])+b['h'+k]));
  assert.ok(reach('sun-hawk','z')>=49&&reach('sun-hawk','x')>=36,'Sun-Hawk boxes');
  assert.ok(reach('technomage','z')>=17&&reach('technomage','x')>=20,'transport boxes');
});

test('the bound Veil lattice works for the haven pilot who bought the transport',()=>{
  const {p,a,send}=haven({haven:true});
  send('buyFleetHull',{hullId:'technomage'});send('switchHull',{shipId:a.parkedShips[0].id});
  assert.equal(resolvePilotLoadout(p).mageTool,'veil');
  p.docked=false;
  assert.equal(activateMageTool(p),true,a.toolMessage);
  assert.match(a.toolMessage,/Veil lattice activated/);
});

test('a hull is canon only by mission context: a story mission may spawn any of these ships mortal or as an invulnerable set piece',()=>{
  const mission=ship=>({id:'canon-cameo',version:1,brief:testBrief,kind:'campaign',title:'A ship passes',
    contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A canon ship is present.',stakes:'None.',
    requirements:{},start:'work',rewards:{credits:10},nodes:{work:{title:'Watch',text:'Watch it pass.',objective:{type:'wait',seconds:30},
      enter:[{type:'spawn',group:'cameo',systemId:'epsilon',position:[2000,0,2000],ships:[ship],hostile:false}],onSuccess:'success',onFailure:'failure',timeout:60}}});
  // Owner 2026-12-05: no hull is canon by itself; the mission marks a canon ship invulnerable (spec 3.1, canon ships).
  for(const hullId of ['technomage','sun-hawk'])for(const invulnerable of [true,false])
    assert.doesNotThrow(()=>validateMissionDefinitions([mission({hullId,role:'cameo',invulnerable})]),hullId+' invulnerable '+invulnerable);
});
