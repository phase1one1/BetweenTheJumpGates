import assert from 'node:assert/strict';
import test from 'node:test';
import {describeLoadout,shipSales} from './flight-content.mjs';
import {eligibleSale} from './faction-duty.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {shieldSemiAxes} from './hit-volumes.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {planetKillerFocus,vorlonFighterFitId,vorlonFighterId,vorlonFighterMuzzles,vorlonFighterPrice,vorlonPlanetKillerId,vorlonYard} from './vorlon-ships.mjs';
import {rangerFitId} from './white-star.mjs';

const reach=(id,k)=>{const boxes=shipBoxes({hullId:id});return Math.max(...boxes.map(b=>Math.abs(b[k])+b['h'+k]));};

test('the Vorlon fighter is a top-tier hull with its own identity, not a better White Star at everything',()=>{
  const v=describeLoadout(vorlonFighterFitId),w=describeLoadout(rangerFitId);
  const accel=fit=>fit.drive.driveRatedThrustN/fit.drive.loadedMassKg;
  // The White Star wins a sustained chase. The fighter has the edge in manoeuvres.
  assert.ok(v.drive.driveSupportedSpeedMps<w.drive.driveSupportedSpeedMps,'lower top speed');
  assert.ok(accel(v)>accel(w)*1.2,'accelerates harder');
  assert.ok(v.drive.turnScale>w.drive.turnScale,'turns faster '+v.drive.turnScale+' '+w.drive.turnScale);
  assert.ok(v.recharge>w.recharge,'faster shield refill');
  // Worse: protection, hold, sustained damage, number of guns.
  assert.ok(v.hull.hull+v.armor<(w.hull.hull+w.armor)*.6,'much lighter hull and armour');
  assert.ok(v.shield<w.shield);
  assert.ok(v.hull.cargoCrates<w.hull.cargoCrates);
  const dps=weapon=>weapon.damage/weapon.cooldown;
  assert.ok(dps(v.primary)<dps(w.primary),'lower sustained main-gun damage');
  assert.ok(Object.values(v.weaponGroups).flat().length<Object.values(w.weaponGroups).flat().length);
  assert.ok(!v.hull.mounts.some(m=>m.id==='mage-utility'||m.extra&&m.group==='secondary'&&m.id.includes('turret')));
  assert.equal(v.hull.shipClass,'Vorlon fighter');
  assert.deepEqual(v.primary.offset,vorlonFighterMuzzles.lance);
  // 22 m long (canon 21.92 m).
  const length=Math.max(...shipBoxes({hullId:vorlonFighterId}).map(b=>b.z+b.hz))-Math.min(...shipBoxes({hullId:vorlonFighterId}).map(b=>b.z-b.hz));
  assert.ok(length>21&&length<23,'length '+length);
});

test('the Vorlon fighter sale: price, homeworld only, Vorlon compact only',()=>{
  const sale=shipSales.find(s=>s.hullId===vorlonFighterId);
  assert.equal(sale.price,vorlonFighterPrice);
  const pilot=(portId,compact)=>({portId,account:{patrons:compact?{compact}:{}}});
  assert.equal(eligibleSale(pilot(vorlonYard,'vorlon'),sale),true);
  assert.equal(eligibleSale(pilot(vorlonYard),sale),false,'no compact');
  assert.equal(eligibleSale(pilot(vorlonYard,'shadow'),sale),false,'the Shadow compact');
  for(const portId of ['station','minbar-port','zhadum-port','valens_passage-port'])assert.equal(eligibleSale(pilot(portId,'vorlon'),sale),false,portId);
});

test('Vorlon NPC hulls are registered for mission spawns at their canon proportions',()=>{
  for(const id of ['vorlon-fighter','vorlon-transport','vorlon-planet-killer'])assert.ok(fleetFits[id],id);
  assert.equal(fleetFits['vorlon-planet-killer'].weapon,null,'the planet-killer weapon is scripted');
  // Transport 131 m canon length. The planet-killer spans about 4 km nose to stern and 2.3 km across.
  const zLen=id=>{const boxes=shipBoxes({kind:'freighter',hullId:id});return Math.max(...boxes.map(b=>b.z+b.hz))-Math.min(...boxes.map(b=>b.z-b.hz));};
  assert.ok(Math.abs(zLen('vorlon-transport')-131)<6,'transport '+zLen('vorlon-transport'));
  assert.ok(Math.abs(zLen(vorlonPlanetKillerId)-3950)<80);
  assert.ok(Math.abs(reach(vorlonPlanetKillerId,'x')*2-2300)<100);
  const mission=ship=>({id:'vorlon-test',version:1,title:'t',kind:'contract',start:'a',brief:{summary:'s'},
    nodes:{a:{enter:[{type:'spawn',group:'g',systemId:'epsilon',position:[0,0,0],ships:[ship]}],objective:{type:'wait',seconds:1},next:'done'},done:{outcome:'success'}},rewards:{credits:0}});
  try{validateMissionDefinitions([mission({hullId:'vorlon-planet-killer',role:'canon',invulnerable:true})]);}
  catch(error){assert.doesNotMatch(String(error),/invalid ship/,'the hull id is accepted by the mission schema');}
});

test('the Vorlon planet-killer focus and shield fit the flight-size hull',()=>{
  const boxes=shipBoxes({hullId:vorlonPlanetKillerId});
  const nose=reach(vorlonPlanetKillerId,'z'),[sx,,sz]=shieldSemiAxes(boxes);
  assert.ok(planetKillerFocus[2]<=nose && nose-planetKillerFocus[2]<30,'the focus sits at the tentacle tips');
  assert.ok(sx>1500 && sx<1600,'the shield covers the hull wings');
  assert.ok(sz>3350 && sz<3450,'the shield covers the weapon focus');
});
