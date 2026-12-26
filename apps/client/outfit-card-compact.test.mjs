// The compact stat card and comparison (spec "Stat card", owner 2026-12-05), checked against real content.
import test from 'node:test';
import assert from 'node:assert/strict';
import {describeLoadout,replacementPreview,retrofitLoadoutId} from '../../packages/sim/flight-content.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {dealerOutfits,testHangar} from '../../packages/sim/ship-shop.mjs';
import {cardModel} from './outfit-card-model.mjs';

const fit=describeLoadout('meridian-courier');
const pilot={loadoutId:fit.id,hullId:'meridian',portId:'gorash-port',allocation:{engines:.4,weapons:.3,defenses:.3},account:{items:[],hardwareMounts:{},patrons:{}}};
const stock=dealerOutfits(pilot,testHangar({}).hangar,'gorash');
const item=id=>stock.find(entry=>entry.id===id);
const card=(entry,extra={})=>cardModel(entry,{fit,pilot,testMode:true,...extra});
const grade=id=>hardwareGrades().find(entry=>entry.id===id);
const REMOVED=/^(Base|Final|Signature bonus|Rolled bonus|Boost|Energy per shot|Intercept strength|Burst size|Base cooldown|Base cycle|Nominal fire rate|Hit radius|Mount|Damage type|Firing mode|Beam travel|Rated|Powered speed|Mass$)/i;
const allLabels=model=>[...model.stats.map(row=>row.label),...model.details.flatMap(group=>group.rows.map(([label])=>label)),...model.details.map(group=>group.title)];

test('every dealer card has at most four core stats (only point defense has four) and none of the removed rows',()=>{
  for(const entry of stock){
    const model=card(entry);
    assert.ok(model.stats.length<=4,entry.id);
    if(model.stats.length===4)assert.match(model.ident,/^Point defense/,entry.id+' is the only kind with four');
    for(const label of allLabels(model))assert.doesNotMatch(label,REMOVED,entry.id+': '+label);
    for(const group of model.details){
      assert.ok(group.rows.length>0,entry.id+' has no empty group');
      assert.doesNotMatch(group.title,/regular|common/i,entry.id+': there is no line against the regular version');
    }
    assert.equal(model.about.rows,undefined,'the full data table is gone: the details replace it');
  }
});

test('a real Unique point-defense turret shows four core stats, its boosts and the real belt mass',()=>{
  const turret=hardwareInstance(grade('defenseMinigun_u'),'pd1');
  const model=card(turret);
  assert.equal(model.grade,'unique');
  assert.deepEqual(model.stats.map(row=>row.key),['intercept','hit','dps','range']);
  assert.match(model.ident,/^Point defense/);
  assert.ok(model.boosts.length>=2);
  assert.match(model.signature,/^Signature · /);
  assert.ok(model.props.every(line=>!/Acquisition|Missile reserve|Energy/i.test(line)),'secondary numbers wait in the details');
  const rows=Object.fromEntries(model.details.flatMap(group=>group.rows));
  assert.ok(rows['Lock-on']&&rows['Missile reserve']&&rows['Gun mass']&&rows['Full belt']);
  // The fit check counts the full belt (fitted mass includes its ammunition), so the gun and belt masses are both stated.
  assert.ok(Number.parseFloat(rows['Full belt'])>0);
});

test('closed Details is the default: the markup starts collapsed and the model carries grouped rows',()=>{
  const model=card(item('missileRack'));
  assert.ok(model.details.length>=2);
  assert.ok(model.details.every(group=>group.rows.every(row=>row.length===2&&row.every(text=>typeof text==='string'))));
});

test('a Rare weapon against the installed regular lists only what changes, as value and delta',()=>{
  const model=card(item('laserHead_r2'),{installed:false});
  const comparison=model.comparison;
  assert.ok(comparison,'compared with the installed Lumen pulse laser');
  assert.equal(comparison.isNew,false);
  assert.match(comparison.header,/^vs /);
  for(const row of [...comparison.rows,...comparison.ship]){
    assert.match(row.delta,/^([+−]\d|was )/,row.label+' has a signed delta, or says what it was');
    assert.ok(['up','down'].includes(row.dir),row.label);
    assert.doesNotMatch(row.text+row.delta,/—|→/,row.label+' has no dash arrows');
  }
  assert.equal(new Set([...comparison.rows,...comparison.ship].map(row=>row.label)).size,comparison.rows.length+comparison.ship.length,'each stat once');
  assert.ok(comparison.ship.length<=2);
  assert.match(comparison.fit.text,/^[\d,]+ → [\d,]+ \/ [\d,]+ kg/);
  assert.equal(model.stats[0].regularDelta,undefined);
});

test('deltas carry no more decimals than the value they follow',()=>{
  for(const entry of stock){
    const model=card(entry);
    const rows=[...(model.comparison?.rows??[]),...(model.comparison?.ship??[])];
    for(const row of rows){
      const places=text=>(/.(d+)/.exec(text)?.[1]??'').length;
      if(!row.delta||row.delta.startsWith('was '))continue;
      assert.ok(places(row.delta)<=places(row.text),entry.id+' '+row.label+': '+row.text+' '+row.delta);
    }
    for(const stat of model.stats)if(stat.delta)assert.ok((/.(d+)/.exec(stat.delta.text)?.[1]??'').length<=(/.(d+)/.exec(stat.text)?.[1]??'').length,entry.id+' '+stat.label);
  }
});

test('with every weapon mount in use and none chosen, the card leads with the slot problem and has no "New in" block',()=>{
  // Both mounts hold secondary-trigger weapons, so a primary gun has no mount to take without a choice.
  const full=replacementPreview(fit,'railgun',true,'chin').fit;
  assert.ok(full);
  const model=card(item('closeEscort'),{fit:full,pilot:{...pilot,loadoutId:full.id}});
  assert.equal(model.comparison.problem.title,'No free weapon mount');
  assert.match(model.comparison.problem.text,/Pick a mount to replace/);
  assert.equal(model.comparison.isNew,false);
  assert.equal(model.comparison.header,undefined);
  assert.equal(model.comparison.summary,undefined);
  assert.ok(model.reqs.every(req=>!/Weapon mount slot/.test(req.text)),'not repeated as a chip');
});

test('a Rare against a regular installed one: damage per second rises and shows green',()=>{
  const regular=hardwareGrades().find(entry=>entry.id==='laserHead');
  const rare=card(hardwareInstance(grade('laserHead_r2'),'r1',{affixes:[{key:'damage',value:3,main:true},{key:'fireRate',value:6}]}));
  const [dps]=rare.stats;
  assert.equal(dps.label,'Damage per second','it is the first big figure');
  assert.equal(dps.delta.direction,'up');
  assert.ok(!rare.comparison.rows.some(row=>row.label==='Damage per second'),'and is not repeated below');
  assert.ok(regular);
});

test('an empty mount says what is new, how long the capacitor lasts, and no dash arrows',()=>{
  const empty=describeLoadout(retrofitLoadoutId('meridian-courier','frame-primary','primary-gun','retrofit-port'));
  const model=cardModel(item('closeEscort'),{fit:empty,pilot:{...pilot,loadoutId:empty.id},testMode:true,mountId:'retrofit-port'});
  const comparison=model.comparison;
  assert.equal(comparison.isNew,true);
  assert.match(comparison.header,/^New in the /);
  assert.deepEqual(comparison.rows.map(row=>[row.label,row.delta]),[['Capacitor lasts',undefined]]);
  assert.ok(model.stats.every(row=>!row.delta));
  assert.doesNotMatch(JSON.stringify(comparison),/— →|→ —/);
});

test('a gun too heavy for the ship gives a red problem first, with what to do, and an over-limit fitting line',()=>{
  const model=card(item('rangerNeutronHead'),{mountId:'chin'});
  const {problem,fit:line}=model.comparison;
  assert.match(problem.title,/^Too heavy/);
  assert.match(problem.text,/Free [\d,.]+ kg/);
  assert.ok(line.over>0);
  assert.ok(line.after>line.capacity);
  // The numbers come from the real fit rule: the over-limit amount is the projected mass less the capacity.
  assert.match(problem.text,new RegExp('by '+Number(line.over.toFixed(1)).toLocaleString('en-US')+' kg'));
});

test('a shield and a drive compare core stats with deltas, and ship effects stay at two lines',()=>{
  const shield=card(item('escortScreen'));
  assert.equal(shield.stats.find(row=>row.key==='shield').delta.text,'+25 HP');
  assert.ok(shield.comparison.ship.length<=2);
  assert.ok(shield.comparison.ship.some(row=>row.label==='Shield recovery'&&row.dir==='up'));
  const drive=card(item('courierDrive'));
  assert.equal(drive.stats.find(row=>row.key==='hyper').delta.text,'+0.5');
  assert.deepEqual(drive.comparison.rows,[]);
});

test('an installed item shows no comparison and no requirements',()=>{
  const model=card(item('courierDrive'),{installed:true});
  assert.equal(model.comparison,undefined);
  assert.deepEqual(model.reqs,[]);
});
